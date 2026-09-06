# Tasks: AGY-204 — Pheme: Autonomous Market Intelligence & Research Analyst Agent

**Input**: Design documents from `/specs/AGY-204-pheme-market-intel/` (`spec.md`, `plan.md`, `data-model.md`, `research.md`, `contracts/atlas-handoff.ts`, `contracts/api-routes.md`, `quickstart.md`, `checklists/requirements.md`)  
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

#### Phase 3 Retrospective
- **Gaps / Discoveries**:
  1. `ExecutionAttempt` in `_agent-kit/types.ts` expects execution metadata under `diagnostics` and failure reasons in `stageFailureReasons` rather than root properties.
  2. Telemetry persistence required strict alignment with `CurationTelemetrySchema`.
  3. `MarketBriefingCard` dismiss button conflicted with `JobsView` banner dismiss button in test queries using broad regex `/Dismiss/i`.
  4. **Code & Test Review Findings**: Code Reviewer and Test Analyzer identified critical areas requiring remediation before proceeding:
     - *CR-HIGH-1 (Scheduler boot)*: Addressed by AGY-223 / `main` commit `eafb9a7` — cold starts on Cloud Run are decoupled from in-process loops and sweeps to prevent crawler bot Exa spend ($0 boot spend). Sweeps are triggered solely via Cloud Scheduler HTTP requests.
     - *CR-HIGH-2 (Sweep auth)*: `/sweep` route only accepted `x-scheduler-secret`; the UI "Run Sweep" button sends Bearer token. Requires dual-channel auth matching `/jobs/discover`.
     - *CR-HIGH-3 (Provenance counter)*: Telemetry schema lacked `evaluatedCount`, `passedGateCount`, `lastSweepDate`; briefing card defaulted to active signal count.
     - *TRA-HIGH-1, TRA-HIGH-2 & CR-MED-10 (Atlas SPA Chat Hydration)*: The active web SPA chats via `POST /api/onboarding/message/:threadId` (`onboarding.ts:471`), not `POST /api/chat`. `market_context` was never injected into the active onboarding thread.
     - *CR-MED-4 (Active-cap slice bug)*: `availableSlots > 0 ? availableSlots : MAX_ACTIVE_SIGNALS` slices 5 more when slots are 0.
     - *CR-MED-5 (Candidate PII in search)*: `candidateName` omitted in PII assertion context in `marketPulseRunner.ts`.
     - *CR-MED-6 (Zod validation & field drift)*: Missing `.safeParse()` on signals before `.set()` and field drift (`dismissalReason`/`dismissalNotes` vs `dismissalFeedback`, `savedAt` vs `savedToPrepAt`).
     - *CR-MED-7 (Topic sweep scoping)*: Monthly sweep falling back to company queries when no topics are configured (violates FR-001 topic scoping).
     - *CR-MED-8 (Community tier confidence)*: Community tier sources not deterministically clamped to `confidence = 'unverified'` (FR-003).
     - *CR-MED-9 (Permanent deduplication)*: Dismissed and saved signals purged from dedupe set after 60 days instead of permanent deduplication (FR-005).
     - *CR-LOW-11 & TRA-HIGH-3 (Circuit Breaker failover)*: `ProviderCircuitBreaker` Exa -> Google Grounding fallback wiring and tests missing in `marketPulseRunner.ts`.
     - *TRA-HIGH-4 (Relevance gate-FAIL test)*: Missing test verifying gate-FAIL signals are discarded without persistence.
     - *Deferred to Phase 6 (Minor Test Gaps)*: TRA-MED-6 (save-to-prep rollback overclaim test), TRA-MED-8 (query call-path `.where/.orderBy/.limit` assertions), and TRA-MED-10 (`useMarketBriefing` stale-response race test).
- **Root Cause**: Autonomous sweep lifecycle assumptions vs. serverless cold-start reality, dual route auth disparity, SPA routing path split (`onboarding.ts` vs `chat`), and missing edge case validation branches.
- **Fix Applied**: Merged `main` (`eafb9a7`), established Phase 3.5 Remediation Gate with tasks T024A–T024F to remediate all findings before starting User Story 2.
- **Process Improvement**: Run adversarial code reviews and route-level test traces between story phases; enforce contract alignment across serverless deployment boundaries.

---

## Phase 3.5: User Story 1 Review Remediation & Cloud Scheduler Alignment Gate — `AGY-206` Remediation

**Purpose**: Resolve review findings from the Phase 3 Code Review and Test Analysis, align with the decoupled container boot architecture (AGY-223 / `main`), and harden ambient sweep execution before proceeding to User Story 2.

**⚠️ CRITICAL**: Blocks Phase 4 (US2) and Phase 5 (US3) until all remediation tasks and verification tests pass.

