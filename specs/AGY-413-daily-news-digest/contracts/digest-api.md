# Phase 1 Interface Contracts: Conversational Daily News Digest (`AGY-413-daily-news-digest`)

**Date**: 2026-11-01
**Feature Spec**: [`spec.md`](./spec.md)
**Data Model**: [`data-model.md`](./data-model.md)

---

## 1. REST API Contract: Daily News Digest

### `GET /api/market-intel/digest`

Returns the candidate's daily news digest stream. On the first visit of the calendar day (when no `daily_initial` edition exists for the clamped `localDate` and no `cursor` query parameter is passed), generates today's `daily_initial` edition on-demand (polling up to `10s` if a concurrent request holds the `runs/lock_daily_digest` lease lock). When `cursor` is provided, paginates older archived and overflow unduplicated articles ("See more") from the canonical two-tier stream.

- **Authentication**: `requireAuth` (Bearer Firebase ID token or `x-mock-user-id` in test/mock environments).
- **Query Parameters**:
  - `cursor` *(optional, string)*: The edition-scoped `id` (`art-<editionShortId>-<urlHash8>`) of the last visible `DigestArticleItem` for "See more" pagination.
  - `limit` *(optional, integer, default `6` when paginating, `12` on initial pure 72h load, max `20`)*: Maximum number of articles to return.
  - `localDate` *(optional, string `YYYY-MM-DD`)*: Candidate's local calendar date manually formatted by the client as `YYYY-MM-DD` (never `toLocaleDateString`), clamped on the server to within `±1 day` of server UTC date (defaults to server UTC date if omitted, malformed, or outside `±1 day`), with at most one `daily_initial` edition generated per `calendarDate`.

#### Response `200 OK` (Ready / Feed Stream)

```json
{
  "status": "ready",
  "focusSummary": "Tracking Senior Infrastructure TPM roles in AI platform companies and adjacent FinOps/GPU capacity planning shifts.",
  "latestGeneratedAt": "2026-11-01T16:00:00.000Z",
  "articles": [
    {
      "id": "art-a1b2c3d4-9f8a7b6c",
      "editionId": "dig-2026-11-01-a1b2c3d4",
      "headline": "How Series C AI Labs Are Restructuring Infrastructure Program Management",
      "url": "https://example-tech-press.com/ai-infra-tpm-2026",
      "canonicalUrl": "https://example-tech-press.com/ai-infra-tpm-2026",
      "source": "example-tech-press.com",
      "publishedDate": "2026-10-30T12:00:00.000Z",
      "excerpt": "Fast-growing AI labs are increasingly consolidating cluster capacity planning and cross-team release governance under staff-level technical program managers...",
      "whyPicked": "Matches your target Senior Infrastructure TPM focus and our recent chat about how Series B–C AI labs structure program ownership.",
      "surfacedAt": "2026-11-01T16:00:00.000Z"
    }
  ],
  "hasMore": true,
  "nextCursor": "art-a1b2c3d4-9f8a7b6c",
  "refreshWarning": null
}
```

#### Response `200 OK` (Needs Clarification — Sparse Profile & Chat, `FR-003`)

Returned when both the candidate's baseline profile and recent chat history lack sufficient signal to infer a career or industry focus.

```json
{
  "status": "needs_clarification",
  "focusSummary": null,
  "latestGeneratedAt": null,
  "clarifyQuestion": "What kind of role, industry, or career questions would you like me to keep an eye on for your daily digest?",
  "clarifyReason": "Neither your profile nor our recent chats specify a target role or domain yet.",
  "articles": [],
  "hasMore": false,
  "nextCursor": null,
  "refreshWarning": null
}
```

#### Response `200 OK` (Graceful Fallback on Upstream Failure when Prior Editions Exist, `FR-012`)

If generating today's edition fails due to an upstream Exa failure, open `ProviderCircuitBreaker` (5–10 min cooldown, no per-request retry), or LLM error, and prior editions exist in Firestore, returns `200 OK` with the existing stream and a populated `refreshWarning`:

```json
{
  "status": "ready",
  "focusSummary": "Previous edition focus...",
  "latestGeneratedAt": "2026-10-31T15:00:00.000Z",
  "articles": [/* prior articles */],
  "hasMore": false,
  "nextCursor": null,
  "refreshWarning": "Today's digest update could not be completed right now. Showing your most recent picks."
}
```

#### Response `503 Service Unavailable` (Upstream Failure with Zero Prior Editions)

```json
{
  "error": "Unable to prepare your daily digest right now. Please try again or ask Atlas in chat."
}
```

---

## 2. Chat Handoff Contract ("Discuss with Atlas", `FR-013`–`FR-016`)

### `POST /api/onboarding/message/:threadId` (Extended)

Extends the existing message endpoint in `src/server/api/onboarding.ts` to accept an optional `articleContext` alongside `message` and `jobContext`.

#### Request Body

```json
{
  "message": "Let's discuss \"How Series C AI Labs Are Restructuring Infrastructure Program Management\" (example-tech-press.com).",
  "articleContext": {
    "articleId": "art-a1b2c3d4-9f8a7b6c",
    "editionId": "dig-2026-11-01-a1b2c3d4",
    "headline": "How Series C AI Labs Are Restructuring Infrastructure Program Management",
    "url": "https://example-tech-press.com/ai-infra-tpm-2026",
    "source": "example-tech-press.com",
    "publishedDate": "2026-10-30T12:00:00.000Z",
    "excerpt": "Fast-growing AI labs are increasingly consolidating cluster capacity planning...",
    "whyPicked": "Matches your target Senior Infrastructure TPM focus and our recent chat about how Series B–C AI labs structure program ownership."
  }
}
```

**Behavioral & Security Rules**:
1. **Mutual Exclusion Validation**: If both `jobContext` and `articleContext` are non-null in the same request body, return `400 Bad Request`.
2. **Schema Validation**: `articleContext` is validated via `ArticleContextPayloadSchema.safeParse()`. Invalid payloads return `400 Bad Request`.
3. **Deterministic State Clearing**: When `articleContext` is provided, LangGraph state updates `{ article_context: validatedArticleContext, job_context: null }` (and `{ job_context: validatedJobContext, article_context: null }` when `jobContext` is provided), backed by the explicit nullable reducer `(prev, next) => (next === undefined ? prev : next)` in `OnboardingStateAnnotation`.
4. **History Persistence, `userId` Configurable & Sanitization**: `onboarding.ts` passes `userId: uid` in `configurable` on both stream and message routes. `saveChatMessageAdmin` persists `articleContext` metadata on the message document in `user_profiles/{userId}/messages` (and returns it on `GET /api/onboarding/history/:threadId` for UI context pills). When `interpretDigestBrief` and `curateDigestArticles` read chat history from `user_profiles/{uid}/messages`, any message carrying `jobContext` or `articleContext` is treated as a system handoff click (its raw `excerpt` and synthetic starter text are excluded from candidate-authored turn quotes), while all subsequent user/assistant replies are included in the numbered `[Turn N]` transcript (`FR-001`, `FR-007`, `FR-015`).
5. **Delimiter-Safe Untrusted Wrapping**: `casualChatNode` sanitizes `headline`, `source`, `excerpt`, and `whyPicked` via `sanitizeUntrustedWebText` (stripping any embedded closing XML tags) before wrapping `state.article_context` inside `<untrusted_external_content><ACTIVE_ARTICLE_CONTEXT>...</ACTIVE_ARTICLE_CONTEXT></untrusted_external_content>` (`FR-016`).

---

## 3. Account Manager Tool Contract (`atlasTools`)

### Tool: `refresh_daily_digest`

Added to `src/server/agents/account-partner/tools.ts` (`atlasTools`) so Atlas can refresh the candidate's daily digest whenever the candidate asks for fresh articles or shifts their focus in chat (`FR-011`).

