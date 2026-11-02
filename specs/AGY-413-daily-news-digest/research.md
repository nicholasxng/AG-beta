# Phase 0 Research: Conversational Daily News Digest (`AGY-413-daily-news-digest`)

**Date**: 2026-11-01
**Feature Spec**: [`spec.md`](./spec.md)
**Prior Art & Authorities**:
- [ADR 009 — Restore the Account-Manager Model & Make the Market Feed a Back-Office Output](../../docs/adr/009-restore-account-manager-model.md) (including 2026-11-01 amendment)
- [Spike: Atlas Market Radar (`spike-atlas-market-radar.md`)](../../docs/designs/spike-atlas-market-radar.md)
- [Deletion Audit (`2026-10-30-unplug-legacy-pheme.md`)](../../docs/audits/2026-10-30-unplug-legacy-pheme.md)

---

## 1. Interest Inference & Brief Formation (`FR-001`–`FR-004`)

### Decision
Extend the proven `interpretResearchBrief` seam from the Market Radar spike into `interpretDigestBrief(input: DigestInferenceInput): Promise<DigestInterpretation>`, combining two clean inputs:
1. **Baseline Profile Snapshot**: Hydrated via `PhemeContextSource.hydrate(candidateId)` plus `user_profiles/{candidateId}` fields (`primaryRole`, `seniorityLevel`, `targetCompanies`, `curatedTopics`, `nextRole`, `motivations`, `skills`, `location`).
2. **Sanitized Recent Chat Transcript**: Last 20 conversational messages (`sender: 'user' | 'coach'`) from `user_profiles/{candidateId}/messages` (via `getChatHistoryAdmin`), applying strict transcript sanitization:
   - Strip all attached `jobContext` and `articleContext` object payloads (`excerpt`, raw JD text) and any `<ACTIVE_JOB_CONTEXT>` / `<ACTIVE_ARTICLE_CONTEXT>` system blocks.
   - Exclude synthetic 1-click handoff starter messages (messages carrying `jobContext` or `articleContext` metadata, e.g., `"Let's discuss \"<headline>\"..."`) from candidate-authored turn attribution so a mere click never masquerades as a user-authored quote, while **preserving** all subsequent real candidate follow-up replies and assistant turns in the thread (`FR-001`, `FR-007`, `FR-015`).
   - Any external headline/source reference retained for conversational continuity is sanitized via `sanitizeUntrustedWebText` and wrapped inside `<untrusted_external_content>` (`FR-016`).

The interpretation returns a discriminated union:
- `{ kind: 'clarify', question: string, reason: string }` when **both** the baseline profile and sanitized chat history lack any identifiable profession, industry, company, or career topic (`FR-003`).
- `{ kind: 'brief', brief: DigestInterestBrief }` containing:
  - `focusSummary`: 1-sentence human-readable summary of the current digest focus.
  - `profession`: Primary resolved role or discipline (free of embedded parenthetical alternates).
  - `industry`: Primary sector or domain.
  - `company`: Target companies or stage constraints (`string[]`).
  - `geography`: Location constraint (`string`).
  - `directAngle`: Specific active question, debate, or career target from recent chat or profile.
  - `adjacentAngle`: 1–2 neighboring trends, transferable domains, or macro angles relevant to the candidate's search.
  - `scope`: `'macro' | 'micro'`.
  - `alternateReadings`: Short free-text alternative readings (max 60 chars per item, max 3 items) for ambiguous terms/acronyms (`FR-004`), remedying Spike Findings #2, #3, and §10 #4.

### Rationale
- Preserves the `brief | clarify` union validated at 5/5 across both primary and fallback OpenCode Go models in the spike (`docs/designs/spike-atlas-market-radar.md`).
- Explicitly separating `directAngle` and `adjacentAngle` in the brief guarantees that downstream Exa queries retrieve both direct matches and adjacent coverage (`FR-005`, `SC-001`).
- Stripping both `jobContext` and `articleContext` raw payloads and excluding synthetic handoff starter clicks prevents third-party article/JD text from polluting candidate intent or causing second-order prompt injection.