- [X] T024A [AGY-214] [US1] Implement dual-channel authentication in `POST /api/market-intel/sweep` supporting both `x-scheduler-secret` (Cloud Scheduler) and authenticated candidate Bearer token (Web UI Run Sweep button) in `src/server/api/routes.ts` *(Fixes CR-HIGH-2)*
- [X] T024B [AGY-213] [US1] Update `CurationTelemetrySchema` with `evaluatedCount`, `passedGateCount`, and `lastSweepDate`, and synchronize sweep provenance persistence and retrieval in `src/server/agents/market-pulse/types.ts`, `src/server/agents/market-pulse/marketPulseRunner.ts`, and `src/server/api/routes.ts` *(Fixes CR-HIGH-3)*
- [X] T024C [AGY-214] [US1] Hydrate `market_context` via `PhemeService.getAtlasBriefingContext` into `src/server/api/onboarding.ts:471` alongside `job_context` before LangGraph workflow execution, with unit tests in `src/server/api/onboarding.test.ts` *(Fixes TRA-HIGH-1, TRA-HIGH-2, CR-MED-10)*
- [X] T024D [AGY-213] [US1] Harden `marketPulseRunner` edge cases and signal persistence: fix active-cap slice when `availableSlots <= 0` (CR-MED-4), pass `candidateName` into PII assertion context (CR-MED-5), enforce Zod validation `.safeParse()` on all signals before `.set()` and align field names (`dismissalFeedback`, `savedToPrepAt`, `dismissedAt`) across `marketPulseRunner.ts` and `routes.ts` (CR-MED-6), strictly scope monthly sweeps to curated topics without falling back to company queries (CR-MED-7), clamp community tier sources to `confidence = 'unverified'` (CR-MED-8 / FR-003), and enforce permanent deduplication against dismissed/saved signals (CR-MED-9 / FR-005) in `src/server/agents/market-pulse/marketPulseRunner.ts` and `src/server/api/routes.ts`
- [X] T024E [AGY-213] [US1] Wire `ProviderCircuitBreaker` failover from Exa to Google Search Grounding with unit test verification in `src/server/agents/market-pulse/marketPulseRunner.ts` and `src/server/agents/market-pulse/marketPulseRunner.test.ts` *(Fixes CR-LOW-11, TRA-HIGH-3)*
- [X] T024F [AGY-213] [P] [US1] Add unit and contract tests verifying gate-FAIL non-persistence in `src/server/agents/market-pulse/marketPulseRunner.test.ts` and dual-channel auth verification in `src/server/api/routes.market-intel.test.ts` *(Fixes TRA-HIGH-4 & CR-HIGH-2 test verification)*
- [X] T024G [AGY-213] [US1] Eliminate LLM gate reasoning latency & backoff stalls: Implement `thinkingBudget: 0` for `gemini-2.5*` and `gemini-3.7*` model families in `src/server/lib/llm.ts`; reset `backoff = 200ms` when failing over to `fallbackModel` on 429/timeout so failover does not inherit primary model 60s quota sleep.
- [X] T024H [AGY-213] [US1] Pre-gate cross-status URL deduplication & search volume governance: Move `existingSignals` retrieval before search loop; pre-filter Exa search results against all statuses (`dismissed`, `saved_to_prep`, 60-day `active`) and batch dedupe before invoking relevance gate; clamp Exa `numResults: 2` per target entity (≤2 per entity, max 10 across 5 targets) and break early when `rawCandidateSignals.length >= MAX_ACTIVE_SIGNALS` in `src/server/agents/market-pulse/marketPulseRunner.ts`.
- [X] T024I [AGY-213] [P] [US1] Unit test coverage for LLM failover & pre-gate dedupe: Add unit tests in `src/server/lib/llm.test.ts` verifying fast-failover zero-sleep backoff and `thinkingBudget: 0` configuration; update `src/server/agents/market-pulse/marketPulseRunner.test.ts` to assert pre-gate cross-status deduplication, `numResults: 2`, and early exit.

**Checkpoint**: All Phase 3.5 review remediations pass Vitest and linting; container cold starts remain strictly passive ($0 boot spend). Note: minor test gaps (TRA-MED-6 save-to-prep rollback overclaim, TRA-MED-8 query call-path assertions, TRA-MED-10 `useMarketBriefing` stale-response race) are explicitly deferred to Phase 6 (T044/T045).

---

## Phase 4: User Story 2 - On-Demand Commissioned Research Missions (Priority: P2) — `AGY-207` / `AGY-216`, `AGY-217`, `AGY-218`

**Goal**: Deliver asynchronous deep-dive research missions commissioned via natural language in chat or API, executing background investigations using Exa and Google Grounding with intermediate `progressState` updates, producing structured 4-section intelligence dossiers (*Standard*, *Modern Edge*, *Traps*, *Positioning Playbook*), rendering in `DossierDrawer.tsx` with SC-006 rating footer, and supporting progressive disclosure in Atlas.

**Independent Test**: Commission a mission via `POST /api/market-intel/missions` (or conversational inquiry "Investigate FinOps tooling for infra TPMs"), verify immediate 202 response with acknowledgment (<2s SLA), verify asynchronous progression from `queued` to `in_progress` (with `progressState` updates) to `completed`, verify compiled dossier contains 4 structured sections with citations, and verify feedback submission via `POST /api/market-intel/missions/:id/feedback`.

### Tests for User Story 2
- [X] T025 [AGY-216] [P] [US2] Implement unit test suite for asynchronous research mission worker, state machine transitions, `progressState` updates, and search query routing in `src/server/agents/market-pulse/missionWorker.test.ts`
- [X] T026 [AGY-216] [P] [US2] Implement route contract tests for mission commissioning, polling, and feedback endpoints in `src/server/api/routes.missions.test.ts`

