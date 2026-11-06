# Complete Project Dependency Chart (AGY-413-daily-news-digest)

**Branch**: `AGY-413-daily-news-digest` | **Date**: 2026-11-02
**Jira Epic**: [AGY-413](https://nicholas-ng.atlassian.net/browse/AGY-413)
**Stories**: [AGY-418](https://nicholas-ng.atlassian.net/browse/AGY-418) (US1) · [AGY-419](https://nicholas-ng.atlassian.net/browse/AGY-419) (US2) · [AGY-420](https://nicholas-ng.atlassian.net/browse/AGY-420) (US3)
**Bugs**: [AGY-416](https://nicholas-ng.atlassian.net/browse/AGY-416) (F2 lockDocId) · [AGY-417](https://nicholas-ng.atlassian.net/browse/AGY-417) (C5/Reducer)
**Phase Tasks & Subtasks**: [AGY-414](https://nicholas-ng.atlassian.net/browse/AGY-414) (Phase 1) · [AGY-415](https://nicholas-ng.atlassian.net/browse/AGY-415) (Phase 2) · [AGY-421](https://nicholas-ng.atlassian.net/browse/AGY-421) (Phase 6 QA) · [AGY-422](https://nicholas-ng.atlassian.net/browse/AGY-422) (Phase 6 Gates) · [AGY-423](https://nicholas-ng.atlassian.net/browse/AGY-423)–[AGY-429](https://nicholas-ng.atlassian.net/browse/AGY-429)

Legend: `[ ]` pending · `[P]` parallelizable · `[USn]` user story.

---

## 1. Project Phase & Task Dependency Chart (ASCII)

```text
=======================================================================================================================
               EPIC: AGY-413 — Conversational Daily News Digest (Account Manager Curation & Exa Feed)
=======================================================================================================================

[ Phase 1: Setup (Shared Schemas & Nav Scaffold) — AGY-414 ]
   [X] T001 [AGY-414] [P]: Define DigestArticleItemSchema, DigestFeedResponseSchema, ArticleContextPayloadSchema (src/shared/types.ts)
   [X] T002 [AGY-414] [P]: Export domain schemas/types in market-pulse/types.ts and re-export in src/client/types.ts
   [X] T003 [AGY-414] [P]: Add 'digest' to ViewState & render Digest NavItem in AppShell.tsx; trim InboxView.tsx copy
          │
          ├────────────────────────────────────────┬────────────────────────────────────────┐
          ▼                                        ▼                                        ▼
[ Phase 2: Foundational — AGY-415 ]     [ Bug F2 — AGY-416 ]                     [ Bug C5 / Reducer — AGY-417 ]
   [X] T004 [AGY-415] [P]: sanitizeUntrustedWebText   [X] T007a [AGY-416] [P]: leaseLock.ts    [X] T007b [AGY-417] [P]: Nullable reducers
       (digestText.ts)                             lockDocId = 'lock' default              (prev, next) => (next === undefined ? prev : next)
   [X] T005 [AGY-415] [P]: interpretDigestBrief    (runs/lock_daily_digest vs              for article_context & job_context (AccountPartner.ts)
       brief|clarify union, profile hydration,     runs/lock 30m)                          [X] T008 [AGY-417]: Pass userId: uid in configurable
       chat sanitization (digestText.ts)                                                  in onboarding.ts, mutual exclusion (400 if both),
   [X] T006 [AGY-415] [P]: Unit tests: inference,                                          & persist articleContext on user_profiles/{uid}/messages
       acronym alternateReadings, delimiter safety                                                │
       (digestBrief.test.ts)                                                                      │
          │                                        │                                              │
          ├────────────────────────────────────────┴───────────────────────┐                      │
          ▼                                                                │                      │
[ Phase 3: User Story 1 — Personalized Daily News Digest (P1 🎯 MVP) — AGY-418 ]                    │
   [X] T009 [AGY-423] [P] [US1]: Tests — Exa queries, delimiter wrapping & breakout safety,      │
       7-day dedupe, turn-index curation grounding (digestBrief.test.ts)                           │
   [X] T010 [AGY-423] [P] [US1]: Tests — getOrCreateDailyDigest, lock contention polling,        │
       7d dedupe (articles + overflowArticles), localDate clamping (±1d server UTC),               │
       pure 72h window, two-tier stream, Object.keys zero category/score keys (digestService.test.ts)│
   [X] T011 [AGY-423] [P] [US1]: Supertest contract tests — GET /api/market-intel/digest,         │
       200 ready, needs_clarification, cursor pagination, Exa circuit fallback (routes.digest.test.ts)│
          │                                                                                       │
          └─► [X] T012 [AGY-424] [P] [US1]: briefToDigestQueries, filterAndDedupeSources,         │
                    curateDigestArticles (5-6 primary + <=4 overflow, turn-index attribution)      │
                    (digestInterpret.ts + digestText.ts + digestCuration.ts; facade digestBrief.ts) │
              [X] T013 [AGY-424] [US1]: edition persistence & generation (digestEdition.ts),      │
                    runs/lock_daily_digest polling, 7d dedupe & pure 72h window, two-tier cursor  │
                    pagination (digestPagination.ts + digestRetrieval.ts; facade digestService.ts) │
              [X] T014 [AGY-424] [US1]: Mount GET /api/market-intel/digest with requireAuth &     │
                    localDate clamp (src/server/api/routes.market-intel.ts, phemeService.ts)       │
                    │                                                                             │
                    └─► [X] T015 [AGY-425] [P] [US1]: fetchDailyDigestApi with manual YYYY-MM-DD  │
                              localDate (never toLocaleDateString) (src/client/lib/apiClient.ts)  │
                        [X] T016 [AGY-425] [P] [US1]: DigestArticleCard.tsx with whyPicked <= 320 │
                              chars, zero category badges or scores (src/client/components/digest)│
                        [X] T017 [AGY-425] [US1]: useDailyDigest.ts hook with manual localDate,   │
                              "See more" cursor pagination, clarify state (src/client/hooks)      │
                        [X] T018 [AGY-425] [US1]: DigestView.tsx Azure Minimalist header, focus   │
                              <= 240 chars, unified stream, "See more" button, loading skeleton,  │
                              refreshWarning banner (src/client/components/views/DigestView.tsx)  │
                        [X] T019 [AGY-425] [P] [US1]: DigestView.test.tsx component tests:        │
                              clean render, loading skeleton, refreshWarning banner, "See more",  │
                              ADR-009 zero-category/zero-score invariants                          │
                                    │                                                             │
          ┌─────────────────────────┴──────────────────────────────┐                              │
          ▼                                                        ▼                              ▼
[ Phase 4: User Story 2 — Chat Adaptation (P1) — AGY-419 ]  [ Phase 5: User Story 3 — Discuss in Chat (P2) — AGY-420 ]
   [X] T020 [AGY-426] [P] [US2]: Tests — conversational topic   [X] T027 [AGY-428] [P] [US3]: Unit tests —
       shifts, empty-context clarify, acronyms (digestBrief.test)   <ACTIVE_ARTICLE_CONTEXT> prompt injection, untrusted
   [X] T021 [AGY-426] [P] [US2]: Tests — refreshDailyDigest         delimiters, XML breakout neutralization, mutual exclusion
       daily cap (5/day), timezone inheritance, 7d dedupe           state clearing (AccountPartner.test.ts)
       (digestService.test.ts)                                  [X] T028 [AGY-429] [P] [US3]: Component tests —
          │                                                         "Discuss with Atlas" invokes handoff, docks split-screen
          ├─► [X] T022 [AGY-426] [US2]: refreshDailyDigestForCandidate      in <2s (SC-004), jobs regression guard (activeView
          │         with 5/day cap, runs/lock_daily_digest, 7d dedupe       stays 'jobs', panel unmaximised, no 'chat' ViewState)
          │         (src/server/agents/market-pulse/digestService.ts)       (src/client/components/digest/DigestArticleCard.test.tsx)
          │                                                        │
          └─► [X] T023 [AGY-426] [US2]: refresh_daily_digest tool  ├─► [X] T029 [AGY-428] [US3]: <ACTIVE_ARTICLE_CONTEXT>
                    resolving configurable.userId ?? configurable.thread_id     formatting & untrusted delimiter wrapping in
                    (src/server/agents/account-partner/tools.ts)            casualChatNode (AccountPartner.ts)
                    │                                              ├─► [X] T030 [AGY-429] [P] [US3]: Extend pendingHandoff with
                    ▼                                              │         articleContext in src/client/lib/ChatStore.ts
   [X] T024 [AGY-427] [P] [US2]: digestRefreshVersion counter      ├─► [X] T031 [AGY-429] [P] [US3]: Extend sendOnboardingMessageApi
       & notifyDigestUpdated() in src/client/lib/ChatStore.ts      │         with articleContext in src/client/lib/apiClient.ts
   [X] T025 [AGY-427] [US2]: Increment digestRefreshVersion        ├─► [X] T032 [AGY-429] [US3]: handleDiscussArticleWithAtlas
       on SSE turn completion in ChatInterface.tsx                  │         in AppShell.tsx (activeView='digest', unmaximised)
   [X] T026 [AGY-427] [US2]: useDailyDigest.ts silent background   └─► [X] T033 [AGY-429] [US3]: ChatInterface.tsx passes
       revalidation & prepend without layout shift or losing "See more"      pendingHandoff.articleContext & renders context banner
          │                                                        │
          └─────────────────────────┬──────────────────────────────┘
                                    │
                                    ▼
[ Phase 6: Polish, Evals, E2E & Gate Certification — AGY-421, AGY-422 ]
   [X] T034 [AGY-421] [P]: Promptfoo suite with frozen Exa candidate fixtures in evals/daily-digest/
       asserting SC-003 rubric (>=80% brief & curation passing across 5+ held-out fixtures) & injection defense;
       wire into npm run eval:prompts in package.json
   [X] T035 [AGY-421] [P]: Playwright E2E journey (e2e/dailyDigest.spec.ts) testing Digest nav, feed render
       (zero categories/scores), "See more" pagination, and <2s "Discuss with Atlas" split-screen dock (SC-004)
          │
          └─► [X] T036 [AGY-422]: Execute full 4-gate verification matrix in order:
                    1. npm run lint        (clean TypeScript compilation)
                    2. npm test            (100% passing unit & integration tests)
                    3. npm run eval:prompts (100% passing Promptfoo assertions with frozen fixtures)
                    4. npm run test:e2e    (100% passing Playwright journeys)
              [X] T037 [AGY-422]: Record Phase Retrospectives in tasks.md across Phases 1–6 and sync
                    retrospective comments to Jira tickets AGY-413–AGY-422 per Constitution Principle IX
          │
          ▼
[ Phase 7: Convergence Remediation — AGY-421 ]
   [X] T038 [AGY-421]: Enforce SC-001 direct + adjacent mix balance in curateDigestArticles (digestCuration.ts)
       by promoting a missing matchType out of overflow, or backfilling an unselected classified source;
       add unit tests for all-direct, all-adjacent, and exhausted pool in digestBrief.test.ts
          │
          ▼
[ Phase 8: Convergence Follow-up & Architecture Refactoring ]
   [X] T039: Remove keyword/regex intent classifier from deterministic fallback per FR-002
   [X] T040: Decompose digestBrief.ts and digestService.ts into focused modules under 300 LOC (Constitution IV)
   [X] T041 [AGY-430]: Harden CuratedPicksResponseSchema classifications parsing defensively & bound overflow
          │
          ▼
=======================================================================================================================
                            ALL TASKS COMPLETED (T001–T041) & QUALITY GATES CERTIFIED
=======================================================================================================================
```

---

## 2. Daily Digest Curation & Data Flow (ASCII)

```text
[ User opens Digest tab (GET /api/market-intel/digest?localDate=YYYY-MM-DD) ]
       │
       ▼
[ Client sends localDate: YYYY-MM-DD (manually formatted, never toLocaleDateString) ]
       │
       ▼
[ Server clamps localDate to ±1 day of server UTC date -> targetDate ]
       │
       ├──► Edition exists with calendarDate === targetDate && trigger === 'daily_initial'?
       │       ├── YES ──► Build two-tier flattened stream (pure 72h window) ──► Return 200 OK
       │       └── NO  ──► Acquire runs/lock_daily_digest (60s TTL; poll every 500ms up to 10s if held)
       │                      │
       │                      ▼
       │           [ Hydrate PhemeContextSource + sanitized chat from user_profiles/{uid}/messages ]
       │                      │  (strip system handoff payloads jobContext/articleContext)
       │                      ▼
       │           [ interpretDigestBrief — OpenCode Go (src/server/agents/market-pulse/digestInterpret.ts) ]
       │                      ├── kind: 'clarify' ──► Return 200 OK { status: 'needs_clarification', clarifyQuestion }
       │                      └── kind: 'brief'
       │                              │
       │                              ▼
       │           [ Exa-Only Neural Search — 3 bounded parallel queries (<= 5 results each) ]
       │              1. direct-target (profession, industry, directAngle)
       │              2. adjacent-angle (adjacentAngle, transferable domains)
       │              3. coverage-or-context (alternateReadings or macro context)
       │                      │
       │                      ├── Exa Failure / Open Circuit (ProviderCircuitBreaker 5-10 min cooldown, no retries)?
       │                      │      └── YES ──► Return prior editions with refreshWarning (FR-012)
       │                      ▼
       │           [ Deterministic Pre-Curation Filter Pipeline ]
       │              1. assertPhemeQueryNoPII
       │              2. URL canonicalization & format check (^https?://)
       │              3. Non-article noise filter (drop social profiles, bare ATS index roots, snippet < 80 chars)
       │              4. 7-Day Rolling Dedupe: exclude canonicalUrl appearing in ANY edition's articles OR overflowArticles
       │                      │
       │                      ▼
       │           [ sanitizeUntrustedWebText: neutralize XML closing tags from candidate snippets ]
       │                      │
       │                      ▼
       │           [ curateDigestArticles — OpenCode Go (wrapped in <UNTRUSTED_EXTERNAL_WEB_CONTENT>) ]
       │              - Curates 5–6 primary picks (articles) + up to 4 overflow picks (overflowArticles)
       │              - whyPicked (<= 320 chars) from Account Manager perspective
       │              - chatTurnIndex required if evidenceRef === 'chat_turn'
       │              - Post-parser attribution guard rewrites fabricated "you mentioned" claims
       │              - Strips transient matchType, evidenceRef, chatTurnIndex before saving
       │                      │
       │                      ▼
       │           [ Save DailyDigestEdition to user_profiles/{uid}/daily_digests/{editionId} ]
       │              - trigger: 'daily_initial' | 'chat_refresh'
       │              - calendarDate: targetDate
       │              - zero category, direct/adjacent badge, or numeric score keys stored
       │                      │
       │                      ▼
       │           [ Flatten two-tier stream & paginate ]
       │              - Tier 1: all edition.articles (newest first, deduped by canonicalUrl)
       │              - Tier 2: all edition.overflowArticles (excluding URLs in Tier 1)
       │              - Initial: pure 72h window of Tier 1 (limit 12) + nextCursor
       │              - "See more" (?cursor=<articleId>): slices combined stream after cursor (limit 6)
       │                      │
       │                      ▼
       │           [ Release runs/lock_daily_digest in finally ]
```

---

## 3. "Discuss with Atlas" Split-Screen Handoff Flow (ASCII)

```text
[ Candidate clicks "Discuss with Atlas" on DigestArticleCard ]
       │
       ▼
[ AppShell.handleDiscussArticleWithAtlas(article) ]
       │
       ├── activeView remains 'digest' (DigestView stays visible on right side)
       ├── isRightPanelMaximized set to false (<100ms split-screen dock, <2s handoff budget SC-004)
       └── ChatStore.pendingHandoff primed:
              - text: "Let's discuss \"<headline>\" (<source>)."
              - articleContext: { articleId, editionId, headline, url, source, publishedDate, excerpt, whyPicked }
       │
       ▼
[ ChatInterface submits turn to POST /api/onboarding/message/:threadId ]
       │
       ├── Request carries message + articleContext (mutual exclusion: 400 if jobContext also present)
       ├── onboarding.ts passes userId: uid in LangGraph configurable
       ├── OnboardingStateAnnotation nullable reducer applies:
       │      { article_context: validatedArticleContext, job_context: null }
       ├── Message saved in user_profiles/{uid}/messages with articleContext metadata
       │
       ▼
[ AccountPartner.casualChatNode (OpenCode Go) ]
       │
       ├── External article fields sanitized via sanitizeUntrustedWebText
       ├── Injected into prompt wrapped in untrusted delimiters:
       │      <untrusted_external_content>
       │        <ACTIVE_ARTICLE_CONTEXT>
       │          Headline: ...
       │          Source: ...
       │          Excerpt: ...
       │          Why Atlas picked this: ...
       │        </ACTIVE_ARTICLE_CONTEXT>
       │      </untrusted_external_content>
       └── Atlas streams conversational reply acknowledging the article without canned coaching templates
       │
       ▼
[ SSE Stream completes in ChatInterface ]
       │
       └── ChatStore increments digestRefreshVersion
              │
              ▼
[ useDailyDigest background revalidation (if Atlas invoked refresh_daily_digest) ]
       ├── Silently fetches GET /api/market-intel/digest in background (no full skeleton)
       ├── Updates focusSummary and latestGeneratedAt
       └── Prepends newly discovered unduplicated picks to top of feed without losing scroll or "See more" items
```

---

## 4. Module Layout After Decomposition (T040)

`digestBrief.ts` and `digestService.ts` remain stable public facades; the implementation now lives in focused modules, each under the 300-line decomposition threshold (Constitution IV).

| Module | LOC | Responsibility |
|---|---:|---|
| `digestBrief.ts` | 26 | Facade re-exporting the brief modules below |
| `digestText.ts` | 207 | Untrusted-text sanitization, transcript hygiene, URL canonicalization, non-article filtering, article IDs |
| `digestInterpret.ts` | 249 | Interest-brief schemas, OpenCode inference, deterministic fallback (no keyword/regex intent classification), Exa query building |
| `digestCuration.ts` | 299 | Curation schemas, SC-001 direct/adjacent enforcement with overflow promotion + classified-source backfill, `curateDigestArticles` |
| `digestService.ts` | 287 | Lock constants, `getOrCreateDailyDigest`, `refreshDailyDigestForCandidate`, facade re-exports |
| `digestPagination.ts` | 162 | `localDate` clamp, 7-day canonical-URL set, two-tier stream flattening, cursor pagination |
| `digestRetrieval.ts` | 130 | Exa circuit breaker, E2E mock fixtures, bounded parallel retrieval |
| `digestEdition.ts` | 141 | Persisted-edition loading and the brief → retrieval → curation → Firestore generation pipeline |