### Alternatives Considered
- **Regex or keyword-chip intent extraction**: Rejected per ADR 009 Decision #3 (`detectChatIntelligenceIntent` was deleted for this reason).
- **Reading full LangGraph checkpoint blobs**: Rejected because `user_profiles/{uid}/messages` via `getChatHistoryAdmin` already stores clean turn-by-turn text without internal tool-call messages or system prompts.

---

## 2. Multi-Angle Exa-Only Retrieval, Noise Filtering & 7-Day Deduplication (`FR-005`, `FR-006`, `FR-009`, `SC-001`, `SC-005`)

### Decision
Map `DigestInterestBrief` into **3 bounded Exa queries** (`numResults: 5` each, 15 raw results max per run—strictly within the AGY-193 base-tier cap of `numResults <= 10` per query). Daily Digest retrieval is **Exa-only** under `ProviderCircuitBreaker` (5–10 min cooldown, no per-request retry):
1. **`direct-target`**: Queries `profession`, `industry`, `company`, `geography`, and `directAngle` (30–60 day recency).
2. **`adjacent-angle`**: Queries `adjacentAngle` alongside `industry` or transferable discipline terms (90 day recency).
3. **`coverage-or-context`**: When `alternateReadings.length > 0`, runs an ambiguity-coverage query on the alternate readings; otherwise runs a broader industry/company context query.

**Exa Failure / Open Circuit Policy (`FR-012`)**:
- If Exa fails or its `ProviderCircuitBreaker` is open (5–10 min cooldown, zero per-request retries), the digest service does **not** fall back to Google Search Grounding (which returns synthesized prose without per-article raw excerpts or dates). Instead, it immediately serves persisted recent editions alongside `refreshWarning` (`FR-012`). Do not touch `GEMINI_GROUNDING_*` or `missionWorker.ts`.

**URL Liveness Policy (`SC-001`, D2 Decision)**:
- `SC-001` liveness for news articles is satisfied by **Exa index retrieval + URL format validation** (`z.string().url()` / `^https?://`). `src/server/lib/link_checker.ts` is reserved strictly for ATS job postings and is not invoked on publisher article URLs (avoiding publisher bot-protection false 403s and serial latency).

Before LLM curation, apply a deterministic pre-filter pipeline:
1. **PII Guard**: Every query string is validated with `assertPhemeQueryNoPII(query, piiContext)` prior to execution.
2. **URL Canonicalization & Format Check**: Validate `^https?://` URL format, normalize hostname (`lowercase`, strip `www.`), strip tracking parameters (`utm_*`, `fbclid`, `gclid`, `ref`), and remove trailing slashes.
3. **Non-Article Noise Filter**: Exclude individual social/professional profile URLs (`linkedin.com/in/`, `linkedin.com/pub/`, `x.com/*/status`, `twitter.com/*/status`, `github.com/*` user profiles) and bare ATS index roots (`boards.greenhouse.io` without article content) identified in Spike Finding #5, as well as results with `< 80` characters of text snippet.
4. **7-Day Rolling Deduplication (`articles` + `overflowArticles`)**: Load canonical URLs from **both** `edition.articles` and `edition.overflowArticles` across all `daily_digests` editions created for the candidate in the last 7 days (`now - 7d`) and exclude any matching URL before curation (`SC-005`).

### Rationale
- Keeps per-edition retrieval latency at ~1.5s (parallelized across the 3 Exa queries) and respects AGY-193 cost guardrails.
- Deduping against both `articles` and `overflowArticles` over 7 days guarantees a user who expands "See more" on Day 1 can never see that overflow URL re-promoted as a primary pick on Days 2–7 (`SC-005`).