### Implementation for User Story 2
- [X] T027 [AGY-216] [US2] Implement 4-state asynchronous research mission worker (`queued` → `in_progress` → `completed` | `failed`) with lease locking and live `progressState` updates (e.g. "Searching engineering blogs (2/3)...") in `src/server/agents/market-pulse/missionWorker.ts`
- [X] T028 [AGY-216] [US2] Implement multi-query intent routing to Exa (`company`, `research paper`) and Google Search Grounding with circuit breaker in `src/server/agents/market-pulse/missionWorker.ts`
- [X] T029 [AGY-216] [US2] Implement 4-section structured playbook compiler (*Standard*, *Modern Edge*, *Traps*, *Positioning*) and 30-day expiration stale flag in `src/server/agents/market-pulse/missionWorker.ts`
- [X] T030 [AGY-217] [US2] Implement conversational intent classifier (`detectChatIntelligenceIntent`) for research mission keywords and plug into `PhemeService.commissionMission` in `src/server/agents/market-pulse/phemeService.ts`
- [X] T031 [AGY-217] [US2] Integrate pre-turn chat intent pre-flight and non-blocking mission dispatch in `POST /api/chat` in `src/server/api/routes.ts` (and `src/server/api/onboarding.ts` per Finding I1)
- [X] T032 [AGY-217] [US2] Implement progressive disclosure (FR-012) via lazy dossier lookup (`getDossierForTopicOrEntity`) and conversational stale-dossier refresh prompt ("Dossier is older than 30 days — would you like me to re-investigate?", FR-013) during chat turns in `src/server/agents/account-partner/AccountPartner.ts`
- [X] T033 [AGY-218] [US2] Register research mission endpoints (`POST /api/market-intel/missions`, `GET /api/market-intel/missions/:id`, `POST /api/market-intel/missions/:id/feedback`, `GET /api/market-intel/dossiers/:id`) in `src/server/api/routes.ts`
- [X] T034 [AGY-218] [P] [US2] Implement `useResearchMission` custom hook for commissioning, polling active missions with `progressState`, and submitting feedback in `src/client/hooks/useResearchMission.ts`
- [X] T035 [AGY-218] [US2] Implement `DossierDrawer` component with 4-section collapsible playbook viewer, citation links, stale-warning banner with one-click "Refresh Investigation" button (FR-013), and SC-006 rating footer (1–5 stars + downstream action tags) in `src/client/components/market-intel/DossierDrawer.tsx`

**Checkpoint**: User Stories 1 AND 2 are fully functional and testable independently.

### Phase 4 Retrospective
- **Gaps / Discoveries**: Local loopback TCP socket binding in Supertest tests requires `BypassSandbox: true` due to macOS sandbox policies; interactive chat runs through `onboarding.ts` while headless agent runs through `routes.ts`; initial status in `useResearchMission` immediately shifts from `queued` to `in_progress` due to synchronous first fetch.
- **Root Cause**: Architectural separation between interactive SPA SSE stream and headless chat supervisor endpoints.
- **Fix Applied**: Wired intent pre-flight into both `onboarding.ts` and `routes.ts`; registered full REST route surface for research missions and dossiers; validated 100% test coverage across worker, routes, hook, and UI drawer.
- **Process Improvement**: Ensure both chat pipelines (`onboarding.ts` and `routes.ts`) are included in contract test suites for cross-cutting conversation intent triggers. 

---

## Phase 5: User Story 3 - In-Chat Link & Article Distillation (Priority: P3) — `AGY-208` / `AGY-219`, `AGY-220`

**Goal**: Ingest public article URLs or raw text snippets dropped into chat, strip HTML noise, isolate external content in `<UNTRUSTED_EXTERNAL_WEB_CONTENT>` tags, distill 2–5 high-signal takeaways mapped to target profile in a single pass using Gemini 1M+ context, plug into `PhemeService.distillInChatContent`, and handle paywalled/dead URLs with text-paste fallback (FR-011).

**Independent Test**: Submit a public URL or text excerpt to `POST /api/market-intel/distill` (or paste a link in Atlas chat), verify extraction returns 2–5 structured takeaways with candidate application within 15 seconds, and verify that inaccessible URLs return 422 `PAYWALLED_OR_INACCESSIBLE` with a prompt to paste text directly.

### Tests for User Story 3
- [X] T036 [AGY-219] [P] [US3] Implement unit test suite for web extraction sanitization, delimiter isolation, and full-doc distillation in `src/server/agents/market-pulse/distillationService.test.ts`
- [X] T037 [AGY-219] [P] [US3] Implement route contract tests for distillation endpoint and 422 paywall handling in `src/server/api/routes.distill.test.ts`

### Implementation for User Story 3
- [X] T038 [AGY-219] [US3] Implement web content extraction, HTML structural stripping, and `<UNTRUSTED_EXTERNAL_WEB_CONTENT>` delimiter isolation in `src/server/agents/market-pulse/distillationService.ts`
- [X] T039 [AGY-219] [US3] Implement single-pass Gemini 1M+ full-doc distillation producing 2–5 takeaways mapped to `CustomArticleInsightSchema` and plug into `PhemeService.distillInChatContent` in `src/server/agents/market-pulse/distillationService.ts`
- [X] T040 [AGY-219] [US3] Implement paywall and unreachable URL error detection returning 422 `PAYWALLED_OR_INACCESSIBLE` with text-paste fallback in `src/server/agents/market-pulse/distillationService.ts`
- [X] T041 [AGY-220] [US3] Register `POST /api/market-intel/distill` endpoint in `src/server/api/routes.ts`
- [X] T042 [AGY-220] [US3] Extend existing `POST /api/chat` pre-flight dispatcher from US2 (T031) with URL and excerpt distillation pre-flight in `src/server/api/routes.ts` (and `src/server/api/onboarding.ts` per Finding I1)

**Checkpoint**: All three user stories are now independently functional and integrated.

