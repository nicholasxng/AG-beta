# Phase 1 Data Model: Conversational Daily News Digest (`AGY-413-daily-news-digest`)

**Date**: 2026-11-01
**Feature Spec**: [`spec.md`](./spec.md)
**Research**: [`research.md`](./research.md)

---

## 1. Domain Entities & Zod Schemas

### 1.1 `DigestInterestBrief` (`InferredInterestContext`)

Represents the Account Manager's inferred research brief combining the candidate's baseline profile and sanitized recent chat turns (`FR-001`–`FR-004`). Used transiently during generation and summarized on the persisted edition.

```typescript
export const DigestInterestBriefSchema = z.object({
  focusSummary: z
    .string()
    .min(1)
    .max(240)
    .describe('1-sentence natural-language summary of what the Account Manager is watching in this edition.'),
  profession: z.string().default(''),
  industry: z.string().default(''),
  company: z.array(z.string()).default([]),
  geography: z.string().default(''),
  directAngle: z
    .string()
    .default('')
    .describe('Specific direct target, question, or debate from the candidate profile or recent chat.'),
  adjacentAngle: z
    .string()
    .default('')
    .describe('Adjacent exploration angle (transferable domain, macro shift, or counter-perspective).'),
  scope: z.enum(['macro', 'micro']).default('macro'),
  alternateReadings: z
    .array(z.string().max(60))
    .max(3)
    .default([])
    .describe('Free-text alternative meanings for ambiguous terms or acronyms.'),
});

export type DigestInterestBrief = z.infer<typeof DigestInterestBriefSchema>;

export type DigestInterpretation =
  | { kind: 'brief'; brief: DigestInterestBrief }
  | { kind: 'clarify'; question: string; reason: string };
```

**Validation Invariants**:
- No static industry taxonomy or enum categories (`FR-002`).
- If `kind === 'clarify'`, `question` MUST be non-empty and no Exa queries are executed (`FR-003`).
- `alternateReadings` items are capped at 60 characters and 3 entries to prevent query bloat (`FR-004`).

---

### 1.2 `DigestArticleItem`

Represents a single curated, verifiable source article in the candidate's digest stream (`FR-006`–`FR-008`).

```typescript
export const DigestArticleItemSchema = z.object({
  id: z.string().min(1),                        // Edition-scoped unique ID: "art-<editionShortId>-<urlHash8>"
  editionId: z.string().min(1),                 // Parent DailyDigestEdition ID
  headline: z.string().min(1),                  // Original source title
  url: z.string().url(),                        // Original source URL
  canonicalUrl: z.string().url(),               // Normalized URL used for 7-day deduplication
  source: z.string().min(1),                    // Clean domain/publication name (e.g., "arstechnica.com")
  publishedDate: z.string().nullable(),         // ISO-8601 date string or null if absent from source
  excerpt: z.string().min(1).max(3000),         // Faithful raw excerpt/text from Exa
  whyPicked: z.string().min(1).max(320),        // 1–2 sentence Account Manager provenance note
  surfacedAt: z.string().datetime(),            // ISO-8601 timestamp when this item was added to feed
});

export type DigestArticleItem = z.infer<typeof DigestArticleItemSchema>;
```

**Strict ADR-009 & Grounding Invariants**:
- **Edition-scoped `id`**: Formatted as `art-${editionShortId}-${urlHash8}` so cursor pagination (`cursor=<id>`) never collides even if a URL is resurfaced after the 7-day deduplication window expires.
- **Zero category fields**: No `category`, `signalType`, `matchType`, or `tier` badge field exists on `DigestArticleItem` (`FR-008`, `SC-002`).
- **Zero numeric score fields**: No `score`, `relevanceScore`, `matchPercentage`, or `confidence` field exists on `DigestArticleItem` (`FR-008`, `SC-002`).
- **Transient curation balancing & turn-index grounding**: During LLM curation, transient fields `matchType: 'direct' | 'adjacent'`, `evidenceRef: 'profile' | 'chat_turn' | 'adjacent_angle'`, and `chatTurnIndex?: number` are parsed in memory to verify direct/adjacent balance (`FR-005`) and enforce turn-level provenance grounding (`FR-007`), then stripped before constructing `DigestArticleItem`.