- **Tool Name**: `refresh_daily_digest`
- **Description**: `Refreshes the candidate's Daily News Digest with new unduplicated source articles based on their latest conversation and profile interests.`
- **Input Schema**:
  ```typescript
  z.object({
    focusHint: z
      .string()
      .optional()
      .describe('Optional summary of the new topic, role, industry, or question the candidate just asked to prioritize in the digest.'),
  })
  ```
- **Execution & Concurrency Rules**:
  - Resolves `candidateId = config?.configurable?.userId ?? config?.configurable?.thread_id`.
  - Acquires `acquireLeaseLock(candidateId, 'pheme-daily-digest', 60_000, 'lock_daily_digest')` (`user_profiles/{candidateId}/runs/lock_daily_digest`) and releases in `finally`.
  - Resolves `calendarDate` from the latest persisted edition's `calendarDate` if generated within the last 16 hours (or UTC date otherwise) so daily refresh counts and `daily_initial` checks stay aligned across timezones.
  - Enforces a daily cap (`5` `chat_refresh` editions per `calendarDate`).
- **Output**:
  - On success: returns structured summary `{ status: 'refreshed', editionId, addedCount, focusSummary, headlines }` so Atlas can naturally tell the candidate what new articles were just added to their `Digest` tab.
  - When daily cap (`5` chat refreshes/day) is reached: returns `{ status: 'rate_limited', message: 'Daily digest refresh limit (5 per day) reached; existing picks remain available in the Digest tab.' }`.
  - When context is too sparse (`clarify`): returns `{ status: 'needs_clarification', question }` so Atlas asks the candidate directly in chat.

---

## 4. Client UI, Navigation & Split-Screen Reactivity Contract

1. **Sidebar Navigation (`AppShell.tsx`)**:
   - Adds `'digest'` to `ViewState`: `type ViewState = 'inbox' | 'profile' | 'jobs' | 'documents' | 'partner' | 'digest'`.
   - Renders a `NavItem` labeled **`Digest`** (with `Newspaper` icon from `lucide-react`).
   - Updates `InboxView.tsx` placeholder copy to remove *"and intelligent digest alerts"* so `Inbox` and `Digest` have non-overlapping responsibilities.
2. **Read-Only Digest View (`src/client/components/views/DigestView.tsx`)**:
   - Displays the Account Manager's current `focusSummary` and `latestGeneratedAt` timestamp in a clean Azure Minimalist header (`DESIGN.md`: Epilogue font, `#2563eb` primary, high-contrast white/dark-mode surfaces).
   - Displays a **single unified stream** of `DigestArticleCard` items (`FR-005`) with:
     - Original headline (external link to `url` with `target="_blank" rel="noopener noreferrer"`)
     - Source publication domain + formatted publication date
     - Faithful raw excerpt
     - Highlighted Account Manager note block (*"Why Atlas picked this"* / `whyPicked`)
     - 1-click **"Discuss with Atlas"** button
   - Displays a **"See more"** button at the bottom when `hasMore === true` (`FR-010`), appending the next page of unduplicated items into the stream.
   - Contains **zero** manual refresh buttons, filter inputs, category badges, or numeric scores (`FR-008`, `FR-011`, `SC-002`).
3. **Non-Destructive Split-Screen Prepend Revalidation (`ChatStore.ts` + `useDailyDigest.ts`)**:
   - `chatStore` maintains `digestRefreshVersion: number` (default `0`), incremented whenever an SSE chat turn finishes in `ChatInterface.tsx`.
   - `useDailyDigest` observes `digestRefreshVersion`: when incremented while `DigestView` is mounted, it silently fetches `GET /api/market-intel/digest` in the background (without replacing the visible feed with a loading skeleton), updates `focusSummary` and `latestGeneratedAt`, and **prepends** any new articles whose `canonicalUrl` is not yet in the currently rendered list—preserving all previously loaded and "See more"-paginated items below (and automatically transitioning from `needs_clarification` to `ready` once the candidate answers Atlas's clarifying question in chat).