### Phase 5 Retrospective
- **Gaps / Discoveries**: `callLLMWithResponse` expects `(prompt, config)` with `{ text: string }` return signature rather than single-object format; Vitest class mocks for constructor injection (`new PhemeContextSource()`) require class syntax rather than arrow functions; `buildDistillationPrompt` character slice was previously capped at 15,000 characters, risking truncation on long whitepapers or legal briefs in Gemini's 1M+ context window.
- **Root Cause**: LLM caller signature drift and unnecessary character slice constraint in prompt template.
- **Fix Applied**: Conformed `callLLMWithResponse` call-site and mock expectations; expanded `buildDistillationPrompt` slice to 500,000 characters for full-doc single-pass ingestion; made `contextSource` injectable with default instance in `distillContent`; added graceful fallback in `PhemeService.distillInChatContent` while enforcing strict 422 `PAYWALLED_OR_INACCESSIBLE` errors at `POST /api/market-intel/distill`; integrated pre-flight in both `routes.ts` and `onboarding.ts`.
- **Process Improvement**: Verify shared library call signatures (`llm.ts`) directly before implementing callers; maintain dual chat pipeline coverage for all chat intent hooks. 

---

## Phase 6: Polish & Cross-Cutting Concerns — `AGY-209` / `AGY-221`, `AGY-222`

**Purpose**: Gate precision telemetry tracking (SC-007), end-to-end integration testing, full test suite validation, and documentation updates.

- [X] T043 [AGY-221] [P] Implement rolling 4-week gate precision telemetry calculation (`CurationTelemetry` / SC-007) in `src/server/agents/market-pulse/phemeService.ts`
- [X] T044 [AGY-221] [P] Implement end-to-end integration test covering ambient sweep, signal curation, research mission lifecycle (asserting SC-003 <2s ack and p90 <60s compilation SLA), and distillation (asserting SC-004 <15s extraction SLA) in `src/server/agents/market-pulse/phemeLifecycle.test.ts`
- [X] T045 [AGY-222] Execute full Vitest test suite (`npx vitest run src/server/agents/market-pulse`), verify 0 candidate PII leaks (`piiAssertion.test.ts`), and run `npm run lint` in repository root
- [X] T046 [AGY-222] [P] Update `specs/AGY-204-pheme-market-intel/quickstart.md` with verified execution logs and verification recipes

### Phase 6 Retrospective
- **Gaps / Discoveries**: `executeResearchMission` expects `(candidateId, missionId)` rather than inverted arguments; `acquireLeaseLock` returns `{ acquired: boolean, lockId: string }` rather than string lockId; `searchWithGoogleGrounding` resolves `{ text, chunks }` rather than array; `POST /api/market-intel/missions/:id/feedback` telemetry payload needed strict `DossierFeedbackTelemetrySchema` safeParse validation before writing to Firestore.
- **Root Cause**: Mock signature drift in newly added lifecycle tests and loose type handling on feedback endpoint.
- **Fix Applied**: Updated `phemeLifecycle.test.ts` to strictly conform to `executeResearchMission`, `acquireLeaseLock`, and `GroundingSearchResult` types; enforced Zod safeParse in feedback endpoint in `routes.ts`; implemented `calculateCurationTelemetry` in `PhemeService`; mounted `DossierDrawer` in `JobsView.tsx` with dedicated test coverage; all 9 market-pulse suites (82 tests) and all backend suites passed with zero PII leaks and clean lint.
- **Process Improvement**: Ground all integration test mocks directly in underlying interface contracts; enforce Zod schemas at API ingest boundaries.

### Pre-PR QA Gate Re-Certification Outcome
- **Verdicts**: **CERTIFIED** (Reality Checker) / **SUFFICIENT** (Evidence Collector)
- **Resolved Blockers**:
  1. *Multi-turn LangGraph State*: Implemented 4 multi-turn integration cases in `AccountPartner.test.ts` (dossier in later turn, non-stale playbook without stale warning, no dossier omitting tags, reducer `market_context` persistence across turns). Suite verified at 12/12 passing.
  2. *Route 401 Coverage*: Added 401 tests for signal dismissal, save-to-prep, and intelligence dossiers endpoint in `routes.market-intel.test.ts` and `routes.missions.test.ts`.
  3. *Pheme E2E Journeys*: Added 4 end-to-end Playwright journeys in `e2e/marketIntel.spec.ts` hitting real Express routes (202 ack <2s SLA, mission polling, SC-006 feedback persistence, briefing payload assertion, and JobsView drawer trigger); 4/4 passed.
  4. *Mock Infrastructure Hardening*: Added `update()` and field-level `.where()` filtering to `firestore-mock.ts`; relaxed bearer identity in `auth.ts` under `isMockEnv()` for consistent session identity; added `E2E_SKIP_ONBOARDING` bypass to `useOnboarding.ts`.
- **Verified Quality Metrics**:
  - `npm run lint` (`tsc --noEmit`): 0 errors
  - `npm test`: 99 test files passed, 864 passed, 1 skipped
  - `npx playwright test e2e/marketIntel.spec.ts`: 4 passed
  - `npx playwright test e2e/onboarding.spec.ts e2e/meetAndGreet.spec.ts`: 3 passed (0 regressions)