### Alternatives Considered
- **Google Search Grounding fallback for digest cards**: Rejected because `searchWithGoogleGrounding` returns a single synthesized text blob without per-chunk raw excerpts or `publishedDate`, which would violate `FR-006` and ADR 009 Decision #1.
- **Running `link_checker.ts` on news URLs**: Rejected because live HTTP scraping against news publishers triggers bot-blocker 403s and adds serial latency; `link_checker` is for ATS job postings only.

---

## 3. Account Manager Curation, Delimiter Sanitization & Grounded Provenance Notes (`FR-005`–`FR-008`, `FR-016`)

### Decision
Use a single structured OpenCode Go completion call (`curateDigestArticles`) that receives:
- The candidate's verifiable profile summary and numbered recent chat turns (`[Turn 1]`, `[Turn 2]`, ...).
- The `DigestInterestBrief`.
- Up to 15 deduplicated, pre-filtered candidate sources whose headlines and snippets are first sanitized via `sanitizeUntrustedWebText(raw)` (which strips/escapes any closing or opening XML delimiter tags such as `</?UNTRUSTED_EXTERNAL_WEB_CONTENT>`, `</?untrusted_external_content>`, `</?ACTIVE_ARTICLE_CONTEXT>`) and then wrapped inside `<UNTRUSTED_EXTERNAL_WEB_CONTENT>` tags (`FR-016`).

The LLM selects up to **10 curated items** (ordered best-first: **5–6 primary picks** form the visible `articles` batch, and up to **4 additional items** form the `overflowArticles` pool counted separately for Day-1 / tail "See more" pagination) and returns for each item:
- `sourceIndex`: Index into the provided candidate source list (preventing URL or headline hallucination; headline, URL, source domain, publishedDate, and raw excerpt are copied deterministically from the source object).
- `matchType`: `'direct' | 'adjacent'` (transient field used only to verify that at least 1 direct and 1 adjacent item are included when available; **stripped before Firestore persistence and never sent to the client** per `FR-005` & `FR-008`).
- `whyPicked`: 1–2 sentence Account Manager provenance note (`<= 320` chars).
- `evidenceRef`: `'profile' | 'chat_turn' | 'adjacent_angle'`.
- `chatTurnIndex`: Optional 1-based integer index into `[Turn 1]..[Turn N]`, required whenever `evidenceRef === 'chat_turn'`.

**Deterministic Post-Parser Grounding Guard (`FR-007`, `SC-001`)**:
- If `evidenceRef === 'chat_turn'`, verify `chatTurnIndex` is an integer in `[1..chatTurns.length]`.
- If `evidenceRef !== 'chat_turn'` OR `chatTurnIndex` is missing/out-of-bounds, deterministically inspect `whyPicked` for conversational attribution claims (`/\b(you mentioned|we discussed|our chat|you asked|you noted|you brought up)\b/i`) and rewrite/fallback the note to profile/topic framing so fabricated chat attribution can never reach the user.

**Deterministic Promptfoo Evaluation with Frozen Exa Fixtures (`SC-003`)**:
- Because retrieval is Exa-only, `evals/daily-digest/` evaluates `interpretDigestBrief` and `curateDigestArticles` against **frozen Exa candidate source fixtures** (`evals/daily-digest/fixtures.ts`) with explicit per-fixture pass/fail criteria (verifying brief relevance/adjacency, acronym alternate readings, direct+adjacent mix, `chatTurnIndex` provenance grounding, zero category/score leakage, and delimiter-breakout neutralization) and is wired directly into `npm run eval:prompts`.

### Rationale
- Selecting by `sourceIndex` makes it impossible for the LLM to invent URLs, alter headlines, or rewrite source excerpts (`FR-006`).
- Requiring a verifiable `chatTurnIndex` and running a regex attribution guard whenever `evidenceRef !== 'chat_turn'` eliminates hallucinated *"because you mentioned X"* notes even when unrelated chat turns exist.
- Pre-stripping XML closing tags in `sanitizeUntrustedWebText` prevents untrusted web snippets from breaking out of `<UNTRUSTED_EXTERNAL_WEB_CONTENT>` blocks.

