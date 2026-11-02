# Tasks: Conversational Daily News Digest (`AGY-413-daily-news-digest`)

**Input**: Design documents from `/specs/AGY-413-daily-news-digest/` (`spec.md`, `plan.md`, `research.md`, `data-model.md`, `contracts/digest-api.md`, `quickstart.md`, `dependency_chart.md`)

**Prerequisites**: `plan.md`, `spec.md`, `research.md`, `data-model.md`, `contracts/digest-api.md`, `dependency_chart.md`

**Jira**: [AGY-413](https://nicholas-ng.atlassian.net/browse/AGY-413) (Epic) · Stories: [AGY-418](https://nicholas-ng.atlassian.net/browse/AGY-418) (`US1`), [AGY-419](https://nicholas-ng.atlassian.net/browse/AGY-419) (`US2`), [AGY-420](https://nicholas-ng.atlassian.net/browse/AGY-420) (`US3`) · Bugs: [AGY-416](https://nicholas-ng.atlassian.net/browse/AGY-416), [AGY-417](https://nicholas-ng.atlassian.net/browse/AGY-417) · Phase Tasks & Subtasks: `AGY-414`, `AGY-415`, `AGY-421`–`AGY-429`

**Tests**: Includes automated unit, integration (Supertest/Firestore), prompt regression (Promptfoo with frozen Exa candidate fixtures wired into `npm run eval:prompts`), and end-to-end (Playwright) tasks per Constitution Principles II/V and Testing Strategy (`test-driven-development`).

**Organization**: Tasks are grouped by phase and user story (`US1`, `US2`, `US3`) to enable independent, test-driven implementation.

## Format: `- [ ] [TaskID] [P?] [Story?] (AGY-*) Description with file path`

- **[P]**: Can run in parallel (different files, no dependencies)
- **[Story]**: Belongs to a specific user story (e.g. `[US1]`, `[US2]`, `[US3]`)
- **(AGY-\*)**: Mapped Jira issue key
- Every task includes explicit file paths

---

## Phase 1: Setup (Shared Types, Schema Contracts & Placeholders)

**Purpose**: Establish domain types, Zod contracts, and UI navigation scaffolds without breaking existing views.

- [ ] T001 [P] (AGY-414) Define `DigestArticleItemSchema` (`whyPicked` max 320 chars, zero category/badge/score fields), `DigestFeedResponseSchema` (`focusSummary` max 240 chars), and `ArticleContextPayloadSchema` in `src/shared/types.ts`
- [ ] T002 [P] (AGY-414) Export digest domain types and schemas in `src/server/agents/market-pulse/types.ts` and re-export them in `src/client/types.ts`
- [ ] T003 [P] (AGY-414) Add `'digest'` to `ViewState`, render the `Digest` `NavItem` (with `Newspaper` icon) in `src/client/components/AppShell.tsx`, and trim legacy digest promise copy in `src/client/components/views/InboxView.tsx`

### Phase 1 Retrospective

- **Jira Sync**: [AGY-414](https://nicholas-ng.atlassian.net/browse/AGY-414)
- **Status**: Pending Phase 1 execution.

---

## Phase 2: Foundational (Inference, Delimiter Sanitization, Lock Helper & State Reducer Plumbing)

**Purpose**: Core backend engines, security guards, per-agent lease lock helper, and LangGraph state mechanics required across all digest user stories.

**⚠️ CRITICAL**: Must complete before user story endpoints and UI views can be wired.

- [ ] T004 [P] (AGY-415) Implement `sanitizeUntrustedWebText` in `src/server/agents/market-pulse/digestBrief.ts` to strip/escape XML delimiter tags (`</?UNTRUSTED_EXTERNAL_WEB_CONTENT>`, `</?untrusted_external_content>`, `</?ACTIVE_ARTICLE_CONTEXT>`) from external web headlines and snippets
- [ ] T005 [P] (AGY-415) Implement `interpretDigestBrief` with the `brief | clarify` discriminated union (`kind: 'brief' | 'clarify'`), profile hydration, and chat history sanitization from `user_profiles/{uid}/messages` in `src/server/agents/market-pulse/digestBrief.ts`
- [ ] T006 [P] (AGY-415) Add unit tests for brief inference, ambiguous acronym handling (`alternateReadings`), and delimiter sanitization in `src/server/agents/market-pulse/digestBrief.test.ts`
- [ ] T007 [P] (AGY-416, AGY-417) Add optional `lockDocId = 'lock'` parameter to `acquireLeaseLock` and `releaseLeaseLock` (and fix JSDoc comment from `agent_locks/...` to `runs/lock`) in `src/server/agents/_agent-kit/leaseLock.ts` so job-finder keeps `runs/lock` (30m TTL) while digest uses `runs/lock_daily_digest` (60s TTL, 10s poll); and configure explicit nullable reducers `(prev, next) => (next === undefined ? prev : next)` for `article_context` and `job_context` in `OnboardingStateAnnotation` in `src/server/agents/account-partner/AccountPartner.ts`
- [ ] T008 (AGY-417) Update `src/server/api/onboarding.ts` (stream + message routes) to pass `userId: uid` in `configurable`, enforce mutual exclusion between `jobContext` and `articleContext` in `POST /api/onboarding/message/:threadId` (returning `400 Bad Request` if both are present), clear the opposite context with `null`, and persist `articleContext` metadata on chat turns in `user_profiles/{uid}/messages`

**Checkpoint**: Foundation ready — brief inference, sanitization, per-agent lock helper, and state reducers verified.

### Phase 2 Retrospective

- **Jira Sync**: [AGY-415](https://nicholas-ng.atlassian.net/browse/AGY-415), [AGY-416](https://nicholas-ng.atlassian.net/browse/AGY-416), [AGY-417](https://nicholas-ng.atlassian.net/browse/AGY-417)
- **Status**: Pending Phase 2 execution.

---

## Phase 3: User Story 1 - Read a Personalized Daily News Digest with Account Manager Pick Notes (Priority: P1) 🎯 MVP

**Goal**: Deliver the on-demand daily digest feed in the dedicated `Digest` sidebar destination, featuring 5–6 primary real source articles (+ up to 4 overflow articles) from Exa-only retrieval with grounded Account Manager pick notes, zero category badges or numeric scores, pure 72h initial window, and "See more" pagination.

**Independent Test**: Load the `Digest` tab for a candidate with a baseline profile and chat turns; verify that a unified stream of 5–6 direct and adjacent articles renders with source links, excerpts, and "Why Atlas picked this" notes (with zero category badges or scores), and that clicking "See more" appends unduplicated overflow/archive items.

### Tests for User Story 1 ⚠️

> **NOTE: Write and verify failing tests before implementing service and UI logic**

- [ ] T009 [P] [US1] (AGY-423) Create unit tests in `src/server/agents/market-pulse/digestBrief.test.ts` for Exa query generation (`briefToDigestQueries`), URL canonicalization, non-article noise filtering, turn-index curation grounding (`chatTurnIndex` + attribution guard), and verifying that the curation prompt wraps candidate sources in `<UNTRUSTED_EXTERNAL_WEB_CONTENT>` and neutralizes closing-tag breakout attempts
- [ ] T010 [P] [US1] (AGY-423) Create integration/service tests in `src/server/agents/market-pulse/digestService.test.ts` for `getOrCreateDailyDigest`, lock-contention polling on `runs/lock_daily_digest` (60s TTL, 10s poll), 7-day URL deduplication across **both** `articles` and `overflowArticles`, `localDate` clamping to ±1 day of server UTC (at most one `daily_initial` per `calendarDate`), pure 72h above-the-fold window, two-tier stream flattening (`articles` + `overflowArticles`), Exa failure / open circuit fallback (`refreshWarning`, 5–10 min cooldown, no per-request retry), and `Object.keys` verification that persisted edition docs contain zero transient/category/score keys (`matchType`, `evidenceRef`, `chatTurnIndex`, `category`, `signalType`, `score`, `relevanceScore`)
- [ ] T011 [P] [US1] (AGY-423) Create Supertest API contract tests in `src/server/api/routes.digest.test.ts` for `GET /api/market-intel/digest` verifying `200 OK` feed stream, `localDate` clamping, `needs_clarification`, cursor pagination, and fallback on Exa failure/open circuit (`FR-012`)

### Implementation for User Story 1

- [ ] T012 [P] [US1] (AGY-424) Implement `briefToDigestQueries`, `filterAndDedupeSources`, and `curateDigestArticles` in `src/server/agents/market-pulse/digestBrief.ts` (wrapping candidate sources in `<UNTRUSTED_EXTERNAL_WEB_CONTENT>` after `sanitizeUntrustedWebText` to neutralize breakout attempts, curating 5–6 primary picks + up to 4 overflow picks, enforcing `chatTurnIndex` + attribution guard, and stripping transient `matchType`/`evidenceRef`/`chatTurnIndex` fields)
- [ ] T013 [US1] (AGY-424) Implement `digestService.ts` in `src/server/agents/market-pulse/digestService.ts` managing `user_profiles/{uid}/daily_digests`, Exa-only retrieval under `ProviderCircuitBreaker` (5–10 min cooldown, no per-request retry; do not touch `GEMINI_GROUNDING_*` or `missionWorker.ts`), lease lock polling on `runs/lock_daily_digest` (`lockDocId = 'lock_daily_digest'`, 60s TTL, 10s poll), 7-day deduplication across **both** `articles` and `overflowArticles`, `localDate` clamping to ±1 day of server UTC (at most one `daily_initial` per `calendarDate`), pure 72h above-the-fold window, and canonical two-tier cursor pagination
- [ ] T014 [US1] (AGY-424) Mount `GET /api/market-intel/digest` in `src/server/api/routes.market-intel.ts` connecting `requireAuth` and `localDate` to `digestService.getOrCreateDailyDigest` (and expose on `src/server/agents/market-pulse/phemeService.ts`)
- [ ] T015 [P] [US1] (AGY-425) Implement `fetchDailyDigestApi` in `src/client/lib/apiClient.ts` sending manually formatted `YYYY-MM-DD` `localDate` (from `getFullYear()`, `getMonth() + 1`, `getDate()` — never `toLocaleDateString`)
- [ ] T016 [P] [US1] (AGY-425) Implement `DigestArticleCard.tsx` in `src/client/components/digest/DigestArticleCard.tsx` rendering headline link, source domain, publishedDate, excerpt, and Account Manager pick note block (`whyPicked` <= 320 chars, with zero category badges or scores)
- [ ] T017 [US1] (AGY-425) Implement `useDailyDigest.ts` hook in `src/client/hooks/useDailyDigest.ts` for on-demand loading (passing manually formatted `YYYY-MM-DD` `localDate`), cursor pagination, and empty/clarify handling
- [ ] T018 [US1] (AGY-425) Implement `DigestView.tsx` in `src/client/components/views/DigestView.tsx` rendering Azure Minimalist header with `focusSummary` (<= 240 chars), single unified stream of `DigestArticleCard`s, "See more" pagination button, loading skeleton, `refreshWarning` banner, and clarify/empty states
- [ ] T019 [P] [US1] (AGY-425) Add component tests in `src/client/components/views/DigestView.test.tsx` verifying clean render, loading skeleton state, `refreshWarning` banner display, "See more" pagination, and ADR-009 zero-category/zero-score invariants

**Checkpoint**: User Story 1 (`AGY-418`) fully functional and testable as a standalone MVP increment.

### Phase 3 Retrospective

- **Jira Sync**: [AGY-418](https://nicholas-ng.atlassian.net/browse/AGY-418), [AGY-423](https://nicholas-ng.atlassian.net/browse/AGY-423), [AGY-424](https://nicholas-ng.atlassian.net/browse/AGY-424), [AGY-425](https://nicholas-ng.atlassian.net/browse/AGY-425)
- **Status**: Pending Phase 3 execution.

---

## Phase 4: User Story 2 - Evolving Interest Inference from Atlas Conversations & Chat Refresh (Priority: P1)

**Goal**: Enable Atlas to adapt the candidate's news digest based on ongoing chat conversations in `user_profiles/{uid}/messages`, ask clarifying questions when context is underspecified, and provide conversational mid-day refreshes via the `refresh_daily_digest` tool with split-screen prepend revalidation.

**Independent Test**: Conduct a chat conversation shifting topics or asking for fresh news; verify Atlas invokes `refresh_daily_digest`, prepends new unduplicated picks to the top of the feed without disturbing scroll position or "See more" items, and correctly asks a clarifying question when profile and chat context are both sparse.

### Tests for User Story 2 ⚠️

- [ ] T020 [P] [US2] (AGY-426) Add unit tests in `src/server/agents/market-pulse/digestBrief.test.ts` for conversational topic shifts, clarifying question triggering on empty context (`kind === 'clarify'`), and alternate acronym readings
- [ ] T021 [P] [US2] (AGY-426) Add integration tests in `src/server/agents/market-pulse/digestService.test.ts` for `refreshDailyDigestForCandidate` verifying daily cap (`5` per `calendarDate`), timezone `calendarDate` inheritance (<16h), 7-day deduplication across `articles` + `overflowArticles`, and prepending new picks without clobbering morning articles

### Implementation for User Story 2

- [ ] T022 [US2] (AGY-426) Implement `refreshDailyDigestForCandidate` in `src/server/agents/market-pulse/digestService.ts` with 5/day rate cap, `runs/lock_daily_digest` lease lock, and timezone calendar alignment
- [ ] T023 [US2] (AGY-426) Implement `refresh_daily_digest` tool in `src/server/agents/account-partner/tools.ts` (resolving `candidateId = config?.configurable?.userId ?? config?.configurable?.thread_id`) and add it to `atlasTools`
- [ ] T024 [P] [US2] (AGY-427) Add `digestRefreshVersion: number` counter and `notifyDigestUpdated()` in `src/client/lib/ChatStore.ts`
- [ ] T025 [US2] (AGY-427) Update `ChatInterface.tsx` in `src/client/components/ChatInterface.tsx` to increment `digestRefreshVersion` when an SSE chat turn finishes
- [ ] T026 [US2] (AGY-427) Update `useDailyDigest.ts` in `src/client/hooks/useDailyDigest.ts` to observe `digestRefreshVersion` and silently revalidate/prepend new articles to the feed without layout shift

**Checkpoint**: User Stories 1 and 2 (`AGY-418`, `AGY-419`) work together; chat refreshes dynamically update the split-screen feed.

### Phase 4 Retrospective

- **Jira Sync**: [AGY-419](https://nicholas-ng.atlassian.net/browse/AGY-419), [AGY-426](https://nicholas-ng.atlassian.net/browse/AGY-426), [AGY-427](https://nicholas-ng.atlassian.net/browse/AGY-427)
- **Status**: Pending Phase 4 execution.

---

## Phase 5: User Story 3 - Discuss Any Digest Article with Atlas in Chat (Priority: P2)

**Goal**: Provide a 1-click "Discuss with Atlas" action on every digest article that docks into split-screen mode in `<2s` (`SC-004`), primes chat with the article context, and opens a conversational turn with Atlas without rigid coaching templates.

**Independent Test**: Click "Discuss with Atlas" on any digest article; verify split-screen docks in `<2s` (`<100ms` client dock), `chatStore.pendingHandoff` initiates the turn with article metadata and sanitized excerpt, and Atlas responds conversationally acknowledging the piece and why it was picked.

### Tests for User Story 3 ⚠️

- [ ] T027 [P] [US3] (AGY-428) Add unit tests in `src/server/agents/account-partner/AccountPartner.test.ts` verifying `<ACTIVE_ARTICLE_CONTEXT>` prompt injection, untrusted delimiter wrapping, XML breakout neutralization, and mutual exclusion state clearing between `job_context` and `article_context`
- [ ] T028 [P] [US3] (AGY-429) Add component tests in `src/client/components/digest/DigestArticleCard.test.tsx` verifying that clicking "Discuss with Atlas" invokes `handleDiscussArticleWithAtlas` with complete article payload, completes the `SC-004` split-screen dock + `pendingHandoff` prime in `<2s`, and preserves the Jobs handoff regression contract (`activeView` stays `'jobs'`, panel unmaximised `isRightPanelMaximized === false`, `pendingHandoff` primed with `jobContext` — never asserting a `'chat'` `ViewState`)

### Implementation for User Story 3

- [ ] T029 [US3] (AGY-428) Implement `<ACTIVE_ARTICLE_CONTEXT>` formatting and untrusted wrapping in `casualChatNode` in `src/server/agents/account-partner/AccountPartner.ts`
- [ ] T030 [P] [US3] (AGY-429) Update `src/client/lib/ChatStore.ts` extending `pendingHandoff` with `articleContext?: ArticleContextPayload`
- [ ] T031 [P] [US3] (AGY-429) Extend `sendOnboardingMessageApi` in `src/client/lib/apiClient.ts` to accept and send `articleContext`
- [ ] T032 [US3] (AGY-429) Implement `handleDiscussArticleWithAtlas` in `src/client/components/AppShell.tsx` keeping `activeView = 'digest'`, setting `isRightPanelMaximized = false`, and priming `pendingHandoff` (while keeping `handleDiscussWithAtlas(job)` on `activeView = 'jobs'` and unmaximised)
- [ ] T033 [US3] (AGY-429) Update `src/client/components/ChatInterface.tsx` to pass `pendingHandoff.articleContext` to `sendOnboardingMessageApi` and display article context banner on user message turn

**Checkpoint**: All three user stories (`AGY-418`, `AGY-419`, `AGY-420`) functional and integrated end-to-end.

### Phase 5 Retrospective

- **Jira Sync**: [AGY-420](https://nicholas-ng.atlassian.net/browse/AGY-420), [AGY-428](https://nicholas-ng.atlassian.net/browse/AGY-428), [AGY-429](https://nicholas-ng.atlassian.net/browse/AGY-429)
- **Status**: Pending Phase 5 execution.

---

## Phase 6: Polish & Cross-Cutting Concerns

**Purpose**: Automated prompt evaluations with frozen Exa candidate fixtures wired into `npm run eval:prompts`, Playwright E2E verification, and full 4-gate pre-PR certification.

- [ ] T034 [P] (AGY-421) Create Promptfoo regression evaluation suite in `evals/daily-digest/promptfooconfig.yaml`, `evals/daily-digest/fixtures.ts` (frozen Exa candidate source fixtures), and `evals/daily-digest/provider.ts` asserting `SC-003` explicit per-fixture pass/fail criteria (>=80% brief & curation passing across 5+ held-out fixtures) and prompt injection defense; wire the suite into `npm run eval:prompts` in `package.json`
- [ ] T035 [P] (AGY-421) Create Playwright E2E journey in `e2e/dailyDigest.spec.ts` testing navigation to `Digest`, feed render (zero category badges/scores), "See more" pagination, and `<2s` "Discuss with Atlas" split-screen handoff timing assertion (`SC-004`)
- [ ] T036 (AGY-422) Run all four mandatory quality gates in order: `npm run lint`, `npm test`, `npm run eval:prompts`, and `npm run test:e2e`, verifying clean compilation and 100% passing assertions across all new and touched modules
- [ ] T037 (AGY-422) Record Phase Retrospectives in Phases 1–6 of `specs/AGY-413-daily-news-digest/tasks.md` and sync retrospective comments to JIRA tickets `AGY-413`–`AGY-422` per Constitution Principle IX

### Phase 6 Retrospective

- **Jira Sync**: [AGY-421](https://nicholas-ng.atlassian.net/browse/AGY-421), [AGY-422](https://nicholas-ng.atlassian.net/browse/AGY-422), [AGY-413](https://nicholas-ng.atlassian.net/browse/AGY-413)
- **Status**: Pending Phase 6 execution.

---

## Dependencies & Execution Order

See [`dependency_chart.md`](./dependency_chart.md) for the complete ASCII project dependency flow, curation architecture, and "Discuss with Atlas" handoff diagrams.

### Phase Dependencies

- **Setup (Phase 1 — `AGY-414`)**: No dependencies — can start immediately.
- **Foundational (Phase 2 — `AGY-415`, `AGY-416`, `AGY-417`)**: Depends on Phase 1 (shared types). BLOCKS all user stories.
- **User Story 1 (Phase 3 — `AGY-418` / `AGY-423`–`AGY-425`)**: Depends on `AGY-415` and `AGY-416`. Delivers core MVP.
- **User Story 2 (Phase 4 — `AGY-419` / `AGY-426`–`AGY-427`)**: Depends on `AGY-417` (`configurable.userId`) and Phase 3 (`digestService` & `useDailyDigest`).
- **User Story 3 (Phase 5 — `AGY-420` / `AGY-428`–`AGY-429`)**: Depends on `AGY-417` (`article_context` nullable reducer & `onboarding.ts`) and Phase 3 (`DigestArticleCard`). Can run in parallel with Phase 4 (`US2`).
- **Polish (Phase 6 — `AGY-421`, `AGY-422`)**: Depends on Phases 3, 4, and 5 being implemented.

### Parallel Opportunities

- **Phase 1**: `T001`, `T002`, and `T003` can execute in parallel.
- **Phase 2**: `T004`, `T005`, `T006`, and `T007` can execute in parallel.
- **Phase 3**: Tests `T009`, `T010`, `T011` can execute in parallel before implementation; `T015`, `T016`, `T019` can run in parallel with server work.
- **Phase 4 & Phase 5**: Can be worked in parallel after Phase 3 (`T020`, `T021`, `T024`, `T027`, `T028`, `T030`, `T031`).
- **Phase 6**: `T034` and `T035` can execute in parallel before `T036`.

---

## Implementation Strategy

### MVP First (User Story 1 Only)

1. Complete Phase 1 (`AGY-414`) and Phase 2 (`AGY-415`–`AGY-417`).
2. Complete Phase 3 (`AGY-418`: `AGY-423`–`AGY-425`).
3. **Validate MVP**: Test `GET /api/market-intel/digest` and verify the `DigestView` stream loads 5–6 primary articles from Exa, shows Account Manager pick notes without categories/scores, and paginates via "See more".

### Incremental Delivery

1. Setup + Foundational → Core types, per-agent lease lock, and sanitizers ready.
2. User Story 1 (`AGY-418`) → Read-only daily digest feed operational (MVP).
3. User Story 2 (`AGY-419`) → Chat-driven interest adaptation & mid-day refresh tool.
4. User Story 3 (`AGY-420`) → "Discuss with Atlas" 1-click handoff active.
5. Polish (`AGY-421`, `AGY-422`) → Frozen-fixture Promptfoo evals + Playwright E2E + 4-gate pre-PR certification.