---

### 1.3 `DailyDigestEdition`

Represents an append-only batch of curated articles persisted in Firestore at `user_profiles/{candidateId}/daily_digests/{editionId}` (`FR-010`, `FR-011`).

```typescript
export const DigestTriggerSchema = z.enum(['daily_initial', 'chat_refresh']);
export type DigestTrigger = z.infer<typeof DigestTriggerSchema>;

export const DailyDigestEditionSchema = z.object({
  id: z.string().min(1),                        // e.g., "dig-2026-11-01-<shortUuid>"
  candidateId: z.string().min(1),
  calendarDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), // YYYY-MM-DD
  generatedAt: z.string().datetime(),           // ISO-8601 timestamp
  trigger: DigestTriggerSchema,
  focusSummary: z.string().min(1).max(240),     // Brief natural-language summary of edition focus
  articles: z.array(DigestArticleItemSchema),   // Primary curated articles (5–6 primary picks)
  overflowArticles: z
    .array(DigestArticleItemSchema)
    .default([]),                               // Up to 4 additional unduplicated items counted separately for Day-1 / tail "See more"
});

export type DailyDigestEdition = z.infer<typeof DailyDigestEditionSchema>;
```

---

### 1.4 `ArticleContextPayload` (`ArticleChatContext`)

Shared contract (`src/shared/types.ts`) passed from the client (`AppShell` -> `ChatStore` -> `POST /api/onboarding/message/:threadId`) into `AccountPartner` state when the candidate clicks **"Discuss with Atlas"** (`FR-013`, `FR-014`, `FR-016`).

```typescript
export const ArticleContextPayloadSchema = z.object({
  articleId: z.string().min(1),
  editionId: z.string().min(1),
  headline: z.string().min(1),
  url: z.string().url(),
  source: z.string().min(1),
  publishedDate: z.string().nullable().optional(),
  excerpt: z.string().min(1).max(3000),
  whyPicked: z.string().min(1).max(320),
});

export type ArticleContextPayload = z.infer<typeof ArticleContextPayloadSchema>;
```

**LangGraph State Reducer Invariant (`AccountPartner.ts`)**:
- Both `job_context` and `article_context` in `OnboardingStateAnnotation` MUST use the explicit nullable reducer:
  ```typescript
  reducer: (prev, next) => (next === undefined ? prev : next),
  default: () => null,
  ```
- When `articleContext` is passed to `POST /api/onboarding/message/:threadId`, `workflow.updateState` sets `{ article_context: validatedArticleContext, job_context: null }`. When `jobContext` is passed, it sets `{ job_context: validatedJobContext, article_context: null }`.

---

## 2. Firestore Persistence Layout & Canonical Stream Flattening

```text
user_profiles/{candidateId}
├── (existing profile & searchBrief fields)
├── messages/{messageId}               # Chat transcript history (user & coach turns + handoff context metadata)
├── runs/lock                          # Existing job-finder / default lease lock (30m TTL)
├── runs/lock_daily_digest             # Daily digest distributed lease lock (60s TTL, 10s contention poll)
└── daily_digests/{editionId}          # DailyDigestEdition documents (append-only)
```

### Canonical Two-Tier Stream Construction (`digestService.ts`)
1. **Generation-Time 7-Day Deduplication**:
   - Collects `canonicalUrl` from **both** `edition.articles` and `edition.overflowArticles` across all editions generated within the last 7 days (`now - 7 * 86_400_000`) so any article surfaced in either primary or "See more" overflow cannot be repeated within 7 days (`SC-005`).
