# Tasks: AGY-132 — Atlas Background Job Finder Agent

**Jira Epic**: [`AGY-132`](https://nicholas-ng.atlassian.net/browse/AGY-132)  
**Input**: Design documents from [`specs/AGY-132-job-search-agent/`](file:///Users/nicholasng/.gemini/antigravity/worktrees/AG-beta/atlas_background_job_finder/specs/AGY-132-job-search-agent/)  
**Prerequisites**: [plan.md](./plan.md), [spec.md](./spec.md), [research.md](./research.md), [data-model.md](./data-model.md), [contracts/api.md](./contracts/api.md), [quickstart.md](./quickstart.md)  
**Tests**: Automated Vitest suites (unit, MSW golden fixtures, and 7 architectural drift pins) are included per Constitution V and plan.md.  
**Organization**: Tasks are grouped by user story to enable independent implementation and testing of each story.

---

## Phase 1: Setup (Shared Infrastructure) — `AGY-133` / `AGY-140`

**Purpose**: Project types, environment configuration, and test fixtures initialization.

- [X] T001 [AGY-140] [P] Define `DiscoveredJobListing`, `DimensionScore`, `RenormalizationEntry`, and `DiscoveredJobListingSchema` Zod contract in `src/shared/types.ts`
- [X] T002 [AGY-140] [P] Add job discovery, ATS, and `SCHEDULER_SECRET` / `ADMIN_UID` configuration knobs in `src/server/config/env.ts`
- [X] T003 [AGY-140] [P] Create MSW golden fixture for Greenhouse ATS JSON API in `src/server/agents/job-finder/fixtures/greenhouse.json`
- [X] T004 [AGY-140] [P] Create MSW golden fixture for Lever ATS JSON API in `src/server/agents/job-finder/fixtures/lever.json`
- [X] T005 [AGY-140] [P] Create MSW golden fixture for Ashby ATS JSON API in `src/server/agents/job-finder/fixtures/ashby.json`
- [X] T006 [AGY-140] [P] Create MSW golden fixture for Google Search Grounding in `src/server/agents/job-finder/fixtures/search-grounding.json`

---

## Phase 2: Foundational (Agent Kit & Core Infrastructure) — `AGY-133` / `AGY-141`, `AGY-142`

**Purpose**: Core infrastructure that MUST be complete before ANY user story can be implemented.

**⚠️ CRITICAL**: No user story work can begin until this phase is complete.

- [X] T007 [AGY-141] [P] Create reusable agent framework interfaces (`ContextSource`, `AgentRunner`, `KnowledgeReturn`, `BaseAgentConfig`) in `src/server/agents/_agent-kit/types.ts`
- [X] T008 [AGY-141] [P] Implement base agent factory in `src/server/agents/_agent-kit/agentFactory.ts`
- [X] T009 [AGY-141] [P] Create server-only domain types (`ListingCandidate`, `CandidateContextSnapshot`, `ExecutionRecord`, `ExecutionAttempt`, `LeaseLock`) in `src/server/agents/job-finder/types.ts`
- [X] T010 [AGY-141] Implement 30-minute auto-expiring distributed lease lock manager in `src/server/agents/_agent-kit/leaseLock.ts`
- [X] T011 [AGY-141] Create unit and TTL self-healing recovery tests for lease lock in `src/server/agents/_agent-kit/leaseLock.test.ts`
- [X] T012 [AGY-141] Implement additive execution record logger with multi-attempt audit retention in `src/server/agents/_agent-kit/executionRecordWriter.ts`
- [X] T013 [AGY-141] Create unit and same-day retry audit tests for execution record writer in `src/server/agents/_agent-kit/executionRecordWriter.test.ts`
- [X] T014 [AGY-142] Extend `src/server/lib/link_checker.ts` with closed taxonomy (`DEAD_ENDPOINT`, `CHALLENGE_PAGE`, `RATE_LIMITED`, `TRANSIENT`, `REDIRECTED_OR_STALE`)
- [X] T015 [AGY-142] Add unit tests for extended link checker taxonomy and Cloudflare challenge detection in `src/server/lib/link_checker.test.ts`

**Checkpoint**: Foundation ready — user story implementation can now begin.

---

## Phase 3: User Story 1 - Autonomous Scheduled Discovery & Core Runner (Priority: P1) 🎯 MVP — `AGY-134` / `AGY-143`, `AGY-144`, `AGY-145`

**Goal**: Execute background job discovery autonomously on a schedule or via HTTP trigger, persist up to 5 qualifying listings with `presentationStatus: 'PENDING_PRESENTATION'`, and record run telemetry silently without user interruptions.

**Independent Test**: Trigger discovery runner with candidate context snapshot and stub ingestion; verify discovery lifecycle completes, hydrated snapshot matches candidate profile, mock candidate listings persist in Firestore under `user_profiles/{uid}/job_listings/` with status `PENDING_PRESENTATION`, `ExecutionRecord` is written with `status: 'SUCCESS'`, and zero user-facing chat messages are emitted (`jobFinderRunner.test.ts`).

### Tests for User Story 1 ⚠️

- [X] T016 [AGY-143] [P] [US1] Create integration test suite for full discovery cycle and candidate context snapshot ingestion in `src/server/agents/job-finder/jobFinderRunner.test.ts`
- [X] T017 [AGY-145] [P] [US1] Create route contract tests for `POST /api/jobs/discover` with dual auth (`Bearer <ID_TOKEN>` and `X-Scheduler-Secret`) and `forceRun` 24h-guard bypass in `src/server/api/routes.test.ts`

### Implementation for User Story 1

- [X] T018 [AGY-143] [P] [US1] Implement candidate context snapshot hydration (SearchBrief, Mem0 memories, stored resume) in `src/server/agents/job-finder/contextSource.ts`
- [X] T019 [AGY-144] [US1] Implement core discovery agentic loop runner (`generate query → fetch → evaluate → refine → yield top 5`) in `src/server/agents/job-finder/jobFinderRunner.ts`
- [X] T020 [AGY-145] [US1] Register `POST /api/jobs/discover` route with dual auth (`requireAuth` or `X-Scheduler-Secret`) and `forceRun` parameter handling in `src/server/api/routes.ts`
- [X] T021 [AGY-145] [US1] Register in-process daily interval and on-boot catch-up timer in `server.ts` under test/vitest environment guards

**Checkpoint**: User Story 1 (MVP) fully functional and testable independently (full end-to-end multi-stage pipeline validated incrementally in Phases 4–7).

---

## Phase 4: User Story 2 - Deterministic Canonical Identity & Deduplication (Priority: P1) — `AGY-135` / `AGY-146`, `AGY-147`

**Goal**: Derive deterministic SHA-256 canonical identity combining normalized company, title abbreviation expansion, seniority level (`level`), location, and requisition ID/URL to ensure 0% duplicate listings across all historical lifecycle states (`PENDING_PRESENTATION`, `PRESENTED`, `DISMISSED`, `APPLIED`).

**Independent Test**: Run discovery with duplicate candidate listings across different lifecycle states and varying title abbreviations (e.g. `Sr. SWE` vs `Senior Software Engineer`); verify 100% of persisted listings represent unreturned canonical identities with zero false-positive discards of distinct requisitions.

### Tests for User Story 2 ⚠️

- [X] T022 [AGY-146] [P] [US2] Create unit test suite for lexical normalization, abbreviation expansion, and seniority level enum mapping in `src/server/agents/job-finder/canonicalIdentity.test.ts`
- [X] T023 [AGY-147] [P] [US2] Create integration test asserting cross-state deduplication against historical job records in `src/server/agents/job-finder/deduplication.test.ts`

### Implementation for User Story 2

- [X] T024 [AGY-146] [P] [US2] Implement deterministic canonical identity hashing (`identityHash = sha256(...)`) with abbreviation expansion and seniority `level` mapping (dropping `candidateId` from the hash tuple per A6/FR-015) in `src/server/agents/job-finder/canonicalIdentity.ts`
- [X] T025 [AGY-147] [US2] Implement Firestore cross-lifecycle existence check and batch deduplication filter in `src/server/agents/job-finder/deduplication.ts`
- [X] T026 [AGY-147] [US2] Integrate canonical identity hashing and historical deduplication stage into `src/server/agents/job-finder/jobFinderRunner.ts` *(Note: Replaces Phase 3 `generateStubIdentityHash` with `computeCanonicalIdentityHash` and updates `jobFinderRunner.test.ts` to assert on canonical hashes without `candidateId`)*

**Checkpoint**: User Stories 1 AND 2 work together with strict 0% duplicate guarantee.

---

## Phase 5: User Story 3 - Evidentiary Match Rationale & Metadata Capture (Priority: P1) — `AGY-136` / `AGY-148`, `AGY-149`

**Goal**: Evaluate surviving candidate listings in a single batched structured-output call (`temperature: 0`) across 5 equal-weight dimensions (Role, Technical, Location, Compensation, Culture), generating grounded rationales referencing snapshot evidence fields.

**Independent Test**: Inspect persisted `DiscoveredJobListing` records post-run; verify all 5 scoring dimensions are populated with scores (0–20), weights, and rationales citing valid `evidenceFieldRefs`.

### Tests for User Story 3 ⚠️

- [X] T027 [AGY-148] [P] [US3] Create test suite for batched scoring prompt and structured JSON validation in `src/server/agents/job-finder/scoringEngine.test.ts`

### Implementation for User Story 3

- [X] T028 [AGY-148] [P] [US3] Create batched scoring prompt templates and Zod schema for structured output in `src/server/agents/job-finder/prompts.ts`
- [X] T029 [AGY-149] [US3] Implement batched scoring engine executing model calls in sub-chunks of 5 at `temperature: 0` in `src/server/agents/job-finder/scoringEngine.ts`
- [X] T030 [AGY-149] [US3] Integrate structured match rationale capture and evidentiary reference mapping into `src/server/agents/job-finder/jobFinderRunner.ts` *(Note: Replaces Phase 3 `candidateToListing` stub scoring with `scoringEngine.ts`, mapping citations to canonical `SearchBrief` paths `targetJobs.exampleRoleTitles`, `skillsAndTools.wantsToWorkWith`, etc.)*

**Checkpoint**: User Stories 1, 2, and 3 provide end-to-end curated, deduplicated, and explainable job matching.

---

## Phase 6: User Story 4 - Dual-Channel Discovery, Politeness & Link Validation (Priority: P2) — `AGY-137` / `AGY-150`, `AGY-151`

**Goal**: Ingest listings via direct ATS JSON endpoints (Greenhouse, Lever, Ashby) and Google Search Grounding, enforce 30-day freshness and provenance timestamps (`publishedAt`, `sourceModifiedAt`), validate direct application URLs, and discard stale redirects (`REDIRECTED_OR_STALE`).

**Independent Test**: Simulate external ATS feeds, search-grounded results, dead URLs (404/410), and generic careers page redirects; verify unreachable links and stale redirects are filtered out, undated postings are verified fresh, and direct ATS feeds parse into clean `ListingCandidate` records.

### Tests for User Story 4 ⚠️

- [x] T031 [AGY-150] [P] [US4] Create MSW contract tests for Greenhouse adapter in `src/server/agents/job-finder/adapters/greenhouseAdapter.test.ts`
- [x] T032 [AGY-150] [P] [US4] Create MSW contract tests for Lever adapter in `src/server/agents/job-finder/adapters/leverAdapter.test.ts`
- [x] T033 [AGY-150] [P] [US4] Create MSW contract tests for Ashby adapter in `src/server/agents/job-finder/adapters/ashbyAdapter.test.ts`
- [x] T034 [AGY-150] [P] [US4] Create contract tests for Google Search Grounding provider in `src/server/agents/job-finder/adapters/googleSearchProvider.test.ts`
- [x] T035 [AGY-151] [P] [US4] Create unit test for 30-day freshness filter and provenance tracking in `src/server/agents/job-finder/freshnessFilter.test.ts`

### Implementation for User Story 4

- [x] T036 [AGY-150] [P] [US4] Implement Greenhouse JSON API adapter (`updated_at` $\rightarrow$ `sourceModifiedAt`, `publishedAt: null`) in `src/server/agents/job-finder/adapters/greenhouseAdapter.ts`
- [x] T037 [AGY-150] [P] [US4] Implement Lever JSON API adapter in `src/server/agents/job-finder/adapters/leverAdapter.ts`
- [x] T038 [AGY-150] [P] [US4] Implement Ashby JSON API adapter in `src/server/agents/job-finder/adapters/ashbyAdapter.ts`
- [x] T039 [AGY-150] [P] [US4] Implement `@google/genai` search grounding provider in `src/server/agents/job-finder/adapters/googleSearchProvider.ts`
- [x] T040 [AGY-151] [P] [US4] Implement 30-day freshness filter and provenance timestamp validator in `src/server/agents/job-finder/freshnessFilter.ts`
- [x] T041 [AGY-151] [US4] Integrate dual-channel adapters, freshness gate, and link pre-validation with circuit breakers into `src/server/agents/job-finder/jobFinderRunner.ts` *(Note: Ensure `verifiedAt` is stamped with the real timestamp from `checkLinkStatus` when direct application links are validated, replacing any initial scoring placeholder)*

**Checkpoint**: Discovery operates reliably across all external direct ATS feeds and live search grounding with link pre-validation.

---

## Phase 7: User Story 5 - Adaptive Profile Context Hydration, Proportional Scoring & PII Protection (Priority: P2) — `AGY-138` / `AGY-152`, `AGY-153`, `AGY-154`

**Goal**: Enforce deterministic zero-LLM dealbreaker filtering, protect candidate privacy by asserting zero PII in outbound search queries, and adapt scoring proportionally when candidate context or employer salary data is omitted.

**Independent Test**: Execute discovery for a candidate with no resume and missing memories evaluating listings without published salary; verify outbound search queries contain no PII, missing scoring dimensions are dropped and renormalized ($\ge 70/100$ threshold), and dealbreaker violations drop immediately with zero LLM invocations.

### Tests for User Story 5 ⚠️

- [x] T042 [AGY-152] [P] [US5] Create unit test suite for deterministic zero-LLM dealbreaker filter in `src/server/agents/job-finder/dealbreakerFilter.test.ts`
- [x] T043 [AGY-154] [P] [US5] Create unit test for proportional score renormalization with missing context in `src/server/agents/job-finder/scoringEngine.test.ts`
- [x] T044 [AGY-153] [P] [US5] Create unit test suite for outbound search query PII pre-flight assertion in `src/server/agents/job-finder/piiAssertion.test.ts`

### Implementation for User Story 5

- [x] T045 [AGY-152] [P] [US5] Implement deterministic zero-LLM dealbreaker pre-filter in `src/server/agents/job-finder/dealbreakerFilter.ts`
- [x] T046 [AGY-153] [P] [US5] Implement outbound search query PII pre-flight assertion in `src/server/agents/job-finder/piiAssertion.ts`
- [x] T047 [AGY-154] [US5] Implement proportional renormalization algorithm in `src/server/agents/job-finder/scoringEngine.ts`
- [x] T048 [AGY-154] [US5] Integrate dealbreaker gate, PII assertion filter, and proportional scoring engine into `src/server/agents/job-finder/jobFinderRunner.ts` *(Note: Replaces Phase 3 hardcoded `piiAssertionPassed: true` with real validator result from `assertNoPII(query)`, and replaces scaffolding `dealbreakerVectorApplied: []` with the actual dealbreaker vector evaluated by `dealbreakerFilter.ts`)*

**Checkpoint**: Full candidate privacy protection, dealbreaker enforcement, and graceful scoring degradation under partial data.

---

## Phase 8: Polish, Verification & Drift Pins — `AGY-139` / `AGY-155`, `AGY-156`, `AGY-157`

**Purpose**: Automated drift pinning, end-to-end smoke testing, type checks, and Constitution IX synchronization.

- [x] T049 [AGY-155] [P] Create standalone developer smoke verification script in `scripts/smoke-job-finder.ts`
- [x] T050 [AGY-156] [P] Implement Dealbreaker Zero-LLM Pin (Drift Pin 1) extending `src/server/agents/job-finder/dealbreakerFilter.test.ts`
- [x] T051 [AGY-156] [P] Implement Single Batched Eval Pin (Drift Pin 2) extending `src/server/agents/job-finder/scoringEngine.test.ts`
- [x] T052 [AGY-156] [P] Implement Rationale Evidence Reference Pin (Drift Pin 3) extending `src/server/agents/job-finder/scoringEngine.test.ts`
- [x] T053 [AGY-156] [P] Implement Renormalization Persistence Pin (Drift Pin 4) extending `src/server/agents/job-finder/scoringEngine.test.ts`
- [x] T054 [AGY-156] [P] Implement Lock Crash Self-Healing & Additive Audit Pin (Drift Pin 5) extending `src/server/agents/_agent-kit/leaseLock.test.ts`
- [x] T055 [AGY-156] [P] Implement Read-Path Deduplication Pin (Drift Pin 6) extending `src/server/agents/job-finder/jobFinderRunner.test.ts`
- [x] T056 [AGY-156] [P] Implement Stale Search-Grounded Link Pin (Drift Pin 7) extending `src/server/lib/link_checker.test.ts`
- [x] T057 [AGY-157] Execute full lint check (`npm run lint`) and complete test suite (`npm test`)
- [x] T058 [AGY-155] Execute manual smoke validation (`npx tsx scripts/smoke-job-finder.ts --mock`) per `quickstart.md`

---

## Phase Retrospective & Ticket Synchronization (Constitution IX)

<!--
As mandated by Constitution Rule IX, the phase engineer MUST complete this section and push these notes to the relevant Jira tickets via Atlassian integration upon phase completion.
-->

### Retrospective Notes
- **Key Accomplishments (Phases 1 & 2)**:
  - Defined full Zod and TypeScript contract schemas (`DiscoveredJobListing`, `DimensionScore`, `RenormalizationEntry`, `DiscoveredJobListingSchema`) in `src/shared/types.ts`.
  - Added discovery knobs (`JOB_DISCOVERY_*`, `SCHEDULER_SECRET`, `ADMIN_UID`) to `src/server/config/env.ts`.
  - Created 4 MSW golden fixtures (`greenhouse.json`, `lever.json`, `ashby.json`, `search-grounding.json`).
  - Built reusable `_agent-kit` interfaces and `createAgentRunner` factory in `src/server/agents/_agent-kit/`.
  - Implemented 30-min distributed `leaseLock.ts` with verified TTL recovery and self-healing.
  - Implemented additive `executionRecordWriter.ts` with multi-attempt audit retention.
  - Extended `link_checker.ts` with closed taxonomy and Cloudflare/bot challenge detection.
  - All 45 test files (330 tests) passing 100% green.
- **Key Accomplishments (Phase 3 — US1 MVP)**:
  - Implemented `JobFinderContextSource` (`contextSource.ts`) for hydrating `CandidateContextSnapshot` with `statusFlags` (`searchBrief`, `memories`, `resume`) and `isDegraded` tracking.
  - Implemented `runJobDiscovery` in `jobFinderRunner.ts` executing the end-to-end loop (24h guard, lease lock, candidate hydration, Firestore batch writes, attempt telemetry).
  - Implemented `POST /api/jobs/discover` route in `routes.ts` supporting dual auth (`requireAuth` or `X-Scheduler-Secret`), `forceRun` 24h bypass, and `409 Conflict` lock handling.
  - Implemented in-process daily interval and on-boot catch-up scheduler in `scheduler.ts` and initialized in `server.ts`.
  - Full test suite passing 100% (49 test files, 354 tests).
- **Key Accomplishments (Phase 4 — US2 Canonical Identity & Deduplication)**:
  - Implemented `canonicalIdentity.ts` (`normalizeCompany`, `normalizeTitle`, `normalizeLocation`, `normalizeReqOrUrl`, `computeCanonicalIdentityHash`) ensuring universal candidate-independent SHA-256 identity hashing per A6 / FR-015.
  - Implemented `deduplication.ts` (`filterUnreturnedCandidates`, `isJobAlreadyReturned`) enforcing intra-batch deduplication and cross-lifecycle Firestore existence filtering across all 4 states (`PENDING_PRESENTATION`, `PRESENTED`, `DISMISSED`, `APPLIED`).
  - Integrated canonical identity hashing and deduplication filter into `jobFinderRunner.ts`, replacing Phase 3 stub hashing and updating integration test assertions.
- **Key Accomplishments (Phase 5 — US3 Evidentiary Match Rationale & Metadata Capture)**:
  - Implemented `prompts.ts` (`T028`) defining `buildBatchedScoringPrompt`, `ScoredDimensionZodSchema`, `ListingEvaluationZodSchema`, and `BatchedEvaluationResponseZodSchema`.
  - Implemented `scoringEngine.ts` (`T029`) executing batched structured-output LLM calls in sub-chunks of 5 at `temperature: 0` evaluating surviving listings across 5 equal-weight dimensions (`roleAlignment`, `technicalCompetencies`, `locationArrangement`, `compensationFit`, `culturalFit`).
  - Implemented proportional renormalization (FR-012 / A8) logging `RenormalizationEntry` for omitted salaries (`MISSING_SALARY`) and missing memories (`MISSING_MEMORIES`), preventing unfair scoring penalties.
  - Integrated `evaluateListingCandidatesBatched` into `jobFinderRunner.ts` (`T030`), replacing stub scoring and preserving single-pass identity hashes.
  - Implemented comprehensive unit & contract tests in `scoringEngine.test.ts` (`T027`). Full test suite passing 100% (52 test files, 371 tests).
- **Key Accomplishments (Phase 6 — US4 Dual-Channel Discovery, Link Validation & Freshness)**:
  - Implemented ATS adapters (`greenhouseAdapter.ts`, `leverAdapter.ts`, `ashbyAdapter.ts`) and Google Search Grounding provider (`googleSearchProvider.ts`).
  - Implemented 30-day freshness gate (`freshnessFilter.ts`) distinguishing explicitly dated vs undated/modified postings per FR-009.
  - Strict 3-layer location normalization and country/arrangement parsing (`parseLocationString`, `COUNTRY_LOOKUP`, `US_STATES`, `CA_PROVINCES`).
- **Key Accomplishments (Phase 7 — US5 Adaptive Context, Proportional Scoring & PII Protection)**:
  - Implemented deterministic zero-LLM dealbreaker pre-filter (`dealbreakerFilter.ts`) evaluating Search Brief company exclusions, role exclusions, location dealbreakers, and Mem0 negative Dealbreaker memories.
  - Implemented outbound search query PII pre-flight assertion validator (`piiAssertion.ts`) asserting zero candidate PII (generic emails/phones, current employers, verbatim private notes) per FR-008 & Decision A5.
  - Implemented proportional renormalization unit test suite and engine (`scoringEngine.ts`, `scoringEngine.test.ts`) covering missing salary (`MISSING_SALARY`), missing memories (`MISSING_MEMORIES`), dual omissions (weight 60), and threshold validation ($\ge 70$).
  - Integrated dealbreaker filtering and real `piiAssertionPassed` telemetry tracking into `jobFinderRunner.ts`.
- **Key Accomplishments (Phase 8 — Polish, Automated Drift Pins & Full Verification)**:
  - Created standalone developer smoke verification script in `scripts/smoke-job-finder.ts` (`T049`, `T058`).
  - Implemented all 7 Architectural Drift Pins:
    - **Drift Pin 1 (`T050`)**: Zero-LLM dealbreaker execution in `dealbreakerFilter.test.ts`.
    - **Drift Pin 2 (`T051`)**: Single batched LLM evaluation call in `scoringEngine.test.ts`.
    - **Drift Pin 3 (`T052`)**: Evidentiary citations on all active scoring dimensions in `scoringEngine.test.ts`.
    - **Drift Pin 4 (`T053`)**: Strict proportional renormalization formula persistence in `scoringEngine.test.ts`.
    - **Drift Pin 5 (`T054`)**: Lock crash self-healing under TTL expiration in `leaseLock.test.ts`.
    - **Drift Pin 6 (`T055`)**: Cross-lifecycle deduplication across all 4 presentation states in `jobFinderRunner.test.ts`.
    - **Drift Pin 7 (`T056`)**: Stale search-grounded redirects & 410 dead endpoints in `link_checker.test.ts`.
- **Key Accomplishments (Phase 9 — Convergence Remediation)**:
  - Gated stub listing fallback (`generateStubListingCandidates`) strictly behind `isMockEnv() || process.env.NODE_ENV === 'test'`; in production, when no candidates are found, persists 0 listings and records a `zeroYield` diagnostic per FR-018 (`T059`).
  - Implemented the bounded multi-step agentic discovery loop (`generate query → fetch → evaluate coverage → refine query → search again`) with iteration budgets (`maxIterations: 3`), query limits (`maxQueries: 20`), early exit on target yield ($\ge 5$) or consecutive zero-yield, and complete `loopTrace` telemetry capture (`T060`).
  - Implemented `ProviderCircuitBreaker` enforcing query limits and auto-tripping on 429 rate limits or repeated 5xx errors across ATS and search providers (`T061`).
  - Wired real Google Search Grounding tool `tools: [{ type: 'google_search' }]` through `llm.ts` into `@google/genai` `generateContent` and added request contract assertions in `googleSearchProvider.test.ts` and `llm.test.ts` (`T062`).
  - Full automated quality gates passing: **59 test files, 413 tests passing (1 skipped), 0 lint errors**.

### Jira Ticket Synchronization Log

> **Note**: `AGY-140` through `AGY-157` are child sub-tasks linked under their respective parent stories below. Commits and branches are tracked across [AGY-132], [AGY-133], [AGY-134], [AGY-135], [AGY-136], [AGY-137], [AGY-138], [AGY-139], [AGY-140]–[AGY-157].

| Ticket Key | Summary / Scope | Synced At | Comment & Commit Summary | Status |
|---|---|---|---|---|
| [`AGY-132`](https://nicholas-ng.atlassian.net/browse/AGY-132) | **Epic: Atlas Background Job Finder Agent (Feature 008)** | 2026-08-24 | Branch `008-job-search-agent`, Commits: `7912db8`, `f8a6f50`, `2faca59`, `afebf5c`, `506c5a0`, `9b380a7`, `25804fd`, `1e39e14`, `52eb25d`, `0c83123` | DONE |
| [`AGY-133`](https://nicholas-ng.atlassian.net/browse/AGY-133) | **Story: Setup Shared Types, Test Fixtures & Reusable Agent Kit** | 2026-08-24 | Branch `008-job-search-agent`, Commit: `7912db8` | DONE |
| ↳ `AGY-140` | Shared Types, Config Knobs & MSW Golden Fixtures (T001–T006) | 2026-08-24 | Branch `008-job-search-agent`, Commit: `7912db8` | DONE |
| ↳ `AGY-141` | Reusable Agent Kit, Lease Lock & Additive Logger (T007–T013) | 2026-08-24 | Branch `008-job-search-agent`, Commit: `7912db8` | DONE |
| ↳ `AGY-142` | Link Checker Taxonomy & Challenge Detection (T014–T015) | 2026-08-24 | Branch `008-job-search-agent`, Commit: `7912db8` | DONE |
| [`AGY-134`](https://nicholas-ng.atlassian.net/browse/AGY-134) | **Story: US1 Autonomous Scheduled Discovery & Core Runner (MVP)** | 2026-08-24 | Branch `008-job-search-agent`, Commit: `f8a6f50` | DONE |
| ↳ `AGY-143` | Context Snapshot Hydration & Integration Test Suite (T016–T018) | 2026-08-24 | Branch `008-job-search-agent`, Commit: `f8a6f50` | DONE |
| ↳ `AGY-144` | Core Discovery Agentic Loop Runner Implementation (T019) | 2026-08-24 | Branch `008-job-search-agent`, Commit: `f8a6f50` | DONE |
| ↳ `AGY-145` | HTTP Discovery Route (Dual Auth) & Interval Triggers (T020–T021) | 2026-08-24 | Branch `008-job-search-agent`, Commit: `f8a6f50` | DONE |
| ↳ [`AGY-184`](https://nicholas-ng.atlassian.net/browse/AGY-184) | Multi-Candidate Sweep for Scheduled Job Discovery (T072) | 2026-08-29 | Branch `feat/AGY-184-multi-candidate-sweep` | DONE |
| [`AGY-135`](https://nicholas-ng.atlassian.net/browse/AGY-135) | **Story: US2 Deterministic Canonical Identity & Deduplication** | 2026-08-24 | Branch `008-job-search-agent`, Commits: `2faca59`, `afebf5c` | DONE |
| ↳ `AGY-146` | Lexical Normalization, Abbreviation & Seniority Hash (T022, T024) | 2026-08-24 | Branch `008-job-search-agent`, Commits: `2faca59`, `afebf5c` | DONE |
| ↳ `AGY-147` | Firestore Cross-Lifecycle Dedup & Runner Integration (T023, T025–T026) | 2026-08-24 | Branch `008-job-search-agent`, Commits: `2faca59`, `afebf5c` | DONE |
| [`AGY-136`](https://nicholas-ng.atlassian.net/browse/AGY-136) | **Story: US3 Evidentiary Match Rationale & Batched Scoring** | 2026-08-24 | Branch `008-job-search-agent`, Commit: `506c5a0` (T027–T030) | DONE |
| ↳ `AGY-148` | Batched Scoring Prompts & Structured Zod Output Schemas (T027–T028) | 2026-08-24 | Completed T027–T028; prompt templates & Zod schemas verified | DONE |
| ↳ `AGY-149` | Single-Call LLM Scoring Engine & Evidence Linking (T029–T030) | 2026-08-24 | Completed T029–T030; single-call scoring engine and runner integrated | DONE |
| [`AGY-137`](https://nicholas-ng.atlassian.net/browse/AGY-137) | **Story: US4 Dual-Channel Discovery, Link Validation & Freshness** | 2026-08-24 | Branch `008-job-search-agent`, Commits: `9b380a7`, `25804fd` | DONE |
| ↳ `AGY-150` | Direct ATS & Google Search Grounding Adapters (T031–T034, T036–T039) | 2026-08-24 | Completed T031–T034, T036–T039; adapters verified | DONE |
| ↳ `AGY-151` | 30-Day Freshness Filter & Link Pre-Validation (T035, T040–T041) | 2026-08-24 | Completed T035, T040–T041; freshness and link taxonomy verified | DONE |
| ↳ [`AGY-185`](https://nicholas-ng.atlassian.net/browse/AGY-185) | T073: Extend DiscoveredJobListing Schema with Market Context & Advisor Take | 2026-09-02 | Branch `poc/artemis-exa-discovery` | DONE |
| ↳ [`AGY-186`](https://nicholas-ng.atlassian.net/browse/AGY-186) | T074: Implement ExaAdapter Neural ATS Search with Golden Fixture & MSW Tests | 2026-09-02 | Branch `poc/artemis-exa-discovery` | DONE |
| ↳ [`AGY-187`](https://nicholas-ng.atlassian.net/browse/AGY-187) | T075: Wire ExaAdapter in JobFinderRunner with Google Search Fallback | 2026-09-02 | Branch `poc/artemis-exa-discovery` | DONE |
| ↳ [`AGY-188`](https://nicholas-ng.atlassian.net/browse/AGY-188) | T076: Update Batched Scoring Prompt & Engine for Market Context & Advisor Take | 2026-09-02 | Branch `poc/artemis-exa-discovery` | DONE |
| ↳ [`AGY-189`](https://nicholas-ng.atlassian.net/browse/AGY-189) | T077: Update KanbanCard & JobDetailDrawer UI for Market Context & Advisor Take | 2026-09-02 | Branch `poc/artemis-exa-discovery` | DONE |
| ↳ [`AGY-190`](https://nicholas-ng.atlassian.net/browse/AGY-190) | T078: Implement Standalone Live CLI Smoke Script (smoke-exa-artemis.ts) | 2026-09-02 | Branch `poc/artemis-exa-discovery` | DONE |
| ↳ [`AGY-191`](https://nicholas-ng.atlassian.net/browse/AGY-191) | T079: Full Regression Quality Gate & Drift Pin Verification (npm test & lint) | 2026-09-02 | Branch `poc/artemis-exa-discovery` | DONE |
| [`AGY-192`](https://nicholas-ng.atlassian.net/browse/AGY-192) | **Bug: In-process scheduler fires discovery sweep on dev boot; JobsView buttons lack hydration feedback** | 2026-09-02 | Branch `poc/artemis-exa-discovery` (T080–T081) | DONE |
| [`AGY-193`](https://nicholas-ng.atlassian.net/browse/AGY-193) | **Task: Exa Cost Optimization: Cap numResults to 10 and restrict Exa queries to iteration 1** | 2026-09-02 | Branch `poc/artemis-exa-discovery` (T082–T083) | DONE |
| [`AGY-138`](https://nicholas-ng.atlassian.net/browse/AGY-138) | **Story: US5 Adaptive Scoring, Dealbreakers & PII Protection** | 2026-08-24 | Branch `008-job-search-agent`, Commits: `1e39e14`, `52eb25d` (T042–T048) | DONE |
| ↳ `AGY-152` | Deterministic Zero-LLM Dealbreaker Pre-Filter Gate (T042, T045) | 2026-08-24 | Completed T042, T045; zero-LLM dealbreaker filter verified | DONE |
| ↳ `AGY-153` | Outbound Search Query PII Pre-Flight Assertion Validator (T044, T046) | 2026-08-24 | Completed T044, T046; PII pre-flight assertion validator verified | DONE |
| ↳ `AGY-154` | Proportional Renormalization Engine & Runner Integration (T043, T047–T048) | 2026-08-24 | Completed T043, T047–T048; proportional scoring & runner integrated | DONE |
| [`AGY-139`](https://nicholas-ng.atlassian.net/browse/AGY-139) | **Story: Automated Drift Pins, Smoke Runner & Full Verification** | 2026-08-24 | Phase 8 completed, all 7 drift pins verified (T049–T058) | DONE |
| ↳ `AGY-155` | Developer CLI Smoke Verification Script (T049, T058) | 2026-08-24 | Completed T049, T058; scripts/smoke-job-finder.ts verified | DONE |
| ↳ `AGY-156` | Automated Architectural Drift Pins 1–7 (T050–T056) | 2026-08-24 | Completed T050–T056; Drift Pins 1–7 verified across test suites | DONE |
| ↳ `AGY-157` | Full Lint & Test Quality Gate Verification (T057) | 2026-08-24 | Completed T057; 59 test files, 410 tests passing (100%), lint clean | DONE |

---

## Dependencies & Execution Order

### Phase Dependencies

- **Phase 1 (Setup)**: No dependencies — start immediately.
- **Phase 2 (Foundational)**: Depends on Phase 1 completion — BLOCKS all user stories.
- **Phase 3 (User Story 1 - MVP)**: Depends on Phase 2 completion — foundational runner and persistence.
- **Phase 4 (User Story 2 - Deduplication)**: Depends on Phase 3 completion — extends runner with canonical hash & deduplication.
- **Phase 5 (User Story 3 - Rationale & Scoring)**: Depends on Phase 4 completion — replaces placeholder scoring with batched LLM evaluation.
- **Phase 6 (User Story 4 - Dual-Channel & Link Validation)**: Depends on Phase 5 completion — hooks external adapters, freshness, and link pre-validation into runner.
- **Phase 7 (User Story 5 - Dealbreakers & Proportional Renormalization)**: Depends on Phase 6 completion — adds zero-LLM dealbreaker pre-filtering and PII assertion.
- **Phase 8 (Polish & Drift Pins)**: Depends on Phases 1–7 — final quality verification and automated drift pins.
- **Phase 9 (Convergence & Sweep)**: Depends on Phase 8 — agentic loop bounds, PII & grounding hardening, and multi-candidate account sweep (T059–T072).
- **Phase 10 (Exa Neural ATS & Market Intelligence)**: Depends on Phase 9 — Exa neural ATS search, structured funding/market signals, and advisor take (T073–T079).

```text
+-----------------------------------------------------------------------------+
|                          PHASE 1: SETUP (AGY-133)                           |
|  [T001: Shared Types] [T002: Config Knobs] [T003-T006: MSW Golden Fixtures] |
+-----------------------------------------------------------------------------+
                                       |
                                       v
+-----------------------------------------------------------------------------+
|                       PHASE 2: FOUNDATIONAL (AGY-133)                       |
|  [T007-T009: Agent Kit Types/Factory] ---> [T010-T011: Lease Lock Manager]  |
|  [T012-T013: Additive Execution Writer]    [T014-T015: Extended Link Check]|
+-----------------------------------------------------------------------------+
                                       |
                                       v
+-----------------------------------------------------------------------------+
|             PHASE 3: USER STORY 1 - DISCOVERY RUNNER (MVP, AGY-134)         |
|  [T016-T018: Context Hydration & Tests] -> [T019: Agentic Loop Discovery]   |
|  [T020: Dual-Auth HTTP Route]              [T021: In-Process Interval Timer]|
+-----------------------------------------------------------------------------+
                                       |
                                       v
+-----------------------------------------------------------------------------+
|          PHASE 4: USER STORY 2 - CANONICAL DEDUPLICATION (AGY-135)          |
|  [T022, T024: Lexical/Level Identity Hash] -> [T023, T025-T026: Dedup Gate] |
+-----------------------------------------------------------------------------+
                                       |
                                       v
+-----------------------------------------------------------------------------+
|             PHASE 5: USER STORY 3 - MATCH RATIONALE (AGY-136)               |
|  [T027-T028: Batched Prompt/Schema] -> [T029-T030: Single-Call 5D Scoring]  |
+-----------------------------------------------------------------------------+
                                       |
                                       v
+-----------------------------------------------------------------------------+
|        PHASE 6: USER STORY 4 - DUAL-CHANNEL & LINK VALIDATION (AGY-137)     |
|  [T031-T034, T036-T039: ATS & Search] -> [T035, T040: 30d Freshness Gate]   |
|                                       -> [T041: Pre-Validation Integration]|
+-----------------------------------------------------------------------------+
                                       |
                                       v
+-----------------------------------------------------------------------------+
|        PHASE 7: USER STORY 5 - DEALBREAKERS & PII PROTECTION (AGY-138)      |
|  [T042, T045: Zero-LLM Dealbreaker Gate]  [T044, T046: Outbound PII Guard]  |
|  [T043, T047-T048: Proportional Renormalization Engine]                     |
+-----------------------------------------------------------------------------+
                                       |
                                       v
+-----------------------------------------------------------------------------+
|               PHASE 8: POLISH, DRIFT PINS & VERIFICATION (AGY-139)          |
|  [T049, T058: CLI Smoke Runner]     [T050-T056: Architectural Pins 1-7]     |
|  [T057: Full Lint & Test Gate]                                              |
+-----------------------------------------------------------------------------+
                                       |
                                       v
+-----------------------------------------------------------------------------+
|            PHASE 9: CONVERGENCE & MULTI-CANDIDATE SWEEP (AGY-184)           |
|  [T059-T061: Bounded Agentic Loop]   [T062-T071: Hardened Search & Dedup]   |
|  [T072: Multi-Candidate Account Sweep]                                      |
+-----------------------------------------------------------------------------+
                                       |
                                       v
+-----------------------------------------------------------------------------+
|         PHASE 10: EXA NEURAL ATS & MARKET INTELLIGENCE (AGY-185–AGY-191)    |
|  [T073: Schema Market Context]      [T074: ExaAdapter ATS & Fixtures]       |
|  [T075: Runner Multi-Channel Wire]  [T076: Batched Scoring & Advisor Take]  |
|  [T077: Opportunity Card/Drawer UI] [T078: Smoke Runner] [T079: Quality Gate]|
+-----------------------------------------------------------------------------+
```

```mermaid
flowchart TD
    P1[Phase 1: Setup] --> P2[Phase 2: Foundational]
    P2 --> P3[Phase 3: User Story 1 - MVP]
    P3 --> P4[Phase 4: User Story 2 - Deduplication]
    P4 --> P5[Phase 5: User Story 3 - Scoring & Rationale]
    P5 --> P6[Phase 6: User Story 4 - Dual-Channel & Links]
    P6 --> P7[Phase 7: User Story 5 - Dealbreakers & PII]
    P7 --> P8[Phase 8: Polish & Drift Pins]
    P8 --> P9[Phase 9: Convergence & Sweep]
    P9 --> P10[Phase 10: Exa Neural ATS & Market Intelligence]

    subgraph P10_Flow [Phase 10 Task Dependencies]
        T073[T073: Shared Schema Extension] --> T075[T075: Runner Multi-Channel Wire]
        T074[T074: ExaAdapter & Golden Fixture] --> T075
        T073 --> T076[T076: Batched Scoring & Advisor Take]
        T076 --> T077[T077: UI Opportunity Card & Drawer]
        T075 --> T078[T078: Live CLI Smoke Runner]
        T076 --> T078
        T077 --> T079[T079: Full Regression Gate]
        T078 --> T079
    end
```

### Parallel Execution Opportunities

- **Phase 1 Setup**: `T001`, `T002`, `T003`, `T004`, `T005`, `T006` can all execute in parallel.
- **Phase 2 Foundational**: `T007`, `T008`, `T009`, `T014` can run in parallel.
- **Phase 4 Deduplication**: `T022`, `T023`, `T024` can run in parallel.
- **Phase 6 Adapters**: `T031`–`T035` tests and `T036`–`T040` adapter implementations can run in parallel.
- **Phase 7 Dealbreakers & PII**: `T042`, `T043`, `T044`, `T045`, `T046` can run in parallel.
- **Phase 8 Drift Pins**: `T050`–`T056` can run in parallel.
- **Phase 10 Exa & Intelligence**: `T073` (Schema) and `T074` (ExaAdapter) can execute in parallel; `T077` (UI Card/Drawer) can run in parallel with `T078` (CLI Smoke script).

---

## Implementation Strategy

### MVP First (Phases 1, 2 & 3)
1. Complete Phase 1 (Setup) and Phase 2 (Foundational Agent Kit & Link Checker).
2. Complete Phase 3 (User Story 1): Full discovery lifecycle with snapshot context hydration, persistence to Firestore, and scheduled triggers.
3. **STOP and VALIDATE**: Verify end-to-end background execution using `jobFinderRunner.test.ts`.

### Incremental Feature Expansion
1. Deliver Phase 4 (US2): Canonical identity hashing and cross-lifecycle deduplication (0% repeats).
2. Deliver Phase 5 (US3): Batched structured scoring (`temperature: 0`) and multi-dimensional evidentiary rationales.
3. Deliver Phase 6 (US4): Greenhouse, Lever, Ashby, and Google Search Grounding adapters with link pre-validation and 30-day freshness gate.
4. Deliver Phase 7 (US5): Zero-LLM dealbreaker pre-filtering, proportional score renormalization, and PII pre-flight assertion.
5. Deliver Phase 8 (Polish): Validate all 7 architectural drift pins, run lint/type check, and execute smoke validation script.

---

## Phase 9: Convergence

- [x] T059 [P] Gate `generateStubListingCandidates` fallback in `ingestCandidateListings` to test/mock environments only (`isMockEnv()` or `NODE_ENV === 'test'`); in production, when no candidates are found, persist zero listings and log a zero-yield diagnostic instead of fabricating listings, so persisted `PENDING_PRESENTATION` records are never synthetic per FR-018 / FR-002 (contradicts)
- [x] T060 Implement the bounded multi-step agentic discovery loop (`generate query → fetch → evaluate coverage → refine query → search again`) with hard iteration and outbound-query budgets, termination on yield target / exhausted budget / zero-new-over-consecutive-iterations, and record the loop execution trace in the execution record per FR-021 / plan A2 (missing)
- [x] T061 Enforce bounded request limits and circuit breaker for the dual-channel discovery (max outbound queries per run, retry/backoff, circuit breaker after consecutive provider failures) in `ingestCandidateListings` / adapters per FR-007 / plan A9 (partial)
- [x] T062 Wire `@google/genai` search grounding tool `tools: [{ type: 'google_search' }]` through `src/server/lib/llm.ts` into `ai.models.generateContent`, pass `tools` in `googleSearchProvider.ts`, and enforce request-level contract assertion in `googleSearchProvider.test.ts` to prevent contract-vs-implementation drift.
- [x] T063 [Part A] Implement robust multi-format markdown and plain-URL prose extractor in `googleSearchProvider.ts` (handling numbered listings, plain URLs, and markdown links) with domain-based company fallback to extract verified direct employer opportunities from real Gemini `google_search` tool outputs.
- [x] T064 [Part B] Implement `MALFORMED_FUNCTION_CALL` & empty-text tool execution error conversion in `llm.ts` (converting silent empty-text tool glitches into retryable errors) so `callLLM` automatically retries search tool execution with exponential backoff.
- [x] T065 Wire `@google/genai` camelCase tool contract `tools: [{ googleSearch: {} }]`, additive `callLLMWithResponse` returning `groundingMetadata`, open-web query formulation across employer career sites, and `GEMINI_GROUNDING_API_KEY` dual-key support.
- [x] T066 Implement candidate profile fallback hydration in `contextSource.ts` extracting target roles from `levelFloor`, `narrative`, or `experience` when `exampleRoleTitles` is empty, ensuring seamless discovery for conversational onboarding profiles.
- [x] T067 Implement candidate relevance pre-ranking in `jobFinderRunner.ts` (`rankCandidatesForScoring`) prioritizing target roles, domain keywords, and Search Grounding leads; chunk `evaluateListingCandidatesBatched` in `scoringEngine.ts` into sub-batches of 5 candidates with `maxOutputTokens: 8192` and eliminate fake `?? 15` fallbacks (unscored/failed evaluations default to 0/100 and disqualify) to ensure authentic, differentiated, evidentiary LLM evaluations.
- [x] T068 Enhance `googleSearchProvider.ts` search grounding prompt to request structured job blocks (`### Company - Title\n- Application URL:\n- Location:\n- Description:`) and implement a 4-tier parser (structured blocks, markdown links, plain URLs, and grounding chunk web sources) to extract and persist verified search-grounded jobs (e.g. Netflix, OpenAI careers) alongside direct ATS jobs into Firestore.
- [x] T069 Reject generic careers landing pages and third-party job aggregators in `link_checker.ts` (`isJobAggregatorUrl`, `isGenericCareersLandingPage`) and `googleSearchProvider.ts`; strictly require deep requisition URLs in search grounding prompts, preventing landing pages (e.g., `jobs.netflix.com/`, `openai.com/careers/`) and aggregator URLs (e.g., `ziprecruiter.com`) from ever qualifying or persisting into Firestore.
- [x] T070 Fix cross-channel deduplication and canonical location normalization (`canonicalIdentity.ts`, `jobFinderRunner.ts`, `deduplication.ts`) handling `Country, City` segment inversion and `KNOWN_US_CITY_STATES` state inference, adding multi-key tracking (`seenIdentityHashesInRun`, `seenNormalizedUrlsInRun`, `seenCompanyTitleKeysInRun`), and cross-channel URL deduplication against Firestore to enforce SC-003 / FR-014 (0% duplicate listings).
- [x] T071 Harden test suite isolation and repository hygiene by exporting `clearMockStore()` in `firestore-mock.ts` and invoking in `vitest.setup.ts` `afterEach()`, untracking `discovered-jobs.json` from git index with `.gitignore` coverage, removing dead `TAVILY_API_KEY` from `.env.example`, and verifying 100% green test passes across all 60 test suites.
- [x] T072 [P] [AGY-184] Implement multi-candidate sweep in `POST /api/jobs/discover` and `contextSource.ts` (`findActiveCandidatesWithBriefs`), querying Firestore for active candidate profiles with a `searchBrief` when `candidateId` is omitted, executing sequential isolated discovery per candidate, and returning an aggregated `{ mode: 'SWEEP', sweptCount, totalJobsPersisted, results }` response to eliminate hardcoded `ADMIN_UID` in Cloud Scheduler.

### Phase 9 Retrospective

* **Mistakes Made**:
  1. *Location Normalization Drift*: Formatting variations between direct ATS (`"San Francisco, CA"`) and Search Grounding (`"US, San Francisco"`) caused different canonical identity hashes to be generated for the identical job, permitting a cross-channel duplicate to persist.
  2. *Shared Test Store Leakage*: In-memory `firestore-mock.ts` preserved dirty document collections across disparate test suite files, causing test ordering flakiness depending on execution order.
  3. *Git Index Artifact Leakage*: Local smoke verification output (`discovered-jobs.json`) was inadvertently committed to git in earlier iterations rather than gitignored.
* **Root Causes**:
  1. `parseLocationString` strictly expected `city, state` order and lacked segment inversion detection or common US tech-hub state inference.
  2. `globalStore` in `firestore-mock.ts` had no exportable cleanup hook or automated `afterEach()` reset wired into `vitest.setup.ts`.
  3. `.gitignore` omitted root JSON execution artifacts.
* **Fixes Applied**:
  1. Extended `parseLocationString` with `seg0: country` / `seg1: city` inversion detection, added `KNOWN_US_CITY_STATES` lookup table, and implemented multi-key in-run tracking (`seenIdentityHashesInRun`, `seenNormalizedUrlsInRun`, `seenCompanyTitleKeysInRun`) plus Firestore application URL deduplication.
  2. Exported `clearMockStore()` in `firestore-mock.ts` and wired it into `vitest.setup.ts` `afterEach()`.
  3. Untracked `discovered-jobs.json` from git index, added `discovered-jobs.json` and `scratch/` to `.gitignore`, and purged dead `TAVILY_API_KEY` from `.env.example`.
* **Process Improvements**:
  1. Always run multi-iteration live smoke discovery tests against real endpoints before certifying deduplication invariants.
  2. Maintain automated store cleanup in test runners as standard protocol for in-memory mocks.

---

## Phase 10: Exa Neural ATS Discovery & Market Intelligence Extraction (AGY-185–AGY-191)

- [x] T073 [P] [[AGY-185](https://nicholas-ng.atlassian.net/browse/AGY-185)] Extend `DiscoveredJobListing` and `DiscoveredJobListingSchema` in `src/shared/types.ts` with optional `companyMarketContext` (`category`, `fundingContext`, `hiringSignal`) and `advisorTake` (3 personalized synthesis bullets comparing memories to role), ensuring 100% backward compatibility with existing tests.
- [x] T074 [P] [[AGY-186](https://nicholas-ng.atlassian.net/browse/AGY-186)] Implement `ExaAdapter` in `src/server/agents/job-finder/adapters/exaAdapter.ts` with `src/server/agents/job-finder/fixtures/exa.json` golden fixture and MSW tests in `exaAdapter.test.ts`, querying neural ATS subdomains (`boards.greenhouse.io`, `jobs.lever.co`, `jobs.ashbyhq.com`, `jobs.gem.com`, `careers.workable.com`) with 30-day publish date filter and text snippet extraction.
- [x] T075 [[AGY-187](https://nicholas-ng.atlassian.net/browse/AGY-187)] Wire `ExaAdapter` as primary Channel 2 discovery source in `src/server/agents/job-finder/jobFinderRunner.ts` (with `GoogleSearchProvider` fallback when `EXA_API_KEY` is unset or fails), recording `'exa_neural_search'` in `sourcesQueried` and updating runner integration tests.
- [x] T076 [[AGY-188](https://nicholas-ng.atlassian.net/browse/AGY-188)] Update `buildBatchedScoringPrompt`, `BatchedEvaluationResponseZodSchema`, and `evaluateListingCandidatesBatched` in `prompts.ts` and `scoringEngine.ts` to extract `companyMarketContext` (category, fundingContext, hiringSignal) and generate `advisorTake` (3 memory-aligned bullets), updating `scoringEngine.test.ts`.
- [x] T077 [P] [[AGY-189](https://nicholas-ng.atlassian.net/browse/AGY-189)] Update `KanbanCard.tsx` and `JobDetailDrawer.tsx` to display `companyMarketContext` badges (category, funding stage, hiring signal) and `advisorTake` executive summary bullets, updating component tests in `src/client/components/jobs/`.
- [x] T078 [[AGY-190](https://nicholas-ng.atlassian.net/browse/AGY-190)] Implement standalone live CLI smoke script `scripts/smoke-exa-artemis.ts` for end-to-end Exa neural search and Gemini scoring verification, and document `EXA_API_KEY` in `.env.example` and `README.md`.
- [x] T079 [[AGY-191](https://nicholas-ng.atlassian.net/browse/AGY-191)] Full verification gate: run `npm run lint` and `npm test` across all 77 test suites to ensure zero regressions across all 7 architectural drift pins.

---

## Phase 11: Defect Remediation — Dev Boot Scheduler Sweep & JobsView Hydration Gate (AGY-192)

- [x] T080 [[AGY-192](https://nicholas-ng.atlassian.net/browse/AGY-192)] In `src/server/agents/job-finder/scheduler.ts`, disable immediate multi-candidate boot sweep in local development / watch mode (`NODE_ENV !== 'production'`) unless `ENABLE_DEV_BOOT_SWEEP === 'true'`, preserving the standard daily interval timer and Cloud Scheduler HTTP trigger. Update unit tests in `scheduler.test.ts`.
- [x] T081 [P] [[AGY-192](https://nicholas-ng.atlassian.net/browse/AGY-192)] In `src/client/components/views/JobsView.tsx`, update action buttons ('Run Artemis Scan' and 'Focus Mode') to handle initial connection and hydration states gracefully: disable 'Run Artemis Scan' when `isLoading || isDiscovering`, display a subtle connecting spinner/indicator during initial `GET /api/jobs` load, and ensure 'Focus Mode' responds instantly without waiting for pipeline data. Update `JobsView.test.tsx`.

---

## Phase 12: Cost Optimization — Exa Query Throttling & Result Tier Capping (AGY-193)

- [x] T082 [[AGY-193](https://nicholas-ng.atlassian.net/browse/AGY-193)] In `src/server/agents/job-finder/adapters/exaAdapter.ts`, reduce default `numResults` from 15 to 10 to stay strictly within Exa's base pricing tier (eliminating >10 result surcharge and reducing page content scraping by 33%). Update unit tests in `exaAdapter.test.ts`.
- [x] T083 [[AGY-193](https://nicholas-ng.atlassian.net/browse/AGY-193)] In `src/server/agents/job-finder/jobFinderRunner.ts`, restrict Exa Neural search query execution to `iteration === 1` per discovery run, delegating any subsequent iterations (if target yield is not yet met) to free direct ATS boards or Google Search Grounding to eliminate repetitive paid calls. Update `jobFinderRunner.test.ts`.

---

## Phase 13: Defect Remediation — Decouple In-Process Scheduler & Boot Sweeps from Container Lifecycle (AGY-223)

- [x] T084 [[AGY-223](https://nicholas-ng.atlassian.net/browse/AGY-223)] In `src/server/agents/job-finder/scheduler.ts` and `src/server/config/env.ts`, completely gate in-process scheduling (boot sweep and 30-minute interval loop) behind `ENABLE_IN_PROCESS_SCHEDULER` (default: false), eliminating unauthenticated execution on scale-to-zero cold boots in Cloud Run and establishing Cloud Scheduler as the sole autonomous trigger. Update unit tests in `scheduler.test.ts`.