- **Tracked Residual Items (Non-Blocking)**:
  1. *Distillation E2E Assertion* (`AGY-224`): `marketIntel.spec.ts:59` accepts 500 when Gemini API key is unset in local E2E environment. In-chat distillation contract is fully verified in `routes.distill.test.ts` (6 tests), but local E2E journey should be updated with an offline LLM mock to assert 200 + parsed schema.
  2. *Decouple In-Chat Distillation* (`AGY-225` / `MEDIUM-4`): Decouple synchronous distillation in `onboarding.ts` and `routes.ts` into an asynchronous background worker task to eliminate conversational turn latency on large whitepapers.
  3. *Deferred Pheme Test Edge Cases* (`AGY-226` / `TRA Minor Test Gaps`): Mixed pass/fail relevance gate, fallback-heuristic clamping, mission ownership path isolation, and UI hook error/rollback transitions.
  4. *Commit Attribution*: `calculateCurationTelemetry` (`phemeService.ts:331`) entered repository history in `72a8d8b`.
  5. *Line Citation Anchors*: Stale queued mission TTL recovery line references in `missionWorker.ts` and `routes.ts`.

---

## Phase 7: UAT Remediation (Option 1: Dedicated Market Intel View) — `AGY-215`

**Purpose**: Decouple `MarketBriefingCard` from `JobsView.tsx` to eliminate extraneous cognitive load, restore 100% vertical viewport height to the Job Pipeline, establish `MarketIntelView.tsx` as a first-class navigation view in `AppShell.tsx`, and ensure zero regressions across unit and Playwright test suites.

- [X] T047 [AGY-215] Record ADR-07 in `specs/AGY-204-pheme-market-intel/research.md` and update component architecture in `specs/AGY-204-pheme-market-intel/plan.md`
- [X] T048 [AGY-215] Add `layout?: 'list' | 'grid'` prop to `MarketBriefingCard.tsx` supporting 3-column responsive card grid in `src/client/components/market-intel/MarketBriefingCard.tsx`
- [X] T049 [AGY-215] Implement `MarketIntelView.tsx` with header, grid-layout briefing card, and commissioned dossiers shelf in `src/client/components/views/MarketIntelView.tsx`, with unit tests in `src/client/components/views/MarketIntelView.test.tsx`
- [X] T050 [AGY-215] Register `intel` in `AppShell.tsx` navigation sidebar, decouple `MarketBriefingCard` from `JobsView.tsx`, update `JobsView.test.tsx`, and add navigation test in `AppShell.test.tsx`
- [X] T051 [AGY-215] Run full test verification (`npm test`, `npm run lint`, and `npx playwright test e2e/marketIntel.spec.ts`)

### Phase 7 Retrospective
- **Gaps / Discoveries**: Decoupling `MarketBriefingCard` from `JobsView.tsx` completely restored vertical viewport real estate to the Kanban board. While `Research Playbooks` initially remained anchored in the `JobsView` header during Phase 7, it was subsequently excised in Phase 9 (T058) in favor of the unified on-canvas delivery in `MarketIntelView.tsx`. In `AppShell.tsx`, adding the `intel` NavItem required importing `Sparkles` icon from `lucide-react`.
- **Root Cause**: Extraneous cognitive load during initial UAT caused by mounting macro market signals directly above the operational job application triage pipeline.
- **Fix Applied**: Established `MarketIntelView.tsx` as a dedicated top-level view (`Option 1` / `ADR-07`) in `AppShell.tsx`, added `layout="grid"` to `MarketBriefingCard.tsx` for responsive 3-column scanning (SC-001), decoupled the briefing card from `JobsView.tsx`, updated `JobsView.test.tsx` and `AppShell.test.tsx`, added dedicated Playwright E2E navigation journey, and passed 100% of the project's 100 test files (879 passed).
---

## Phase 8: Pheme FTUE Inline Hero Banner — `AGY-227`

**Purpose**: Implement an ambient, dismissible First-Time User Experience (FTUE) hero banner in `MarketIntelView.tsx` introducing Pheme's 3 pillars (Ambient Signals, On-Demand Missions, 4-Part Positioning Playbook), providing clickable sample inquiries that populate the command input, and supporting client-side dismissal persistence via `localStorage` with an unobtrusive restore mechanism (FR-016 / User Story 4).

- [X] T052 [AGY-227] Document FTUE requirements in `specs/AGY-204-pheme-market-intel/spec.md` (FR-016 & User Story 4) and update component architecture in `specs/AGY-204-pheme-market-intel/plan.md`
- [X] T053 [AGY-227] Implement `PhemeFtueBanner.tsx` component in `src/client/components/market-intel/PhemeFtueBanner.tsx` with 3 interactive pillars, sample prompts, dismissal state with `localStorage` persistence, and restore toggle
- [X] T054 [AGY-227] Mount `PhemeFtueBanner` in `src/client/components/views/MarketIntelView.tsx` with `onSelectSampleTopic` wiring to `quickTopic` input
- [X] T055 [AGY-227] Implement unit tests in `src/client/components/market-intel/PhemeFtueBanner.test.tsx` and update `MarketIntelView.test.tsx`
- [X] T056 [AGY-227] Execute lint and test verification (`npm test`, `npm run lint`)

### Phase 8 Retrospective
- **Gaps / Discoveries**: Creating an interactive onboarding guide as an inline banner rather than a blocking modal eliminated UX overlay fatigue and aligned with AI-AG's split-screen topology. The accessible name on the dismiss button needed to match `Got it, hide this` for testing-library accessibility compliance.
- **Root Cause**: Candidates arriving at the newly created Market Intelligence view lacked orientation on what Pheme does vs. Artemis and how to leverage the 4-part interview positioning playbooks.
- **Fix Applied**: Implemented `PhemeFtueBanner.tsx` with 3 interactive pillars (Target Market Signals, Commission Missions, Candidate Positioning Playbook), sample prompt chips that populate the command input, `localStorage` dismissal persistence, and an unobtrusive restore bar (`Re-open Guide`). Added 5 unit tests in `PhemeFtueBanner.test.tsx` and updated `MarketIntelView.test.tsx` (13/13 tests passed, clean lint).
- **Process Improvement**: Creating an interactive HTML prototype widget (`generative_ui`) allowed rapid UX/UI alignment before production implementation.