### Alternatives Considered
- **Per-article LLM calls**: Rejected due to N× latency and token overhead.
- **Persisting `matchType` in Firestore and hiding it in React**: Rejected because `FR-008` and `SC-002` explicitly prohibit storing or exposing category/badge classifications in persisted article payloads.

---

## 4. Append-Only Feed Lifecycle, Two-Tier Stream Flattening, Lock Contention & Chat Refresh (`FR-010`–`FR-012`)

### Decision
Store digest batches as append-only documents in `user_profiles/{candidateId}/daily_digests/{editionId}`:
- Each document represents one generated batch (`trigger: 'daily_initial' | 'chat_refresh'`), stamped with `generatedAt` (ISO-8601) and `calendarDate` (`YYYY-MM-DD`).
- **Edition-Scoped Article IDs**: Every `DigestArticleItem.id` is formatted as `art-${editionShortId}-${urlHash8}` so cursor IDs are globally unique across editions even if a URL is resurfaced after the 7-day window.
- **Per-Agent Lease Lock (`runs/lock_daily_digest`) with Contention Polling**:
  - Extend `acquireLeaseLock(candidateId, agentId, ttlMs, lockDocId = 'lock')` and `releaseLeaseLock(candidateId, agentId, lockDocId = 'lock')` in `src/server/agents/_agent-kit/leaseLock.ts` (and fix its doc comment to `user_profiles/{candidateId}/runs/{lockDocId}`). Job-finder keeps the default `runs/lock` and its 30m TTL.
  - Both `getOrCreateDailyDigest` (`GET /api/market-intel/digest`) and `refreshDailyDigestForCandidate` (`refresh_daily_digest` tool) acquire `acquireLeaseLock(candidateId, 'pheme-daily-digest', 60_000, 'lock_daily_digest')` (`user_profiles/{candidateId}/runs/lock_daily_digest`, 60s TTL) and release it in `finally`.
  - If `getOrCreateDailyDigest` finds `runs/lock_daily_digest` already held (e.g., React 19 StrictMode double-mount or concurrent tabs), it polls Firestore every `500ms` (up to `10s`) for the in-flight edition to complete rather than immediately failing with `503` or returning a false `refreshWarning`.
- **Consistent `calendarDate` Resolution & Client `localDate` Clamping**:
  - The client formats `localDate` manually from local `Date` components (`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`, never `toLocaleDateString`).
  - The server validates `localDate` against `/^\d{4}-\d{2}-\d{2}$/` and clamps it to within `±1 day` (`±86_400_000ms`) of server UTC date (falling back to server UTC `YYYY-MM-DD` if omitted, invalid, or outside `±1 day`).
  - `GET /api/market-intel/digest` checks whether an edition with `calendarDate === targetDate && trigger === 'daily_initial'` exists (enforcing at most one `daily_initial` per `calendarDate`).
  - `onboarding.ts` passes `userId: uid` in `configurable` on both stream and message routes, and `refresh_daily_digest` resolves `candidateId = config?.configurable?.userId ?? config?.configurable?.thread_id`. `refresh_daily_digest` resolves `calendarDate` from the latest persisted edition's `calendarDate` if generated within the last 16 hours (falling back to UTC `YYYY-MM-DD`), ensuring a late-evening chat refresh in a western timezone never stamps tomorrow's UTC date and suppresses the next morning's `daily_initial` edition.
- **Canonical Two-Tier Stream Flattening (`digestService.ts`)**:
  - **Tier 1 (Primary Stream)**: All `edition.articles` across persisted editions sorted by `edition.generatedAt DESC`, deduplicated by `canonicalUrl` (newest occurrence wins).
  - **Tier 2 (Overflow Tail)**: All `edition.overflowArticles` sorted by `edition.generatedAt DESC`, excluding any `canonicalUrl` already present in Tier 1 (or earlier in Tier 2).
  - **Initial Load (`cursor` omitted)**: Returns Tier 1 items from editions within the last 72 hours (pure 72h window, capped at page `limit=12`), with `nextCursor` set to the last returned item's `id` and `hasMore = true` whenever additional Tier 1 (archive >72h or beyond page limit) or Tier 2 (overflow) items exist after that cursor.
  - **"See More" Pagination (`GET /api/market-intel/digest?cursor=<articleId>`)**: Slices the combined `[...Tier 1, ...Tier 2]` stream immediately after `cursor` and returns the next `limit` (default `6`) items.
