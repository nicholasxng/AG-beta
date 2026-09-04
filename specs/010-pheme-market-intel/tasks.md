# Tasks: Pheme — Autonomous Market Intelligence & Research Analyst Agent

**Input**: Design documents from `/specs/010-pheme-market-intel/` (`spec.md`, `plan.md`, `data-model.md`, `research.md`, `contracts/atlas-handoff.ts`, `contracts/api-routes.md`, `quickstart.md`, `checklists/requirements.md`)  
**Feature Branch**: `010-pheme-market-intel`  
**Constitution Authority**: `.specify/memory/constitution.md` (Principles I–IX)  
**JIRA Epic**: [`AGY-204`](https://nicholas-ng.atlassian.net/browse/AGY-204)  

---

## Format: `- [ ] [ID] [JiraKey] [P?] [Story?] Description with file path`

- **[P]**: Parallelizable task (different files, no blocking dependencies on incomplete tasks)
- **[Story]**: User story identifier (`[US1]`, `[US2]`, `[US3]`) for story phases only
- All descriptions include explicit relative repository file paths

---

## Phase 1: Setup (Shared Infrastructure) — `AGY-205` / `AGY-210`

**Purpose**: Establish core data contracts, Zod validation schemas, environment variable validation, PII assertion guards, and test fixtures for market intelligence.

- [X] T001 [AGY-210] [P] Define core domain types and Zod schemas (`MarketSignalSchema`, `ResearchMissionSchema`, `IntelligenceDossierSchema`, `CustomArticleInsightSchema`, `CurationTelemetrySchema`, `DossierFeedbackTelemetrySchema`) in `src/server/agents/market-pulse/types.ts`
- [X] T002 [AGY-210] [P] Implement outbound query PII assertion module reusing `src/server/lib/search/piiGuard.ts` in `src/server/agents/market-pulse/piiAssertion.ts`
- [X] T003 [AGY-210] [P] Configure Vitest unit tests for PII assertion and schema validation in `src/server/agents/market-pulse/piiAssertion.test.ts`
- [X] T004 [AGY-210] [P] Register `ENABLE_PHEME_SCHEDULER` and operational settings in `envSchema` in `src/server/config/env.ts`
- [X] T005 [AGY-210] [P] Define client-side TypeScript domain types and UI interfaces in `src/client/types/marketIntel.ts`

### Phase 1 Retrospective
- **Gaps / Discoveries**: In Zod 3, `z.record()` requires 2 arguments `z.record(keySchema, valueSchema)` rather than single-argument form to satisfy TypeScript compiler rules.
- **Root Cause**: `z.record(z.unknown())` lacked key schema parameter, causing `error TS2554`.
- **Fix Applied**: Updated `errorDiagnostics` and `dismissalReasons` schemas to explicitly use `z.record(z.string(), ...)`.
- **Process Improvement**: Verified full project type safety with `npm run lint` immediately following schema authoring. 

---

## Phase 2: Foundational (Blocking Prerequisites) — `AGY-205` / `AGY-211`, `AGY-212`

**Purpose**: Establish database security rules, composite query indexes, candidate context hydration, domain prompt templates, and the central `PhemeService` facade with lazy delegates.

**⚠️ CRITICAL**: No user story work can begin until this phase is complete.

- [X] T006 [AGY-211] Update `firestore.rules` to permit authenticated candidate owner access to the 5 market intel subcollections (`market_signals`, `research_missions`, `intelligence_dossiers`, `custom_insights`, `market_telemetry`) in `firestore.rules`
- [X] T007 [AGY-211] [P] Create `firestore.indexes.json` with composite indexes for active signals (`status == 'active'`, `retrievedAt DESC`), cross-sweep deduplication (`targetEntity`, `retrievedAt`), and pending research missions (`status IN ['queued', 'in_progress']`, `requestedAt ASC`) in `firestore.indexes.json`
- [X] T008 [AGY-211] Implement candidate context hydration and sparse profile detection (FR-015) in `src/server/agents/market-pulse/contextSource.ts`
- [X] T009 [AGY-211] [P] Implement unit tests for candidate context hydration and sparse brief halting in `src/server/agents/market-pulse/contextSource.test.ts`
- [X] T010 [AGY-212] Implement domain prompt templates for the "So What?" relevance gate, source tier ranking, contradictory-signal handling, and 4-section dossier synthesis in `src/server/agents/market-pulse/prompts.ts`
- [X] T011 [AGY-212] Implement central `PhemeService` facade with `getAtlasBriefingContext` and lazy/pluggable delegation for `missionWorker` and `distillationService` in `src/server/agents/market-pulse/phemeService.ts`
- [X] T012 [AGY-212] [P] Implement unit tests for `PhemeService` facade with mocked delegates in `src/server/agents/market-pulse/phemeService.test.ts`

**Checkpoint**: Core schemas, environment knobs, security rules, indexes, context hydration, and service facade validated; user story implementation can begin.

### Phase 2 Retrospective
- **Gaps / Discoveries**: Loosely typed Firestore `searchBrief` collections caused implicit `any` parameters in array transforms; mock `CandidateMarketContext` in `phemeService.test.ts` omitted `seniorityLevel` and `currentEmployer`.
- **Root Cause**: `snap.data()` return type is untyped record, causing `.map` / `.filter` callbacks to infer `any` under `noImplicitAny`; `CandidateMarketContext` interface requires non-optional `seniorityLevel` and `currentEmployer`.
- **Fix Applied**: Added explicit type annotations (`rawExclusionItems: unknown[]`) and predicates in `contextSource.ts`; added missing properties to sparse mock in `phemeService.test.ts`.
- **Process Improvement**: Verified `npm run lint` and `npx vitest run src/server/agents/market-pulse/` (26/26 tests passing) prior to phase gate closure. 

---

## Phase 3: User Story 1 - Ambient Company & Curated Topic Intelligence with Direct Delivery (Priority: P1) 🎯 MVP — `AGY-206` / `AGY-213`, `AGY-214`, `AGY-215`

**Goal**: Deliver autonomous background intelligence sweeps strictly scoped to target companies (weekly) and curated topics (monthly), with a "So What?" relevance gate, provenance counter, briefing card in `JobsView.tsx`, signal curation controls (dismiss / save-to-prep), pre-turn `market_context` state hydration, and `<ACTIVE_MARKET_PULSE>` prompt injection in Atlas `casualChatNode`.

**Independent Test**: Trigger an ambient sweep (`POST /api/market-intel/sweep`) for a candidate with target companies, verify ≤5 signals appear in `GET /api/market-intel/briefing` with provenance count ("4 evaluated, 1 passed gate"), verify dismissing a signal mutes it permanently, and verify Atlas references active signals during chat turns.

### Tests for User Story 1
- [X] T013 [AGY-213] [P] [US1] Implement unit test suite for ambient sweep runner, relevance gate filtering, deduplication, and contradictory signal handling in `src/server/agents/market-pulse/marketPulseRunner.test.ts`
- [X] T014 [AGY-213] [P] [US1] Implement route contract tests for ambient briefing, dismiss, and save-to-prep endpoints in `src/server/api/routes.market-intel.test.ts`

### Implementation for User Story 1
- [X] T015 [AGY-213] [US1] Implement ambient sweep runner with lease locking, query execution, and provenance calculation in `src/server/agents/market-pulse/marketPulseRunner.ts`
- [X] T016 [AGY-213] [US1] Implement cross-sweep deduplication against dismissed/saved signals and contradictory-signal confidence capping (`medium`/`unverified`) in `src/server/agents/market-pulse/marketPulseRunner.ts`
- [X] T017 [AGY-213] [US1] Implement in-process ambient sweep interval scheduler for weekly and monthly cadences in `src/server/agents/market-pulse/scheduler.ts`
- [X] T018 [AGY-214] [US1] Register ambient intelligence endpoints (`GET /api/market-intel/briefing`, `POST /api/market-intel/signals/:id/dismiss`, `POST /api/market-intel/signals/:id/save-to-prep`, `POST /api/market-intel/sweep`) in `src/server/api/routes.ts`
- [X] T019 [AGY-214] [US1] Extend `OnboardingStateAnnotation` with `market_context` and inject `<ACTIVE_MARKET_PULSE>` block into `casualChatNode` in `src/server/agents/account-partner/AccountPartner.ts`
- [X] T020 [AGY-214] [US1] Wire pre-turn `market_context` state hydration via `PhemeService.getAtlasBriefingContext(uid)` into `POST /api/chat` before LangGraph workflow execution in `src/server/api/routes.ts`
- [X] T021 [AGY-215] [P] [US1] Implement `useMarketBriefing` custom hook with optimistic dismiss/save-to-prep updates in `src/client/hooks/useMarketBriefing.ts`
- [X] T022 [AGY-215] [P] [US1] Implement `SignalCurationMenu` component with dismiss reason chips and save-to-prep button in `src/client/components/market-intel/SignalCurationMenu.tsx`
- [X] T023 [AGY-215] [US1] Implement `MarketBriefingCard` component with ≤5 signals, source tier badges, confidence pills, provenance counter, and sparse profile callout banner in `src/client/components/market-intel/MarketBriefingCard.tsx`
- [X] T024 [AGY-215] [US1] Mount `MarketBriefingCard` directly above the Kanban board in `src/client/components/views/JobsView.tsx`

**Checkpoint**: User Story 1 (MVP) is fully functional and independently testable across backend sweeps, Atlas chat injection, and frontend briefing card.

### Phase 3 Retrospective
- **Gaps / Discoveries**:
  1. `ExecutionAttempt` in `_agent-kit/types.ts` expects execution metadata under `diagnostics` and failure reasons in `stageFailureReasons` rather than root properties.
  2. Telemetry persistence required strict alignment with `CurationTelemetrySchema`.
  3. `MarketBriefingCard` dismiss button conflicted with `JobsView` banner dismiss button in test queries using broad regex `/Dismiss/i`.
- **Root Cause**: Telemetry schema rigidity and accessible name collision in DOM queries.
- **Fix Applied**: Aligned `recordExecutionAttempt` and `telemetryData` with exact schema definitions, pinned DOM button queries to exact regex `^Dismiss$`, and validated all 73+ tests pass cleanly with 0 TypeScript compiler errors.
- **Process Improvement**: Run `tsc --noEmit` and component unit tests synchronously following both backend contract updates and UI mountings to catch subtle naming collisions early.

---

## Phase 4: User Story 2 - On-Demand Commissioned Research Missions (Priority: P2) — `AGY-207` / `AGY-216`, `AGY-217`, `AGY-218`

**Goal**: Deliver asynchronous deep-dive research missions commissioned via natural language in chat or API, executing background investigations using Exa and Google Grounding with intermediate `progressState` updates, producing structured 4-section intelligence dossiers (*Standard*, *Modern Edge*, *Traps*, *Positioning Playbook*), rendering in `DossierDrawer.tsx` with SC-006 rating footer, and supporting progressive disclosure in Atlas.

**Independent Test**: Commission a mission via `POST /api/market-intel/missions` (or conversational inquiry "Investigate FinOps tooling for infra TPMs"), verify immediate 202 response with acknowledgment (<2s SLA), verify asynchronous progression from `queued` to `in_progress` (with `progressState` updates) to `completed`, verify compiled dossier contains 4 structured sections with citations, and verify feedback submission via `POST /api/market-intel/missions/:id/feedback`.

### Tests for User Story 2
- [ ] T025 [AGY-216] [P] [US2] Implement unit test suite for asynchronous research mission worker, state machine transitions, `progressState` updates, and search query routing in `src/server/agents/market-pulse/missionWorker.test.ts`
- [ ] T026 [AGY-216] [P] [US2] Implement route contract tests for mission commissioning, polling, and feedback endpoints in `src/server/api/routes.missions.test.ts`

### Implementation for User Story 2
- [ ] T027 [AGY-216] [US2] Implement 4-state asynchronous research mission worker (`queued` → `in_progress` → `completed` | `failed`) with lease locking and live `progressState` updates (e.g. "Searching engineering blogs (2/3)...") in `src/server/agents/market-pulse/missionWorker.ts`
- [ ] T028 [AGY-216] [US2] Implement multi-query intent routing to Exa (`company`, `research paper`) and Google Search Grounding with circuit breaker in `src/server/agents/market-pulse/missionWorker.ts`
- [ ] T029 [AGY-216] [US2] Implement 4-section structured playbook compiler (*Standard*, *Modern Edge*, *Traps*, *Positioning*) and 30-day expiration stale flag in `src/server/agents/market-pulse/missionWorker.ts`
- [ ] T030 [AGY-217] [US2] Implement conversational intent classifier (`detectChatIntelligenceIntent`) for research mission keywords and plug into `PhemeService.commissionMission` in `src/server/agents/market-pulse/phemeService.ts`
- [ ] T031 [AGY-217] [US2] Integrate pre-turn chat intent pre-flight and non-blocking mission dispatch in `POST /api/chat` in `src/server/api/routes.ts`
- [ ] T032 [AGY-217] [US2] Implement progressive disclosure (FR-012) via lazy dossier lookup (`getDossierForTopicOrEntity`) and conversational stale-dossier refresh prompt ("Dossier is older than 30 days — would you like me to re-investigate?", FR-013) during chat turns in `src/server/agents/account-partner/AccountPartner.ts`
- [ ] T033 [AGY-218] [US2] Register research mission endpoints (`POST /api/market-intel/missions`, `GET /api/market-intel/missions/:id`, `POST /api/market-intel/missions/:id/feedback`) in `src/server/api/routes.ts`
- [ ] T034 [AGY-218] [P] [US2] Implement `useResearchMission` custom hook for commissioning, polling active missions with `progressState`, and submitting feedback in `src/client/hooks/useResearchMission.ts`
- [ ] T035 [AGY-218] [US2] Implement `DossierDrawer` component with 4-section collapsible playbook viewer, citation links, stale-warning banner with one-click "Refresh Investigation" button (FR-013), and SC-006 rating footer (1–5 stars + downstream action tags) in `src/client/components/market-intel/DossierDrawer.tsx`

**Checkpoint**: User Stories 1 AND 2 are fully functional and testable independently.

### Phase 4 Retrospective
- **Gaps / Discoveries**: 
- **Root Cause**: 
- **Fix Applied**: 
- **Process Improvement**: 

---

## Phase 5: User Story 3 - In-Chat Link & Article Distillation (Priority: P3) — `AGY-208` / `AGY-219`, `AGY-220`

**Goal**: Ingest public article URLs or raw text snippets dropped into chat, strip HTML noise, isolate external content in `<UNTRUSTED_EXTERNAL_WEB_CONTENT>` tags, distill 2–5 high-signal takeaways mapped to target profile in a single pass using Gemini 1M+ context, plug into `PhemeService.distillInChatContent`, and handle paywalled/dead URLs with text-paste fallback (FR-011).

**Independent Test**: Submit a public URL or text excerpt to `POST /api/market-intel/distill` (or paste a link in Atlas chat), verify extraction returns 2–5 structured takeaways with candidate application within 15 seconds, and verify that inaccessible URLs return 422 `PAYWALLED_OR_INACCESSIBLE` with a prompt to paste text directly.

### Tests for User Story 3
- [ ] T036 [AGY-219] [P] [US3] Implement unit test suite for web extraction sanitization, delimiter isolation, and full-doc distillation in `src/server/agents/market-pulse/distillationService.test.ts`
- [ ] T037 [AGY-219] [P] [US3] Implement route contract tests for distillation endpoint and 422 paywall handling in `src/server/api/routes.distill.test.ts`

### Implementation for User Story 3
- [ ] T038 [AGY-219] [US3] Implement web content extraction, HTML structural stripping, and `<UNTRUSTED_EXTERNAL_WEB_CONTENT>` delimiter isolation in `src/server/agents/market-pulse/distillationService.ts`
- [ ] T039 [AGY-219] [US3] Implement single-pass Gemini 1M+ full-doc distillation producing 2–5 takeaways mapped to `CustomArticleInsightSchema` and plug into `PhemeService.distillInChatContent` in `src/server/agents/market-pulse/distillationService.ts`
- [ ] T040 [AGY-219] [US3] Implement paywall and unreachable URL error detection returning 422 `PAYWALLED_OR_INACCESSIBLE` with text-paste fallback in `src/server/agents/market-pulse/distillationService.ts`
- [ ] T041 [AGY-220] [US3] Register `POST /api/market-intel/distill` endpoint in `src/server/api/routes.ts`
- [ ] T042 [AGY-220] [US3] Extend existing `POST /api/chat` pre-flight dispatcher from US2 (T031) with URL and excerpt distillation pre-flight in `src/server/api/routes.ts`

**Checkpoint**: All three user stories are now independently functional and integrated.

### Phase 5 Retrospective
- **Gaps / Discoveries**: 
- **Root Cause**: 
- **Fix Applied**: 
- **Process Improvement**: 

---

## Phase 6: Polish & Cross-Cutting Concerns — `AGY-209` / `AGY-221`, `AGY-222`

**Purpose**: Gate precision telemetry tracking (SC-007), end-to-end integration testing, full test suite validation, and documentation updates.

- [ ] T043 [AGY-221] [P] Implement rolling 4-week gate precision telemetry calculation (`CurationTelemetry` / SC-007) in `src/server/agents/market-pulse/phemeService.ts`
- [ ] T044 [AGY-221] [P] Implement end-to-end integration test covering ambient sweep, signal curation, research mission lifecycle (asserting SC-003 <2s ack and p90 <60s compilation SLA), and distillation (asserting SC-004 <15s extraction SLA) in `src/server/agents/market-pulse/phemeLifecycle.test.ts`
- [ ] T045 [AGY-222] Execute full Vitest test suite (`npx vitest run src/server/agents/market-pulse`), verify 0 candidate PII leaks (`piiAssertion.test.ts`), and run `npm run lint` in repository root
- [ ] T046 [AGY-222] [P] Update `specs/010-pheme-market-intel/quickstart.md` with verified execution logs and verification recipes

### Phase 6 Retrospective
- **Gaps / Discoveries**: 
- **Root Cause**: 
- **Fix Applied**: 
- **Process Improvement**: 

---

## Dependencies & Execution Order

### Phase Dependencies

```
[Phase 1: Setup]
       │
       ▼
[Phase 2: Foundational] ◄─── (BLOCKS all user stories)
       │
       ├───────────────────────────────┬───────────────────────────────┐
       ▼                               ▼                               ▼
[Phase 3: US1 - Ambient]        [Phase 4: US2 - Missions]       [Phase 5: US3 - Distillation]
  (Priority: P1) 🎯 MVP           (Priority: P2)                  (Priority: P3)
       │                               │                               │
       └───────────────────────────────┼───────────────────────────────┘
                                       │
                                       ▼
                         [Phase 6: Polish & Cross-Cutting]
```

### User Story Dependencies

- **User Story 1 (P1)**: Depends on Phase 1 & Phase 2. Delivers MVP: ambient sweeps, briefing card, curation, pre-turn `market_context` state hydration in `POST /api/chat`, and Atlas `<ACTIVE_MARKET_PULSE>` injection.
- **User Story 2 (P2)**: Depends on Phase 1 & Phase 2. Plugs concrete `missionWorker` into `PhemeService.commissionMission`, wires chat intent dispatcher into `POST /api/chat`, and renders `DossierDrawer.tsx`.
- **User Story 3 (P3)**: Depends on Phase 1 & Phase 2. Plugs `distillationService` into `PhemeService.distillInChatContent` and extends the `POST /api/chat` pre-flight dispatcher from US2.

### Parallel Opportunities

- **Phase 1 (Setup)**: T001, T002, T003, T004, T005 can all execute in parallel.
- **Phase 2 (Foundational)**: T007, T009, T012 can run in parallel while T006, T008, T010, T011 are built.
- **Phase 3 (US1)**: T013, T014 test tasks run in parallel; T021 (hook) and T022 (menu component) can run in parallel with runner implementation.
- **Phase 4 (US2)**: T025, T026 test tasks run in parallel; T034 (hook) can run in parallel with backend worker tasks.
- **Phase 5 (US3)**: T036, T037 test tasks run in parallel.
- **Phase 6 (Polish)**: T043, T044, T046 can execute in parallel.