---

## Phase 9: Pheme Panel Unified Architecture & Focus Mode — `AGY-228` (User Story 5)

**Purpose**: Unify the visual hierarchy of `MarketIntelView.tsx` into a parallel 2-tier card architecture (Ambient Signals + Commissioned Playbooks), eliminate nested card-in-a-card framing, harmonize empty states, eliminate redundant header actions, and install full-width Focus Mode (`Maximize2` / `Minimize2`) matching the Jobs view interaction pattern (FR-017, FR-018 / User Story 5).

- [X] T057 [AGY-228] [US5] Update `AppShell.tsx` to support right-panel focus mode for `MarketIntelView` (`activeView === 'intel' && isIntelMaximized` or generalized `isRightPanelMaximized`), passing `isMaximized` and `onToggleMaximize` down to `MarketIntelView` in `src/client/components/AppShell.tsx`
- [X] T058 [AGY-228] [US5] Implement Focus Mode toggle button in `MarketIntelView.tsx` executive header (`Maximize2` / `Minimize2`) and remove the redundant orphan "Research Playbooks" drawer button in `src/client/components/views/MarketIntelView.tsx`
- [X] T059 [AGY-228] [US5] Add `variant?: 'card' | 'flat'` to `MarketBriefingCard.tsx` (or unpack canvas presentation) so Ambient Signals render directly on the canvas without nested card-in-a-card framing, with co-located sweep controls in the section header in `src/client/components/market-intel/MarketBriefingCard.tsx`
- [X] T060 [AGY-228] [US5] Harmonize empty states across Ambient Signals and Commissioned Playbooks using unified Azure Minimalist tokens (soft icon badge, 2-line explanation, direct action CTA) in `src/client/components/market-intel/MarketBriefingCard.tsx` and `src/client/components/views/MarketIntelView.tsx`
- [X] T061 [AGY-228] [US5] Harmonize card primitives between Signal Cards and Dossier Cards (identical corner radius `rounded-xl`, border tokens, surface background, typography, and hover lift) in `src/client/components/market-intel/MarketBriefingCard.tsx` and `src/client/components/views/MarketIntelView.tsx`
- [X] T062 [AGY-228] [US5] Update unit tests in `src/client/components/views/MarketIntelView.test.tsx`, `src/client/components/AppShell.test.tsx`, and `src/client/components/market-intel/MarketBriefingCard.test.tsx`
- [X] T063 [AGY-228] [US5] Execute lint and test verification (`npm test`, `npm run lint`) to guarantee zero regressions

### Phase 9 Retrospective
- **Gaps / Discoveries**: Decoupling dossiers from the slide-out `DossierDrawer` and presenting them as top-level `PreInterviewDossierCard` components with inline expandable sections on the canvas established a unified, scannable delivery model across all three tiers (Ambient Signals, Custom Investigation, Pre-Interview Cheat Sheets). Reusing the exact Focus Mode button styling (`Maximize2` / `Minimize2`, `text-[13px]`, `bg-brand-surface-container`) from `JobsView.tsx` into `MarketIntelView.tsx` created complete visual consistency across full-bleed panels.
- **Root Cause**: The original implementation had fractured UX: signals were on the canvas in an enclosed card while research playbooks were hidden inside a slide-out drawer triggered by header buttons in both `JobsView` and `MarketIntelView`, creating visual discrepancy and confusion over what the feature delivered.
- **Fix Applied**:
  1. Excised the "Research Playbooks" button and `DossierDrawer` from `JobsView.tsx` and `MarketIntelView.tsx`.
  2. Clarified the copy in `PhemeFtueBanner.tsx` to "Pre-Interview Cheat Sheets".
  3. Added `variant="flat"` to `MarketBriefingCard.tsx` with co-located sweep controls.
  4. Implemented `PreInterviewDossierCard.tsx` with inline expandable 2x2 playbook sections, citations, and SC-006 feedback form.
  5. Implemented Focus Mode in `AppShell.tsx` and `MarketIntelView.tsx` matching `JobsView.tsx`.
  6. Verified across 40 client test files (283 passed), zero TypeScript/lint errors (`tsc --noEmit`), and updated SpecKit artifacts.
  7. Rolled out Option A layout refinements: excised redundant `[Run Immediate Sweep]` button from Section 1 empty state (leaving single persistent header action), moved Section 2 header (`Target` icon, title, subtitle) outside the container to match Sections 1 & 3, and added actionable one-click starter pills into Section 3 empty state.

---

## Phase 10: In-Place Sectional Locality & Unified Progress Parity — `AGY-230`

**Purpose**: Guarantee that each of the three Market Intelligence sections acts as an autonomous, self-contained unit where progress states and resulting work products render strictly in-place inside that section's element, while standardizing all primary CTA micro-interactions and in-canvas progress containers to the Azure Minimalist design system.