2. **Read-Time Flattened Stream**:
   - **Tier 1 (Primary Stream)**: All `edition.articles` across persisted editions ordered by `edition.generatedAt DESC`, deduplicated by `canonicalUrl` (newest occurrence wins).
   - **Tier 2 (Overflow Tail)**: All `edition.overflowArticles` ordered by `edition.generatedAt DESC`, excluding any `canonicalUrl` already present in Tier 1 (or earlier in Tier 2).
   - **Combined Stream**: `const fullStream = [...tier1, ...tier2]`.
   - **Initial Window (`cursor` omitted)**: Slices Tier 1 items belonging to editions within the last 72 hours (pure 72h window, capped at page `limit = 12`). Sets `hasMore = fullStream.length > initialItems.length` and `nextCursor = initialItems.at(-1)?.id ?? null`.
   - **Cursor Pagination (`cursor` provided)**: Locates `cursor` in `fullStream` and returns the next `limit` (default `6`) items, updating `nextCursor` and `hasMore`.

### Concurrency & `calendarDate` Consistency
- `acquireLeaseLock(candidateId, agentId, ttlMs, lockDocId = 'lock')` and `releaseLeaseLock(candidateId, agentId, lockDocId = 'lock')` in `src/server/agents/_agent-kit/leaseLock.ts` accept an optional `lockDocId = 'lock'`. Both `getOrCreateDailyDigest` and `refreshDailyDigestForCandidate` acquire `acquireLeaseLock(candidateId, 'pheme-daily-digest', 60_000, 'lock_daily_digest')` (`runs/lock_daily_digest`) and release in `finally`.
- On lock contention during `getOrCreateDailyDigest`, the reader polls Firestore every `500ms` (up to `10s`) for the in-flight edition to appear before falling back to prior editions or `503`.
- Client sends `localDate` as a manually formatted `YYYY-MM-DD` string (never `toLocaleDateString`), which the server clamps to within `±1 day` of server UTC date (defaulting to server UTC date if omitted or out of range).
- `getOrCreateDailyDigest` checks whether an edition with `calendarDate === targetDate && trigger === 'daily_initial'` exists (enforcing at most one `daily_initial` per `calendarDate`). `refreshDailyDigestForCandidate` inherits `calendarDate` from the latest persisted edition if generated within the last 16 hours (or UTC `YYYY-MM-DD` otherwise), preventing timezone split-brain across midnight.

---

## 3. Feed State Transitions

```text
[User opens Digest tab (GET /api/market-intel/digest?localDate=YYYY-MM-DD)]
       │
       ├──► Clamp localDate to ±1 day of server UTC -> targetDate
       ├──► Has edition with calendarDate === targetDate && trigger === 'daily_initial'?
       │       ├── YES ──► Build two-tier flattened stream -> Return 72h window + nextCursor/hasMore
       │       └── NO  ──► Acquire 'runs/lock_daily_digest' (or poll up to 10s if held by concurrent request)
       │                      └──► Run interpretDigestBrief(profile, sanitizedRecentChat)
       │                              ├──► kind === 'clarify'
       │                              │       └──► Return { status: 'needs_clarification', clarifyQuestion, articles: [] }
       │                              └──► kind === 'brief'
       │                                      └──► Retrieve (Exa-only) -> Filter/Dedupe (7d articles + overflowArticles) -> Curate (OpenCode Go)
       │                                              └──► Save DailyDigestEdition (trigger: 'daily_initial')
       │                                              └──► Return flattened stream + nextCursor/hasMore
       │
[User asks Atlas in chat to refresh / shift digest focus]
       │
       └──► Atlas invokes `refresh_daily_digest` tool (resolving configurable.userId ?? configurable.thread_id)
               └──► Check daily refresh count (< 5 chat_refresh editions for current calendarDate)
               └──► Acquire 'runs/lock_daily_digest'
               └──► Run interpretDigestBrief -> Retrieve (Exa-only) -> Dedupe (7d articles + overflowArticles) -> Curate
               └──► Save new DailyDigestEdition (trigger: 'chat_refresh')
               └──► Client SSE turn completes -> chatStore increments digestRefreshVersion
               └──► useDailyDigest silently revalidates and prepends new items to top of feed
```
