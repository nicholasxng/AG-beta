# Research & Architecture Decisions: AGY-231 — Shift-Left Application Simulator & Job Matching

**Feature**: `AGY-231-shift-left-application-simulator`  
**Branch**: `AGY-232-jev-resume-matching`  
**JIRA Epic**: [`AGY-231`](https://nicholas-ng.atlassian.net/browse/AGY-231)  
**Date**: 2026-10-14  
**Status**: Approved

## Executive Summary

This document establishes the architecture for incorporating TypeSafe AI Jev ("System 1" structured screening engine) and Gemini 3.8 Flash ("System 2" generative tailoring engine) into Atlas's autonomous job discovery and matching pipeline. Grounded in the TypeSafe AI candidate screening model demonstrated in `console.typesafe.ai/playground`, this architecture operationalizes calibrated multi-primitive diagnostics (`score`, `noul`, and `choice`) to evaluate candidate fit, recognize analogous and transferable skills, compute an objective 0–100 composite match score, persist both qualifying and non-qualifying opportunities, and power the redesigned Artemis Kanban cards and Application Simulator Drawer.

---

## 1. TypeSafe AI Jev Architectural Integration

### 1.1 Screening Model Characteristics & Primitives
As demonstrated in `console.typesafe.ai/playground`, Jev is a high-speed, cost-effective decision engine running at ~60–140ms latency (<150ms p50 / <300ms p95) that takes an arbitrary JSON `state` and evaluates structured `questions` returning typed values with calibrated probabilities:

1. **`type: "score"` (Calibrated Ordinal Scale)**:
   - Evaluates depth or seniority against defined ordinal levels (0 to 4) with concrete, non-overlapping criteria definitions per level.
   - *Atlas Application*: `functional_depth_level` (0–4), mapped to Functional Depth Points (max 50 pts).

2. **`type: "choice"` (Categorical Classification)**:
   - Selects from a closed set of mutually exclusive criteria options, outputting the chosen category and calibrated probability distribution across alternatives.
   - *Atlas Application*: `hiring_manager_defensibility` (`exceptional_direct_hire`, `defensible_adjacent_hire`, `moderate_stretch_hire`, `indefensible_mismatch`), mapped to Role Alignment Points (max 50 pts). Also `bridgeable_gap_type` (`direct_fit_minimal_gap`, `terminology_or_tooling_only`, `domain_or_context_adaptation`, `seniority_or_scope_stretch`, `unbridgeable_deficit`).

3. **`type: "noul"` (Calibrated Truth Probability)**:
   - Evaluates a focused factual question against the state, returning float probabilities for `true` and `false`.
   - *Atlas Application*: `ats_keyword_vulnerability` (evaluates probability of being filtered out by automated keyword screening).

### 1.2 Pipeline Architecture: Dual-Engine Orchestration
To optimize speed, cost, and narrative quality:
- **System 1: Jev (`@typesafe-ai/sdk`)**: Fast Screening Engine (<150ms p50 / <300ms p95, <1500ms hard timeout). Evaluates qualification, analogous skill equivalencies, assigns defensibility tiers, functional depth, and ATS screen vulnerability.
- **System 2: Gemini 3.8 Flash (`@google/genai`)**: Generative Tailoring Engine. Runs with bounded concurrency (`maxConcurrency = 5` via `Promise.allSettled`, <3000ms p95 batch) exclusively on qualifying listings (`direct_match`, `adjacent_match`, `stretch`) to synthesize:
  - `boardPlacementReason` ("Put on your board because...")
  - Specific ATS screen keyword alerts
  - Tailoring Punchlist with pre-drafted headline and summary rewrites grounded strictly in candidate memories.

```text
  [Discovered Job Listing] + [Candidate Context Snapshot]
                             │
                             ├───────────────────────────────────────┐
                             │                                       │
                             ▼                                       ▼
                  ┌──────────────────────┐               ┌──────────────────────┐
                  │ System 1: Jev Engine │               │ System 2: Gemini 3.8 │
                  │  (TypeSafe AI SDK)   │               │   (GenAI SDK / LLM)  │
                  └──────────┬───────────┘               └──────────┬───────────┘
                             │                                       │
                    [Multi-Primitive]                       [Generative Tailoring]
                    - Defensibility                         - Board Placement Reason
                    - Functional Depth                      - Specific ATS Missing Words
                    - ATS Vulnerability                     - Tailoring Punchlist Cards
                    - Substantive 0-100 Score               (Gated: Qualifying Only)
                             │                                       │
                             └───────────────────┬───────────────────┘
                                                 │
                                                 ▼
                                     ┌───────────────────────┐
                                     │ ApplicationSimulation │
                                     │  (Immutable Payload)  │
                                     └───────────┬───────────┘
                                                 │
                                                 ▼
                                     ┌───────────────────────┐
                                     │  Firestore Collection │
                                     │ user_profiles/{uid}/  │
                                     │  job_listings/{hash}  │
                                     └───────────────────────┘
```

---

## 2. Research Decisions & Alternatives Considered

### Decision 1: Thin Client Interface for TypeSafe AI Jev (`https://api.typesafe.ai/v1/systemone` via `@typesafe-ai/sdk`)
- **Decision**: Implement a typed client wrapper (`TypeSafeClient`, `JevEvaluator`) in `src/server/lib/jev/typesafeClient.ts` backed by `@typesafe-ai/sdk` (`^0.6.0`, `baseURL: 'https://api.typesafe.ai'`, endpoint `https://api.typesafe.ai/v1/systemone`, authenticated via `JEV_API_KEY` primary secret with `1500ms` default timeout), paired with `createStubJevEvaluator` for offline testing and `npm run smoke:jev` for live verification.
- **Rationale**: Uses the official `@typesafe-ai/sdk` for `/v1/systemone` routing, header management, and timeout handling while encapsulating response validation and fail-closed error classification (`400`/`401`/`403`/`404`/`422`) behind `JevEvaluator`. Unit and integration tests use `StubJevEvaluator` pre-seeded with `SC-005` golden fixtures, while `scripts/smoke-jev.ts` verifies live calls against `https://api.typesafe.ai/v1/systemone`.
- **Alternatives Considered**:
  - *Hand-rolled raw `fetch` to `/systemone`*: Missed the `/v1` prefix (`404`) and caused drift from the official SDK contract (fixed in `AGY-294`).
  - *Inlining raw SDK calls inside `jobFinderRunner.ts`*: Tight coupling makes offline unit testing and mocking brittle.

### Decision 2: Standardized Latency SLAs & System 2 Concurrency Budgets
- **Decision**: Standardize System 1 Jev screening latency to `<150ms p50 / <300ms p95 (<1500ms hard timeout)` per listing. System 2 tailoring (Gemini 3.8 Flash) executes with bounded concurrency (`maxConcurrency = 5` via `Promise.allSettled`) and completes within `<3000ms p95` per batch.
- **Rationale**: Prevents search discovery from stalling. Bounding Gemini concurrency to 5 prevents rate limiting while maintaining low batch latency.
- **Alternatives Considered**:
  - *Unbounded `Promise.all`*: Triggers Gemini 429 rate limit spikes during large candidate yields.
  - *Sequential processing*: Results in discovery timeouts (>15s) when processing 10+ jobs.

### Decision 3: Gated System 2 Generative Tailoring on Qualifying Verdicts Only
- **Decision**: Only qualifying listings (`direct_match`, `adjacent_match`, `stretch`) enter System 2 tailoring. Roles classified as `mismatch` (`indefensible_mismatch` or substantive score `< 45`) skip System 2 entirely; their `boardPlacementReason` is populated deterministically from System 1 Jev diagnostics and their `tailoringPunchlist` is set to `[]`.
- **Rationale**: Saves LLM tokens, reduces latency by 60%, and avoids producing punchlists or tailored resumes for jobs the candidate should not pursue.
- **Alternatives Considered**:
  - *Running System 2 on all listings*: Generates confusing advice on mismatch roles and wastes compute.

### Decision 4: 0–100 Substantive Composite Score & Calibrated Verdict Tiering
- **Decision**: Synthesize the 0–100 score strictly from substantive dimensions:
  $$\text{SubstantiveScore} = \text{RoleAlignmentPoints} + \text{FunctionalDepthPoints}$$
  Where:
  - `hiring_manager_defensibility`:
    - `exceptional_direct_hire`: 50 points
    - `defensible_adjacent_hire`: 35 points
    - `moderate_stretch_hire`: 20 points
    - `indefensible_mismatch`: 0 points
  - `functional_depth_level` (Level 0–4):
    $$\text{FunctionalDepthPoints} = \text{round}\left(\frac{\text{depth}}{4.0} \times 50\right)$$
  - **Calibrated Verdict Determination (`verdict`)**:
    - `direct_match`: `hiring_manager_defensibility === 'exceptional_direct_hire'` AND `substantiveScore >= 75` (depth $\ge 2$).
    - `adjacent_match`: (`hiring_manager_defensibility === 'defensible_adjacent_hire'` AND `substantiveScore >= 60`) OR (`hiring_manager_defensibility === 'exceptional_direct_hire'` AND `substantiveScore >= 60 && substantiveScore < 75`).
    - `stretch`: (`hiring_manager_defensibility === 'moderate_stretch_hire'` AND `substantiveScore >= 45`, i.e., depth $\ge 2$) OR (`hiring_manager_defensibility === 'defensible_adjacent_hire'` AND `substantiveScore >= 45 && substantiveScore < 60`).
    - `mismatch`: `hiring_manager_defensibility === 'indefensible_mismatch'` OR `substantiveScore < 45`.
  - Logistical attributes (location, salary) act as hard dealbreaker pre-filters or neutral indicators (`compensationStatus: 'neutral'` when salary is unlisted), not score penalties.
- **Rationale**:
  - A direct domain leader (e.g. Nurse Manager fixture: `exceptional_direct_hire` + Level 3/4) earns $50 + 38\text{–}50 = 88\text{–}100$ points (`direct_match`).
  - An adjacent candidate (e.g. Industrial Trades fixture or Go backend engineer applying to a Java/Flink role: `defensible_adjacent_hire` + Level 3/4) earns $35 + 38\text{–}50 = 73\text{–}85$ points (`adjacent_match`).
  - A candidate with matching career profile preferences whose CV lacks explicit domain keywords/scope (e.g. Crusoe Staff TPM fixture: `moderate_stretch_hire` + Level 2/3) earns $20 + 25\text{–}38 = 45\text{–}58$ points (`stretch`) and receives System 2 empathetic rationale and tailoring punchlist.
- **Alternatives Considered**:
  - *Flat `< 60` cutoff for `mismatch`*: Misclassifies `moderate_stretch_hire` roles at Level 2 ($45$) and Level 3 ($58$) as `mismatch`, skipping System 2 tailoring and violating the `stretch` user story.
  - *Weighted average across all dimensions*: Missing salary info unfairly depresses the match score.

### Decision 5: Phased Replacement of `scoringDetails` with `simulation` & Legacy Read Fallback
- **Decision**: Adopt `simulation: ApplicationSimulation` as the canonical scoring and diagnostic payload on `DiscoveredJobListing` and `JobContextPayload`. Keep `scoringDetails` as an `.optional()` `@deprecated` field during Phases 2–7 so `tsc --noEmit` passes at every phase checkpoint, then remove `scoringDetails` completely in Phase 8 (`T039`). In `getTrackedJobs` (`src/server/api/jobTrackerService.ts`), normalize legacy Firestore documents lacking `simulation` by synthesizing a fallback `ApplicationSimulation` with `needsResimulation: true` and `evaluationMode: 'heuristic_fallback'`.
- **Rationale**: Prevents intermediate type-check breakages across 19 existing files during phased implementation and protects the UI against crashing on pre-existing Firestore job documents from earlier discovery runs.
- **Alternatives Considered**:
  - *Hard-deleting `scoringDetails` in `T004`*: Breaks `npm run lint` across 19 files until Phase 8 completes.
  - *Permanent dual schemas*: Creates long-term technical debt and synchronization overhead.

### Decision 6: Single Source of Truth for Punchlist Completion State
- **Decision**: `tailoringPunchlist` items inside `ApplicationSimulation` are immutable (no `completed: boolean`). UI completion state is tracked exclusively in `DiscoveredJobListing.simulationProgress.completedPunchlistIds: string[]`. Artemis derives the `0/N marked done` progress counter by joining the arrays. Toggle actions execute Firestore partial field updates (`PATCH /api/jobs/:identityHash/punchlist`). Re-simulating with updated CV (`POST /api/jobs/:identityHash/resimulate`) overwrites `simulation`, updates `cvVersionHash`, and resets `completedPunchlistIds: []`.
- **Rationale**: Preserves simulation immutability, prevents cache invalidation bugs, and isolates user task state.
- **Alternatives Considered**:
  - *Mutating `completed: boolean` on each punchlist card in Firestore*: Overwrites the LLM-generated simulation snapshot and requires expensive deep document updates.

### Decision 7: Reachability Link Verification & Soft-404 Dispositions
- **Decision**: Enforce a <3000ms per-link timeout via `linkChecker` (`src/server/lib/link_checker.ts`), rejecting hard HTTP errors (404/410) and soft-404 redirects (301/302 to generic root careers pages).
- **Rationale**: Ensures candidates never encounter dead or misleading links on their board.

### Decision 8: Yield Accounting for Mismatch Persistence
- **Decision**: `maxYield` strictly caps qualifying listings (`direct_match`, `adjacent_match`, `stretch`). Discovered `mismatch` roles from those iterations are persisted to Firestore with `tailoringPunchlist: []` for candidate transparency without counting toward the target yield.
- **Rationale**: Guarantees the candidate receives their desired volume of viable opportunities while fulfilling the transparency requirement to see rejected roles.

### Decision 9: Graceful Degradation via `SimulationEvaluationMode`
- **Decision**: Track evaluation fidelity explicitly in `simulation.evaluationMode`:
  - `'full_jev'`: Normal execution with uploaded resume and complete job description ($\ge 200$ words).
  - `'partial_thin_jd'`: Job description has $< 200$ words; Jev evaluates based on title, company, and seniority level without failing the pipeline.
  - `'provisional_no_resume'`: Candidate has not uploaded a resume PDF (`Resume Needed`); simulator uses search brief and career memories for provisional tiering, sets `needsResimulation: true`, and `ApplicationSimulatorDrawer` displays an "Upload CV to Simulate" CTA.
  - `'heuristic_fallback'`: Jev exceeds the 1500ms hard timeout or network fails; simulator falls back to deterministic heuristic keyword scoring, logs diagnostic telemetry, and sets `needsResimulation: true` so the drawer can prompt on-demand re-simulation.
- **Rationale**: Prevents pipeline halts on imperfect upstream inputs or transient network timeouts while keeping the user informed in the UI.