- [X] T064 [AGY-230] Unify CTA button loading micro-interactions in `MarketBriefingCard.tsx` (`Run Sweep`) and `MarketIntelView.tsx` (`Launch Investigation` & `Commission a Cheat Sheet for My Next Call`) with synchronized spinning `RefreshCw` icons (`w-3.5 h-3.5 animate-spin text-white`), present-participle labels, and disabled states.
- [X] T065 [AGY-230] Add an in-canvas progress container to Section 1 (`MarketBriefingCard.tsx`) during active ambient sweeps (`isSweeping`), featuring the pulsing Azure Minimalist container with `<30s SLA delivery badge.
- [X] T066 [AGY-230] Implement in-place investigation result rendering within Section 2 (`MarketIntelView.tsx`), displaying the completed `PreInterviewDossierCard` directly inside Section 2 below the search bar and archetype pills, complete with dismiss/clear and collapse controls.
- [X] T067 [AGY-230] Implement Option B inline prompt station for Section 3 in `MarketIntelView.tsx`, expanding smoothly upon clicking "Commission a Cheat Sheet for My Next Call" to ask "Who is your next call with?" with target company quick-select chips before triggering synthesis.
- [X] T068 [AGY-230] Harmonize Section 2 and Section 3 in-canvas progress skeletons into the unified Azure Progress Card format (`dossier-synthesizing-card`) with live `progressState` and <60s SLA.
- [X] T069 [AGY-230] Update and add unit tests in `src/client/components/views/MarketIntelView.test.tsx` and `src/client/components/market-intel/MarketBriefingCard.test.tsx` verifying in-place sectional locality, button state parity, and Section 3 inline prompt interaction.
- [X] T070 [AGY-230] Run test suite (`npm test`) and lint check (`npm run lint`) to ensure zero regressions across all 40 client test files.

### Phase 10 Retrospective
- **Gaps / Discoveries**: Preserving the user's explicit preference for 3 distinct, self-contained sections required strict origin segregation (`activeMissionOrigin`: `'section2'` vs `'section3'`). When Section 2 commissions an investigation, its results must render strictly within Section 2's element container and must not leak into Section 3's pre-interview tactical cheat sheets shelf. For Section 3, introducing Option B (an inline prompt station asking *"Who is your next call with?"*) cleanly replaced blocking modal dialogs while keeping the interaction completely on-canvas.
- **Root Cause**: Previously, Section 2 investigations routed results into the shared dossier shelf in Section 3 without in-place feedback in Section 2, and loading indicators across the three sections varied in button label format and icon animation.
- **Fix Applied**:
  1. Synchronized all CTA micro-interactions across Sections 1, 2, and 3 (`RefreshCw` spin, present-participle labels `Sweeping Market...`, `Synthesizing Intel...`, `Synthesizing Cheat Sheet...`).
  2. Mounted an in-canvas pulsing progress banner with SLA badge in Section 1 (`briefing-sweeping-banner`).
  3. Implemented in-place result rendering in Section 2 (`section2-investigation-result`) with `Clear Result` action.
  4. Implemented Option B inline prompt station in Section 3 (`section3-inline-prompt-station`) with pipeline company chips.
  5. Harmonized in-canvas synthesis progress cards with live `progressState` and <60s SLA.
  6. Added comprehensive unit tests in `MarketIntelView.test.tsx` and `MarketBriefingCard.test.tsx` (26/26 passed, 40 client test files passed, 0 lint errors).
- **Process Improvement**: Grounding UX decisions in interactive prototypes and user verification ensured that the sectional locality constraint was honored without architectural compromises.

### Post-PR Review Bug Fix Retrospective (PR #161 / AGY-215 / AGY-230)
- **Gaps / Discoveries (Bugs Identified in PR #161 Review & UAT)**:
  1. **Bug 1: Locality Cross-Section Routing Leak**: Commissioning in Section 2 then triggering Section 3 caused subsequent Section 2 refreshes to misroute resulting dossiers into Section 3's shelf.
  2. **Bug 2: Dead "Discuss with Atlas" Prop in `MarketBriefingCard`**: Prop was destructured as `_onDiscussWithAtlas` and never wired to an accessible button on signal cards.
  3. **Bug 3: Fabricated `jobContext` LLM Prompt Pollution**: Passing a dummy `jobContext: { title: 'Market Intelligence Signal', company: 'Market Research' }` caused Atlas to hallucinate a live job interview for a company called "Market Research".
  4. **Bug 4: Polling Race Condition on Rapid Commission**: Launching a new mission while a prior mission's polling request was in flight could clobber state when the slow response finally resolved.
  5. **Bug 5: Cross-Section Launching Race & Mutual Locking Gap**: Starting a mission in Section 2 then clicking Section 3 buttons or chips cleared the first mission's client polling interval, silently abandoning it.
  6. **Bug 6: Dynamic Retry Origin Failure**: Clicking "Retry" in the mission error banner always re-commissioned into Section 3 because `'section3'` was hardcoded in `handleCommissionQuickTopic(retryTopic, 'section3')`.
  7. **Bug 7: Security - Dev Mock Token Bypass Vulnerability**: Server auth allowed mock token bypass when `NODE_ENV` was undefined in non-production, and client bundled mock token injection code into production builds.
  8. **Bug 8: CI Presubmit Workflow Failed to Fire on PR Creation**: GitHub Actions did not execute when PR #161 was opened due to a merge conflict with nightly commits on `origin/main` preventing GitHub from constructing `refs/pull/161/merge`.
- **Root Causes**:
  - *Bugs 1, 5, 6*: Over-reliance on a single scalar `activeMissionOrigin` instead of tracking origins per-mission, combined with origin-scoped disable conditions that left opposite-section launch triggers clickable while an operation was in flight.
  - *Bug 2*: Implementation oversight during component styling refactor left prop orphaned with underscore prefix.
  - *Bug 3*: TypeScript typing requirement in `ChatStore.ts` forced callers to pass `jobContext`, which `AccountPartner.ts` parsed as an `<ACTIVE_JOB_CONTEXT>` prompt block.
  - *Bug 4*: Lack of mission ID comparison (`activeMissionIdRef`) inside the polling resolution callback.
  - *Bug 7*: Permissive `NODE_ENV !== 'production'` check combined with missing build-time environment gating (`import.meta.env.DEV`).
  - *Bug 8*: Upstream commits in `main` touched `JobsView.tsx` after the feature branch was cut, creating a merge conflict.
- **Fixes Applied**:
  - *Bugs 1 & 6*: Replaced scalar `activeMissionOrigin` with `missionOriginsRef` Map tracking origin per `missionId` (commits `fb5d0fe`, `b41ddb1`). Dynamically resolve failed mission origin on retry.
  - *Bug 2*: Added dedicated flat-footer action button with `MessageSquare` icon in `MarketBriefingCard.tsx` (commit `fb5d0fe`).
  - *Bug 3*: Made `jobContext?: JobContextPayload` optional in `ChatStore.ts`, omitted `jobContext` in `AppShell.tsx` handoff, passing pure strategic query text so Atlas answers without hallucinating a job (commit `b41ddb1`). Added regression test in `AppShell.test.tsx`.
  - *Bug 4*: Guarded polling resolution with `if (activeMissionIdRef.current !== missionId) return;` in `useResearchMission.ts` (commit `fb5d0fe`).
  - *Bug 5*: Added mutual cross-section in-flight locks across both Section 2/3 CTAs, pipeline prep chips, and suggested topic chips (commits `b41ddb1`, `6ce798a`).
  - *Bug 7*: Tightened server check to strict `process.env.NODE_ENV === 'development'` and gated client injection with `import.meta.env.DEV` in `apiClient.ts` (commit `fb5d0fe`).
  - *Bug 8*: Merged `origin/main` into feature branch with priority on ADR-07 pure Kanban architecture (commits `c9ddab3`, `7a4e64a`), triggering green CI run 34054623600.
- **Process Improvements**:
  1. Always track asynchronous task origins with token/ID mapping rather than mutable component-level scalar state.
  2. Treat LLM prompt injection contracts as safety boundaries: never synthesize mock entity payloads just to satisfy UI type signatures.
  3. Enforce mutual disabling across all asynchronous triggers sharing an underlying singleton polling loop.
  4. Ensure feature branches rebase or merge with `main` before opening PRs to guarantee CI presubmit triggers fire automatically.

---

## Dependencies & Execution Order

### Phase Dependencies

```
[Phase 1: Setup]
       │
       ▼