- **Split-Screen Non-Destructive Prepend Revalidation (`chatStore` + `useDailyDigest`)**:
  - `chatStore` exposes `digestRefreshVersion: number`, incremented whenever an SSE chat turn completes.
  - When `digestRefreshVersion` increments while `DigestView` is mounted, `useDailyDigest` fetches `GET /api/market-intel/digest` in the background (without showing a full-screen skeleton), updates `focusSummary` and `latestGeneratedAt`, and **prepends** any newly discovered articles whose `canonicalUrl` is not yet in the rendered list—preserving scroll position and any items already revealed via "See more".

### Rationale
- Matches the user's LinkedIn/Instagram feed mental model while eliminating race conditions on cold load, timezone split-brain across midnight, and ordering collisions between primary and overflow picks.

### Alternatives Considered
- **Interleaving `overflowArticles` per edition**: Rejected because once 2+ editions exist within 72h, Edition 2's overflow items would appear above Edition 1's primary picks.

---

## 5. "Discuss with Atlas" Split-Screen Chat Handoff (`FR-013`–`FR-016`, `SC-004`)

### Decision
Mirror `AppShell.handleDiscussWithAtlas` (`JobContextPayload` flow) with a dedicated `ArticleContextPayload`:
1. **Client (`AppShell.tsx` & `ChatStore.ts`)**:
   - Clicking "Discuss with Atlas" on a `DigestArticleCard` calls `handleDiscussArticleWithAtlas(article)`:
     - Keeps `activeView = 'digest'` and sets `isRightPanelMaximized = false` (`<100ms` split-screen dock).
     - Constructs `ArticleContextPayload` (`articleId`, `editionId`, `headline`, `url`, `source`, `publishedDate`, `excerpt`, `whyPicked`) and user message `"Let's discuss "${article.headline}" (${article.source})."`.
     - Synchronously updates `chatStore` with `pendingHandoff: { text, articleContext }` and `isStreaming: true`.
2. **Server (`POST /api/onboarding/message/:threadId` & `AccountPartner.ts`)**:
   - Rejects requests containing both `jobContext` and `articleContext` with `400 Bad Request`.
   - Validates `articleContext` with `ArticleContextPayloadSchema`.
   - Uses explicit nullable reducer `(prev, next) => (next === undefined ? prev : next)` on both `job_context` and `article_context` in `OnboardingStateAnnotation` so passing `{ article_context: validatedArticleContext, job_context: null }` deterministically clears `job_context` (and vice versa).
   - In `casualChatNode`, when `state.article_context` is present, sanitizes `headline`, `source`, `excerpt`, and `whyPicked` via `sanitizeUntrustedWebText` and wraps them inside `<untrusted_external_content><ACTIVE_ARTICLE_CONTEXT>...</ACTIVE_ARTICLE_CONTEXT></untrusted_external_content>`, instructing Atlas to open or continue a natural, un-templated discussion connecting the article to the candidate's career search.

### Rationale
- Reuses the battle-tested `pendingHandoff` + SSE architecture (`<100ms` UI dock, well within `SC-004`'s `<2s` budget) while fixing the `null ?? prev` LangGraph reducer trap and protecting `casualChatNode` from delimiter-breakout prompt injection.

### Alternatives Considered
- **Synchronous live URL scraping inside `casualChatNode` before streaming**: Rejected because paywalled or slow news sites add 3–10s of TTFB latency and fail frequently, whereas Exa's `searchAndContents` already extracts up to 3,000 characters of clean article text during digest creation.
