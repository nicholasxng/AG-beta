# Implementation Plan - AGY-231: Shift-Left Application Simulator & Top-of-Funnel Job Farming

**Branch**: `AGY-232-jev-resume-matching` | **Date**: 2026-10-15 | **Spec**: [specs/AGY-231-shift-left-application-simulator/spec.md](file:///Users/nicholasng/Documents/Aotearoa/AG-beta/specs/AGY-231-shift-left-application-simulator/spec.md)  
**JIRA Epic**: [`AGY-231`](https://nicholas-ng.atlassian.net/browse/AGY-231)  

**Input**: Feature specification from `specs/AGY-231-shift-left-application-simulator/spec.md`

## Summary

This feature combines multi-channel Top-of-Funnel Job Farming (Direct ATS harvesting via Greenhouse, Lever, Ashby + Search-Grounded discovery via Google Search Grounding and Exa within bounded query caps) with a Shift-Left Application Simulator inside the autonomous search discovery pipeline (`jobFinderRunner.ts`), executing before Firestore persistence. Using a dual-engine architecture, TypeSafe AI Jev (System 1, `<150ms p50 / <300ms p95`, `<1500ms` hard timeout) delivers calibrated hiring verdicts (`direct_match`, `adjacent_match`, `stretch`, `mismatch`), functional depth (0–4), substantive 0–100 scores, and ATS keyword screen vulnerability (`noul`). For qualifying listings (`direct_match`, `adjacent_match`, `stretch`), Gemini 3.8 Flash (System 2, bounded concurrency `maxConcurrency: 5`, `<3000ms p95` per batch) synthesizes empathetic board placement rationales and interactive tailoring punchlists with pre-drafted rewrites citing exclusively verified candidate history. Roles classified as `mismatch` skip System 2, persisting deterministic rationale with `tailoringPunchlist: []` for candidate transparency without consuming target `maxYield`. Redesigned Artemis Kanban cards and an instant-open (`<100ms`) Application Simulator Drawer surface the 4-step stepper, verdict empathy popover, ATS truth guardrail notice, punchlist progress (`0/N marked done`), on-demand CV re-simulation, and 1-click handoff to the LangGraph HITL chat workflow.

---

## Technical Context

**Language/Version**: TypeScript 5.6, Node 22 (ESM)  
**Primary Dependencies**:
- Frontend: React 19, Vite 6, Tailwind CSS v4, Framer Motion, Lucide icons
- Backend: Express, Google GenAI SDK (`@google/genai`), LangGraph (`@langchain/langgraph`), TypeSafe AI Jev SDK (`@typesafe-ai/sdk` `^0.6.0` targeting `https://api.typesafe.ai/v1/systemone` via `JEV_API_KEY` behind `src/server/lib/jev/typesafeClient.ts`)  
**Storage**: Google Cloud Firestore (`user_profiles/{uid}/job_listings/{identityHash}`), Firebase Storage (resume PDFs)  
**Testing**: Vitest (unit/integration with stubbed Jev and LLM clients + golden calibration fixtures), Playwright (E2E covering Kanban board and Application Simulator Drawer)  
**Target Platform**: Node.js 22 server (Google Cloud Run) + Modern Browser SPA  
**Project Type**: Full-Stack Web Application (Express backend + Vite React SPA)  
**Performance Goals**:
- Jev System 1 fast screening: `<150ms p50 / <300ms p95 (<1500ms hard timeout)` per listing
- Gemini 3.8 Flash System 2 generative tailoring: bounded `maxConcurrency = 5` via `Promise.allSettled`, `<3000ms p95` per batch
- Link reachability pre-validation: `<3000ms` per-link timeout
- Artemis Application Simulator Drawer: `<100ms` render lag with zero loading spinners  
**Constraints**:
- Strict prohibition on `gemini-2.5`; primary model is `gemini-3.8-flash`, fallback is `gemini-3.7-flash`
- Strictly plain English terminology; forbidden to use "underwriting" (use "screening" and "vetting")
- Azure Minimalist design tokens (`DESIGN.md`: Epilogue typography, high-contrast white surfaces, `#2563eb` primary, semantic status badges)
- Yield accounting: `maxYield` strictly caps qualifying listings (`direct_match`, `adjacent_match`, `stretch`), while non-qualifying `mismatch` listings are persisted alongside them for candidate transparency without consuming the target yield
- Punchlist immutability: `tailoringPunchlist` items inside `ApplicationSimulation` are immutable; user checkmark state is tracked exclusively in `simulationProgress.completedPunchlistIds` via partial updates
- Phased schema unification & legacy Firestore compatibility: Keep `scoringDetails` `.optional()` (`@deprecated`) in `T004` so `npm run lint` passes at every phase checkpoint before removing it in `T039`, and normalize legacy Firestore documents missing `simulation` at read time in `jobTrackerService.ts` (`needsResimulation: true`, `simulation: undefined` — no fabricated verdict or evaluation mode)  
**Scale/Scope**: 1 candidate profile per run, 10–20 jobs per discovery cycle (`DEFAULT_MAX_QUERIES = 20`), 4 stepper stages, 1-click chat handoff

---

## Constitution Check

_GATE: Must pass before Phase 0 research. Re-check after Phase 1 design._

| Principle | Requirement | Status | Notes |
|---|---|---|---|
| **I. LangGraph Workflow Purity** | Orchestration uses native state schema, conditional edges, `FirestoreSaver` / `MemorySaver` checkpointer. | **PASS** | Drawer "✨ Discuss with Atlas in Chat" hands off `JobContextPayload` (with `simulation`) into the existing LangGraph HITL chat thread. |
| **II. LLM Engineering Rigor** | Structured JSON schemas, upstream context passed via targeted prompts, zero confabulation. | **PASS** | Zod schemas for `ApplicationSimulation`; System 2 prompts strictly inject verified candidate profile memories and enforce the ATS truth guardrail. |
| **III. Graceful Degradation & Resilience** | Pre-validate job URLs before LLM workflows, surface failovers. | **PASS** | `checkLinkDisposition` pre-validates links (`<3000ms` timeout) rejecting 404/410 and soft-404 redirects; `SimulationEvaluationMode` handles thin JDs (`partial_thin_jd`), missing resumes (`provisional_no_resume`), and Jev timeouts (`heuristic_fallback`). |
| **IV. Continuous Refactoring & Decomposition** | Prevent monoliths, decompose large components, formalize services. | **PASS** | Modular decomposition: `src/server/lib/jev/typesafeClient.ts`, `rubrics.ts`, `simulator.ts`, `tailoringAgent.ts`, `ApplicationSimulatorDrawer.tsx`. |
| **V. Continuous Validation** | Vitest standard, run tests immediately after modifying logic, type checking passes. | **PASS** | Unit tests for Jev client stub, golden calibration fixtures (`SC-005`), simulator dual-engine, runner discovery, API routes, and UI components; Playwright E2E for Artemis. |
| **VI. State Management & Render Optimization** | Isolate ephemeral state, prevent context bottlenecks. | **PASS** | Punchlist completion is stored in `simulationProgress` and updated via partial Firestore updates (`PATCH /api/jobs/:identityHash/punchlist`); no global context churn. |
| **VII. Surgical Feature Branching** | Broken out surgically, continuous integration. | **PASS** | Feature branch `AGY-232-jev-resume-matching`. |
| **VIII. Design System Adherence** | Follow `DESIGN.md` (Azure Minimalist, Epilogue font, high-contrast surfaces). | **PASS** | Redesigned cards and drawer strictly follow `DESIGN.md` tokens and WCAG 2.1 AA contrast. |
| **IX. Phase Retrospective & Ticket Synchronization** | Capture retrospective notes and push JIRA updates. | **PASS** | Included in phase delivery process. |

---

## Project Structure

### Documentation (this feature)

```text
specs/AGY-231-shift-left-application-simulator/
├── plan.md              # This file (/speckit-plan command output)
├── research.md          # Phase 0 output: Architectural decisions and alternatives
├── data-model.md        # Phase 1 output: TypeScript entities, Zod schemas, state diagrams
├── quickstart.md        # Phase 1 output: Runnable Vitest & Playwright test guide
├── contracts/           # Phase 1 output: Interface and API contracts
│   ├── jev-rubrics.contract.md        # System 1 Jev screening rubrics & golden fixtures
│   └── job-pipeline-api.contract.md   # Express job pipeline API endpoints
└── tasks.md             # Phase 2 output (/speckit-tasks command)
```

### Source Code (repository root)

```text
src/
├── shared/
│   ├── types.ts                             # Core domain schemas: ApplicationSimulation, DiscoveredJobListing, SimulationProgress, JobContextPayload
│   └── types.test.ts                        # Schema validation unit tests
├── server/
│   ├── lib/
│   │   ├── jev/
│   │   │   ├── typesafeClient.ts            # Thin interface wrapper around @typesafe-ai/sdk & stub factory with golden fixtures
│   │   │   ├── typesafeClient.test.ts       # Vitest tests for Jev client, timeout, and golden fixtures
│   │   │   └── rubrics.ts                   # Universal screening rubrics (defensibility, depth, ats vulnerability, gap type)
│   │   └── link_checker.ts                  # Link reachability & soft-404 verification (<3000ms timeout)
│   ├── agents/
│   │   ├── account-partner/
│   │   │   ├── AccountPartner.ts            # Updated casualChatNode <ACTIVE_JOB_CONTEXT> to inject simulation diagnostics
│   │   │   └── AccountPartner.test.ts       # Updated LangGraph job_context tests
│   │   └── job-finder/
│   │       ├── simulator.ts                 # Shift-Left Application Simulator (Jev System 1 + Gemini 3.8 Flash System 2)
│   │       ├── simulator.test.ts            # Vitest tests for scoring, verdict calibration (SC-005), gating, and edge modes
│   │       ├── tailoringAgent.ts            # Gemini 3.8 Flash System 2 generator (bounded concurrency = 5)
│   │       ├── tailoringAgent.test.ts       # Vitest tests for bounded concurrency, verified-fact grounding, and guardrail copy
│   │       ├── jobFinderRunner.ts           # Discovery runner with shift-left simulator, multi-channel farming, & yield accounting
│   │       └── jobFinderRunner.test.ts      # End-to-end discovery, hygiene, dealbreaker, and persistence tests
│   └── api/
│       ├── feedbackDistiller.ts             # Updated archive tech-gap extraction from simulation.atsScreenDiagnosis.missingKeywords
│       ├── feedbackDistiller.test.ts        # Updated distiller unit tests
│       ├── jobTrackerService.ts             # Firestore persistence for jobs, punchlist toggle, and on-demand CV re-simulation
│       ├── jobTrackerService.test.ts        # Service layer tests
│       ├── routes.jobs.ts                   # Express routes: GET /api/jobs, PATCH /:identityHash/punchlist, POST /:identityHash/resimulate
│       └── routes.jobs.test.ts              # API endpoint integration tests
└── client/
    ├── types/
    │   └── jobs.ts                          # Re-exported shared types & UI stage/verdict badge metadata
    ├── lib/
    │   ├── apiClient.ts                     # Added toggleJobPunchlistApi, resimulateTrackedJobApi, and fetchTrackedJobsApi filters
    │   └── apiClient.test.ts                # API client unit tests
    ├── mocks/
    │   └── jobMocks.ts                      # Updated mock tracked jobs with pre-computed ApplicationSimulation payloads
    ├── hooks/
    │   ├── useJobPipeline.ts                # Pipeline hook extended with togglePunchlistItem, resimulateJob, and verdict filtering
    │   └── useJobPipeline.test.ts           # Hook unit tests
    └── components/
        ├── AppShell.tsx                     # Updated handleDiscussWithAtlas to build JobContextPayload from job.simulation
        ├── AppShell.test.tsx                # Updated chat handoff tests
        ├── chat/
        │   ├── ChatMessageItem.tsx          # Updated context-handoff-card to render simulation verdict & substantiveScore
        │   └── ChatMessageItem.test.tsx     # Updated handoff card tests
        ├── views/
        │   ├── JobsView.tsx                 # Artemis board mounting ApplicationSimulatorDrawer, verdict filter, and chat handoff
        │   └── JobsView.test.tsx            # Board view tests
        └── jobs/
            ├── KanbanColumn.tsx             # Column component updated for simulation scores/verdicts
            ├── KanbanCard.tsx               # Redesigned card with verdict pills (Direct Match, Adjacent, Stretch, Mismatch)
            ├── KanbanCard.test.tsx          # Card rendering & pill tests
            ├── ApplicationSimulatorDrawer.tsx # Slide-out drawer with 4-step stepper, empathy popover, punchlist, re-simulate, and chat handoff
            └── ApplicationSimulatorDrawer.test.tsx # Drawer interaction, zero-lag render, and edge-mode tests

e2e/
└── artemisSimulator.spec.ts                 # Playwright E2E covering Kanban board, Drawer stepper, punchlist persistence, and chat handoff
```

---

## Component Specifications & Implementation Plan

### 1. `src/server/lib/jev/typesafeClient.ts` & `rubrics.ts` (Thin Jev Interface & Rubrics)
- Defines `TypeSafeClient` and `JevEvaluator` interfaces and the 4 Jev screening rubrics (`hiring_manager_defensibility`, `functional_depth_level`, `ats_keyword_vulnerability`, `bridgeable_gap_type`) in `rubrics.ts`.
- Exposes `createTypeSafeClient(optionsOrApiKey?: TypeSafeClientOptions | string, model?: string, timeoutMs?: number): JevEvaluator` backed by `@typesafe-ai/sdk` (`^0.6.0`, `baseURL: 'https://api.typesafe.ai'`, endpoint `https://api.typesafe.ai/v1/systemone`, `JEV_API_KEY` primary secret, pinned to `jev-latest` by default with `1500ms` default SLA and `dangerouslyAllowBrowser: process.env.NODE_ENV === 'test'`).
- Exposes `createStubJevEvaluator(fixtures?: Map<string, JevResponse>): JevEvaluator` pre-seeded with the `SC-005` golden calibration fixtures (`crusoe-staff-tpm`, `nurse-manager-icu`, `industrial-trades-lead`, `unrelated-mismatch`) for deterministic Vitest execution without network or live API keys.
- Enforces `<150ms p50 / <300ms p95` latency target and a strict `1500ms` `AbortSignal.timeout` per listing.

### 2. `src/server/agents/job-finder/simulator.ts` (Shift-Left Application Simulator)
- Coordinates System 1 (Jev screening) and System 2 (Gemini 3.8 Flash generative tailoring).
- Exports `computeCvVersionHash(resumeText: string): string` (deterministic SHA-256 digest via `node:crypto`, or `undefined` when no resume is present) used by both initial discovery simulation and on-demand CV re-simulation.
- **Substantive 0–100 Composite Score (`FR-008`)**:
  $$\text{SubstantiveScore} = \text{RoleAlignmentPoints} + \text{FunctionalDepthPoints}$$
  - Role Alignment Defensibility (max 50 pts): `exceptional_direct_hire` = 50, `defensible_adjacent_hire` = 35, `moderate_stretch_hire` = 20, `indefensible_mismatch` = 0.
  - Functional Competency Depth (max 50 pts): $\text{round}((\text{level} / 4.0) \times 50)$ (`Level 0` = 0, `Level 1` = 13, `Level 2` = 25, `Level 3` = 38, `Level 4` = 50).
  - Unlisted salary sets `dimensionalBreakdown.compensationStatus = 'neutral'` without penalizing `substantiveScore`.
- **Calibrated Verdict Determination (`FR-007`, `SC-005`)**:
  - `direct_match`: `hiring_manager_defensibility === 'exceptional_direct_hire'` AND `substantiveScore >= 75` (e.g., Nurse Manager fixture $\rightarrow 100$).
  - `adjacent_match`: (`hiring_manager_defensibility === 'defensible_adjacent_hire'` AND `substantiveScore >= 60`, e.g., Industrial Trades fixture $\rightarrow 73$) OR (`hiring_manager_defensibility === 'exceptional_direct_hire'` AND `substantiveScore >= 60 && substantiveScore < 75`).
  - `stretch`: (`hiring_manager_defensibility === 'moderate_stretch_hire'` AND `substantiveScore >= 45`, i.e., depth $\ge 2$, e.g., Crusoe Staff TPM fixture $\rightarrow 58$) OR (`hiring_manager_defensibility === 'defensible_adjacent_hire'` AND `substantiveScore >= 45 && substantiveScore < 60`).
  - `mismatch`: `hiring_manager_defensibility === 'indefensible_mismatch'` OR `substantiveScore < 45`.
- **Edge Case & Evaluation Mode Handling (`Spec §3`)**:
  - `'full_jev'`: Normal run with uploaded resume and job description $\ge 200$ words (`needsResimulation: false`).
  - `'partial_thin_jd'`: Job description has $< 200$ words; Jev evaluates using title, company, and seniority (`needsResimulation: false`).
  - `'provisional_no_resume'`: Candidate profile has no uploaded resume PDF; evaluates using Search Brief and career memories, sets `needsResimulation: true` so the drawer displays the "Upload CV to Simulate" CTA.
  - `'heuristic_fallback'`: Jev times out (`>1500ms`) or errors; computes deterministic keyword/role heuristic score, logs diagnostic warning, and sets `needsResimulation: true`.
- **System 2 Gating (`FR-011`, `FR-014`)**:
  - If verdict is `direct_match`, `adjacent_match`, or `stretch`: trigger System 2 tailoring (`tailoringAgent.ts`).
  - If verdict is `mismatch`: skip System 2, populate `boardPlacementReason` deterministically from System 1 diagnostics, set `tailoringPunchlist: []`.

### 3. `src/server/agents/job-finder/tailoringAgent.ts` (System 2 Generative Tailoring)
- Uses `gemini-3.8-flash` (`GEMINI_PRIMARY_MODEL`) with fallback to `gemini-3.7-flash` (`GEMINI_FALLBACK_MODEL`).
- Executes across qualifying listings with bounded concurrency: `maxConcurrency = 5` via a concurrency limiter and `Promise.allSettled`, completing within `<3000ms p95` per batch (`FR-006`).
- Synthesizes:
  - `boardPlacementReason`: Empathetic rationale (e.g., for `stretch`: *"Put on your board because your profile fits, but your current CV does not make a strong case for this role"*).
  - `atsScreenDiagnosis`: Specific `missingKeywords`, `analogousBridges` (e.g. Go/Kafka $\rightarrow$ Java/Flink), and the mandatory verbatim truth guardrail notice (`FR-009`, `US3`):
    > *"Each is on the CV only if it is true of your work; where it is, name it on the line that shows it, because a screen searches the exact word."*
  - `tailoringPunchlist`: At least 2 checkable action cards (`TailoringPunchlistItem`) with pre-drafted headline/summary rewrites citing exclusively verified companies, metrics, and achievements from the candidate's profile and long-term career memories (`FR-011`, `FR-012`, `SC-007`).

### 4. `src/server/agents/job-finder/jobFinderRunner.ts` (Discovery Pipeline Integration)
- Executes the 4-stage autonomous pipeline while respecting candidate lease locks (`acquireLeaseLock`):
  1. **Stage 1 (Top-of-Funnel Job Farming, `FR-001`)**: Queries direct employer ATS adapters (`greenhouseAdapter`, `leverAdapter`, `ashbyAdapter`) for target companies at zero API cost, followed by PII-stripped search-grounded discovery (`googleSearchProvider`, `exaAdapter`) within `DEFAULT_MAX_QUERIES = 20`. Gracefully falls back to search-grounded discovery if direct ATS feeds return zero requisitions.
  2. **Stage 2 (Hygiene & Dealbreakers, `FR-002`–`FR-004`)**: Enforces 30-day freshness (`freshnessFilter.ts`), pre-validates URLs via `checkLinkDisposition` (`<3000ms` per-link timeout, rejecting HTTP 404/410 and soft-404 redirects to generic root careers pages), deduplicates across all lifecycle states (`PENDING_PRESENTATION`, `PRESENTED`, `DISMISSED`, `APPLIED`) using canonical `identityHash`, and runs zero-LLM dealbreaker filtering (`dealbreakerFilter.ts`).
  3. **Stage 3 (Shift-Left Simulation, `FR-005`)**: Runs `simulator.ts` on all surviving listings before Firestore persistence.
  4. **Stage 4 (Yield Accounting & Persistence, `FR-014`)**: `maxYield` strictly caps qualifying listings (`direct_match`, `adjacent_match`, `stretch`). Discovered `mismatch` listings from those iterations are persisted alongside qualifying listings (`user_profiles/{candidateId}/job_listings/{identityHash}`) with `tailoringPunchlist: []` and initialized `simulationProgress: { completedPunchlistIds: [], updatedAt }` without counting toward `maxYield`.

### 5. `src/server/api/routes.jobs.ts` & `jobTrackerService.ts` (Job Pipeline API)
- `GET /api/jobs`: Supports `includeMismatches` (default `true`), `includeArchived` (default `false`), `stage`, and `verdict` query filters; returns `{ jobs, total, totalCount, qualifyingCount, mismatchCount, pendingResimulationCount }`. Includes a read-time normalizer (`normalizeJobListing`) in `getTrackedJobs` so legacy Firestore documents lacking `simulation` return `simulation: undefined` with `needsResimulation: true` (no fabricated verdict, breakdown, or `evaluationMode` derived from `scoringDetails`) and are counted in `pendingResimulationCount` rather than as qualifying, without crashing the Kanban board or drawer.
- `PATCH /api/jobs/:identityHash/punchlist`: Atomically toggles a `punchlistId` in `simulationProgress.completedPunchlistIds` and updates `simulationProgress.updatedAt` without mutating `simulation` (`FR-013`).
- `POST /api/jobs/:identityHash/resimulate`: Fetches latest candidate resume/context, computes `computeCvVersionHash(resumeText)`, re-runs `simulator.ts` for the listing, overwrites `simulation` with updated `cvVersionHash`, and resets `simulationProgress.completedPunchlistIds` to `[]` (`FR-016`).

### 6. `src/client/components/jobs/KanbanCard.tsx` (Redesigned Kanban Card)
- Adheres to Azure Minimalist design tokens (`DESIGN.md`, `FR-015`, `FR-018`).
- Renders company avatar/initial badge, job title, unified metadata triad (`Level · Location · Comp`, showing `"Unlisted"` when salary is omitted), and one-line `boardPlacementReason` preview.
- Displays calibrated verdict pills:
  - `Direct Match` (`direct_match`): Emerald (`bg-emerald-50 text-emerald-700 border-emerald-200`)
  - `Adjacent` (`adjacent_match`): Blue (`bg-blue-50 text-blue-700 border-blue-200`)
  - `Stretch` (`stretch`): Amber (`bg-amber-50 text-amber-700 border-amber-200`)
  - `Mismatch` (`mismatch`): Neutral Slate (`bg-slate-100 text-slate-700 border-slate-200`)
- Clicking the card opens `ApplicationSimulatorDrawer` in `<100ms` with zero loading spinners.

### 7. `src/client/components/jobs/ApplicationSimulatorDrawer.tsx` & `JobsView.tsx` (Simulator Drawer & Board Wiring)
- Mounted in `JobsView.tsx` (replacing `JobDetailDrawer` for simulated listings) and renders pre-computed `job.simulation` in `<100ms` (`SC-006`).
- Displays the **4-step progress stepper** (`FR-016`):
  1. **Hygiene & Dealbreakers**: Freshness pass status, verified URL reachability, location/comp/dealbreaker disposition.
  2. **Role & Depth Scoring**: Calibrated verdict pill with **empathy popover/tooltip** (`verdictRationale` + `boardPlacementReason`), substantive score `0–100`, Role Alignment points (`/50`), and Functional Depth level (`0–4`, `/50`).
  3. **ATS Keyword Screen**: Vulnerability badge (`isVulnerable`), exact `missingKeywords` chips, `analogousBridges` callouts, and the verbatim truth guardrail notice (`US3 Scenario 2`).
  4. **Tailoring Punchlist**: Interactive checkable cards derived by joining `simulation.tailoringPunchlist` with `simulationProgress.completedPunchlistIds`, aggregate `0/N marked done` badge, expandable pre-drafted rewrite copy (`suggestedContent`) with 1-click copy button.
- **Edge Mode Banners**:
  - When `evaluationMode === 'provisional_no_resume'`, displays `Resume Needed` banner and `"Upload CV to Simulate"` CTA.
  - When `evaluationMode === 'heuristic_fallback'` or `needsResimulation === true`, surfaces a prompt to trigger on-demand re-simulation.
- **Interactive Actions**:
  - Checking/unchecking a punchlist item optimistically updates `0/N marked done` and calls `PATCH /api/jobs/:identityHash/punchlist` (`SC-008`).
  - Clicking `"Re-simulate with updated CV"` plays the live 4-step stepper animation while awaiting `POST /api/jobs/:identityHash/resimulate`, overwriting `simulation`, updating `cvVersionHash`, and resetting `completedPunchlistIds` to `[]` (`US5 Scenario 3`).
  - Clicking `"✨ Discuss with Atlas in Chat"` hands off the job and `simulation` payload via `onDiscussWithAtlas` into the LangGraph HITL chat workflow (`FR-017`).

---

## Post-Merge Hardening Port (from PR #189) — `AGY-279`

**Priority**: Execute on follow-up branch `feat/AGY-279-pr189-hardening-port` post-merge of PR #206.

Two low-risk hardening fixes are ported from the parallel `poc/jev-prompt-score` branch (PR #189) into Atlas:

1. **`llm.ts` quota-exhaustion fast-fail** (`T041`): when the upstream Gemini error requests a `retryDelay` >15s and no untried fallback model remains, throw a clear "Quota Exhausted" error immediately rather than retrying against a dead quota. If an untried fallback model is configured, immediately switch to fallback with 200ms reset backoff.
2. **`useJobPipeline` & `JobsView` silent background sync** (`T042`): a `silent?: boolean` option on `updateJob` wired to consumer `src/client/components/views/JobsView.tsx:76` so background unread-badge syncs never raise error alerts/toasts, while user-initiated updates (line 114) retain error alerts.

**Deliberately EXCLUDED from #189** (regressions, do not port): `gemini-3.6-flash` fallback, the 5th `cultural_alignment` rubric, retained `scoringDetails` legacy schema, and the SDK-based Jev client.

**Deferred / Excluded**: Two-signal staleness engine and the "Re-check Links" reverify flow (`link_checker.ts`). Naive string matching against raw HTML produces false positives on client-side rendered ATS portals (Ashby/Workday/Greenhouse), falsely closing active job listings.

---

## Complexity Tracking

| Violation | Why Needed | Simpler Alternative Rejected Because |
|---|---|---|
| None | N/A | Fully complies with all constitutional principles. |