[Phase 2: Foundational] ◄─── (BLOCKS all user stories)
       │
       ▼
[Phase 3: US1 - Ambient (MVP)]
       │
       ▼
[Phase 3.5: US1 Review Remediation Gate] ◄─── (BLOCKS Phase 4 & Phase 5)
       │
       ├───────────────────────────────┬───────────────────────────────┐
       ▼                               ▼                               ▼
[Phase 4: US2 - Missions]       [Phase 5: US3 - Distillation]
  (Priority: P2)                  (Priority: P3)
       │                               │
       └───────────────────────────────┼───────────────────────────────┘
                                       │
                                       ▼
                         [Phase 6: Polish & Cross-Cutting]
                                       │
                                       ▼
                         [Phase 7: UAT Remediation (AGY-215)]
```

### User Story Dependencies

- **User Story 1 (P1)**: Depends on Phase 1 & Phase 2. Delivers MVP: ambient sweeps, briefing card, curation, pre-turn `market_context` state hydration in `POST /api/chat`, and Atlas `<ACTIVE_MARKET_PULSE>` injection.
- **Phase 3.5 Remediation Gate**: Resolves 6 review findings (dual-channel auth, telemetry provenance, SPA onboarding chat hydration, runner quality hardening, circuit breaker failover, test coverage) and locks in passive container boot behavior ($0 boot spend).
- **User Story 2 (P2)**: Depends on Phase 1, Phase 2, and Phase 3.5. Plugs concrete `missionWorker` into `PhemeService.commissionMission`, wires chat intent dispatcher into `POST /api/chat`, and renders `DossierDrawer.tsx`.
- **User Story 3 (P3)**: Depends on Phase 1, Phase 2, and Phase 3.5. Plugs `distillationService` into `PhemeService.distillInChatContent` and extends the `POST /api/chat` pre-flight dispatcher from US2.

### Parallel Opportunities

- **Phase 1 (Setup)**: T001, T002, T003, T004, T005 can all execute in parallel.
- **Phase 2 (Foundational)**: T007, T009, T012 can run in parallel while T006, T008, T010, T011 are built.
- **Phase 3 (US1)**: T013, T014 test tasks run in parallel; T021 (hook) and T022 (menu component) can run in parallel with runner implementation.
- **Phase 3.5 (Remediation)**: T024F test task can run in parallel with runner and route implementation updates.
- **Phase 4 (US2)**: T025, T026 test tasks run in parallel; T034 (hook) can run in parallel with backend worker tasks.
- **Phase 5 (US3)**: T036, T037 test tasks run in parallel.
- **Phase 6 (Polish)**: T043, T044, T046 can execute in parallel.
