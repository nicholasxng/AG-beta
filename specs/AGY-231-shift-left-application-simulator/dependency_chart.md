# Complete Project Dependency Chart (AGY-231 / AGY-232-jev-resume-matching)

```text
=======================================================================================================================
       EPIC: AGY-231 — Shift-Left Application Simulator & Top-of-Funnel Job Farming (Jev + Artemis)
=======================================================================================================================

[ Phase 1: Setup (Shared Infrastructure) — AGY-232 / AGY-239–AGY-241 ] (Completed)
   [X] T001 [AGY-239]: Configure TypeSafe AI Jev env defaults & timeout constants (src/server/config/env.ts)
          │
          ├─► [X] T002 [AGY-240] [P]: Scaffold Jev library directory & barrel exports (src/server/lib/jev/index.ts)
          │
          └─► [X] T003 [AGY-241] [P]: Document JEV_API_KEY & JEV_MODEL in .env.example
                 │
                 ▼
[ Phase 2: Foundational (Core Schemas, Jev Rubrics & Thin Client Wrapper) — AGY-232 / AGY-242–AGY-248 ] (Completed)
   [X] T004 [AGY-242]: Define ApplicationSimulationSchema, SimulationProgressSchema, DiscoveredJobListingSchema & JobContextPayloadSchema (keeping scoringDetails optional until T039) (src/shared/types.ts)
          │
          ├─► [X] T005 [AGY-243] [P]: Unit tests for simulation & job listing Zod schemas (src/shared/types.test.ts)
          │
          ├─► [X] T006 [AGY-244] [P]: Re-export simulation types & Azure Minimalist verdict badge tokens (src/client/types/jobs.ts)
          │
          ├─► [X] T007 [AGY-245] [P]: Implement 4 universal Jev System 1 screening rubrics (src/server/lib/jev/rubrics.ts)
          │      │
          │      └─► [X] T008 [AGY-246]: Unit tests for createTypeSafeClient, 1500ms timeout & SC-005 golden fixtures (src/server/lib/jev/typesafeClient.test.ts)
          │             │
          │             └─► [X] T009 [AGY-247]: Implement TypeSafeClient (@typesafe-ai/sdk to https://api.typesafe.ai/v1/systemone), JevEvaluator & StubJevEvaluator with SC-005 golden fixtures (src/server/lib/jev/typesafeClient.ts)
          │
          └─► [X] T010 [AGY-248] [P]: Update mock tracked job fixtures with canonical simulation & simulationProgress payloads (src/client/mocks/jobMocks.ts)
                 │
                 ├────────────────────────────────────────────────────────────────────┐
                 ▼                                                                    ▼
[ Phase 3: User Story 1 — Top-of-Funnel Job Farming (P1 🎯 MVP) — AGY-233 ] (Completed)   [ Phase 4: User Story 2 — Shift-Left Application Simulation (P1) — AGY-234 ] (Completed)
   [X] T011 [AGY-249] [P] [US1]: Unit tests for <3000ms timeout & soft-404 rejection   [X] T017 [AGY-255] [P] [US2]: Unit tests for 0-100 scoring, SC-005 verdicts & edge modes
                       (src/server/lib/link_checker.test.ts)                                          (src/server/agents/job-finder/simulator.test.ts)
   [X] T012 [AGY-250] [P] [US1]: Integration tests for multi-channel farming & gates  [X] T018 [AGY-256] [P] [US2]: Unit tests for tailoringAgent (maxConcurrency=5, <3000ms p95)
                       (src/server/agents/job-finder/jobFinderRunner.test.ts)                         (src/server/agents/job-finder/tailoringAgent.test.ts)
          │                                                                              │
          ├─► [X] T013 [AGY-251] [P] [US1]: Enforce <3000ms timeout & soft-404 redirect  └─► [X] T019 [AGY-257] [US2]: Implement tailoringAgent with gemini-3.8-flash /
          │                       guard (src/server/lib/link_checker.ts)                                     gemini-3.7-flash & bounded concurrency = 5
          │                                                                                                  (src/server/agents/job-finder/tailoringAgent.ts)
          │                                                                                                  │
          ├─► [X] T014 [AGY-252] [P] [US1]: Refine 30-day freshness & cross-lifecycle                     │
          │                       canonical identityHash deduplication                          └─► [X] T020 [AGY-258] [US2]: Implement simulator.ts (computeCvVersionHash + Jev System 1 +
          │                       (freshnessFilter.ts, deduplication.ts)                                            gated System 2 + edge evaluation modes)
          │                                                                                                         (src/server/agents/job-finder/simulator.ts)
          ├─► [X] T015 [AGY-253] [P] [US1]: Ensure zero-LLM dealbreaker pre-filtering                                                │
          │                       (src/server/agents/job-finder/dealbreakerFilter.ts)                                      │
          │                                                                                                                │
          └─► [X] T016 [AGY-254] [US1]: Orchestrate Direct ATS (Greenhouse/Lever/Ashby) +                                  │
                              Search Grounding & Exa within 20-query cap                                                   │
                              (src/server/agents/job-finder/jobFinderRunner.ts)                                            │
                                     │                                                                                     │
                                     └──────────────────────────────────────────┬──────────────────────────────────────────┘
                                                                                ▼
                                     [X] T021 [AGY-259] [US2]: Integrate shift-left simulator into runJobDiscovery with mismatch yield accounting
                                                     & Firestore persistence (src/server/agents/job-finder/jobFinderRunner.ts)
                                                                                │
                 ┌──────────────────────────────────────────────────────────────┴───────────────────────────────┐
                 ▼                                                                                              ▼
[ Phase 5: User Story 3 — ATS Keyword Screen Diagnosis (P2) — AGY-235 ] (Completed)   [ Phase 6: User Story 4 — Interactive Tailoring Punchlist (P3) — AGY-236 ] (Completed)
   [X] T022 [AGY-260] [P] [US3]: Unit tests for noul ATS vulnerability, missingKeywords     [X] T025 [AGY-263] [P] [US4]: Unit tests for >=2 verified-fact punchlist cards
                       & verbatim guardrail notice (simulator.test.ts,                                (src/server/agents/job-finder/tailoringAgent.test.ts)
                       tailoringAgent.test.ts)
          │                                                                       [X] T026 [AGY-264] [P] [US4]: Unit & route tests for togglePunchlistItem &
          └─► [X] T023 [AGY-261] [P] [US3]: Update System 2 prompts & Zod schema for                            PATCH /api/jobs/:identityHash/punchlist
                                  missingKeywords & analogousBridges                                  (jobTrackerService.test.ts, routes.jobs.test.ts)
                                  (src/server/agents/job-finder/prompts.ts)                        │
                        │                                                                ├─► [X] T027 [AGY-265] [US4]: Implement verified-fact tailoringPunchlist
                        └─► [X] T024 [AGY-262] [US3]: Synthesize atsScreenDiagnosis with │                   generation (tailoringAgent.ts, prompts.ts)
                                            verbatim truth guardrail notice              │
                                            (tailoringAgent.ts, simulator.ts)            └─► [X] T028 [AGY-266] [US4]: Implement togglePunchlistItem partial Firestore
                                                   │                                                         update & legacy simulation read fallback (src/server/api/jobTrackerService.ts)
                                                   │                                                │
                                                   │                                                └─► [X] T029 [AGY-267] [US4]: Expose PATCH /:identityHash/punchlist &
                                                   │                                                                    update GET /api/jobs filters/counts
                                                   │                                                                    (src/server/api/routes.jobs.ts)
                                                   │                                                       │
                                                   └───────────────────────────┬───────────────────────────┘
                                                                               ▼
[ Phase 7: User Story 5 — Redesigned Artemis Kanban Cards & Application Simulator Drawer (P4) — AGY-237 ] (Completed)
   [X] T030 [AGY-268] [P] [US5]: Unit & route tests for POST /api/jobs/:identityHash/resimulate (jobTrackerService.test.ts, routes.jobs.test.ts)
   [X] T031 [AGY-269] [P] [US5]: Component tests for redesigned KanbanCard & verdict pills (src/client/components/jobs/KanbanCard.test.tsx)
   [X] T032 [AGY-270] [P] [US5]: Component tests for ApplicationSimulatorDrawer (<100ms render, 4-step stepper, punchlist, re-simulate)
                       (src/client/components/jobs/ApplicationSimulatorDrawer.test.tsx)
          │
          ├─► [X] T033 [AGY-271] [US5]: Implement resimulateJobListing & POST /api/jobs/:identityHash/resimulate
          │                   (jobTrackerService.ts, routes.jobs.ts)
          │      │
          │      └─► [X] T034 [AGY-272] [P] [US5]: Add toggleJobPunchlistApi & resimulateTrackedJobApi (src/client/lib/apiClient.ts)
          │                              and extend useJobPipeline hook (src/client/hooks/useJobPipeline.ts)
          │
          ├─► [X] T035 [AGY-273] [P] [US5]: Redesign KanbanCard.tsx & KanbanColumn.tsx with Azure Minimalist verdict pills & triad
          │                       (src/client/components/jobs/KanbanCard.tsx, KanbanColumn.tsx)
          │
          └─► [X] T036 [AGY-274] [US5]: Implement ApplicationSimulatorDrawer.tsx (<100ms render, 4-step stepper, empathy popover,
                              ATS guardrail, 0/N punchlist, live re-simulate animation, Upload CV CTA, Chat CTA)
                              (src/client/components/jobs/ApplicationSimulatorDrawer.tsx)
                 │
                 └─► [X] T037 [AGY-275] [US5]: Wire ApplicationSimulatorDrawer & verdict filters into JobsView.tsx, and update
                                     end-to-end LangGraph JobContextPayload handoff across AppShell.tsx,
                                     ChatMessageItem.tsx, and AccountPartner.ts
                        │
                        ▼
[ Phase 8: Polish & Cross-Cutting Concerns — AGY-238 ] (Completed)
   [X] T038 [AGY-276] [P]: Write Playwright E2E suite for Kanban pills, <100ms Drawer, 4-step stepper, punchlist & chat handoff
                 (e2e/artemisSimulator.spec.ts)
   [X] T039 [AGY-277] [P]: Remove deprecated scoringDetails from shared/types.ts & migrate remaining references across feedbackDistiller.ts,
                 jobTrackerService.test.ts, scoringEngine.ts, JobDetailDrawer.tsx, CandidateBackgroundFitCard.tsx & ArchiveJobModal.test.tsx
          │
          ├─► [X] T040a [AGY-278]: Execute deterministic verification suite (npm run lint, npm test [10/10 passes], E2E artemisSimulator [5/5 passes], npm run build)
          │
          └─► [ ] T040b [AGY-278]: Prompt evaluation suite on live Gemini model upon provider quota reset (FU-4 / FU-5)
                 │
                 ▼
[ Phase 9: Post-Merge Hardening Port (from PR #189) — AGY-279 ] (Completed)
   [X] T041 [AGY-280] [P]: Port llm.ts quota-exhaustion fast-fail (throw immediately when retryDelay >15s and no untried fallback remains)
            (src/server/lib/llm.ts + llm.test.ts)   [Independent]
   [X] T042 [AGY-281] [P]: Port useJobPipeline silent updates + JobsView:76 background badge sync consumer
            (src/client/hooks/useJobPipeline.ts + useJobPipeline.test.ts + JobsView.tsx + JobsView.test.tsx)   [Independent]
   (Deferred / Excluded: two-signal staleness engine [SPA hydration false-positive risk on Ashby/Workday/Greenhouse] + "Re-check Links" reverify flow + zero-yield messaging)
                 │
                 ▼
[ Phase 11: Live Jev Service Integration & Hardening — AGY-294 ] (Completed)
   ├─► [X] T046 [AGY-294] [P]: Primary JEV_API_KEY & apiKeySource provenance (src/server/config/env.ts + env.test.ts + .env.example)
   ├─► [X] T047 [AGY-294] [P]: Official @typesafe-ai/sdk (^0.6.0) client to https://api.typesafe.ai/v1/systemone (src/server/lib/jev/typesafeClient.ts + typesafeClient.test.ts)
   ├─► [X] T048 [AGY-294] [P]: Export runSystem1Screening, timeoutMs plumbing & fail-closed 4xx/auth/schema blast radius (src/server/agents/job-finder/simulator.ts + simulator.test.ts + jobFinderRunner.test.ts)
   ├─► [X] T049 [AGY-294] [P]: Restore JEV_API_KEY in cloudbuild.yaml, terraform/cloudrun.tf & terraform/secrets.tf
   ├─► [X] T050 [AGY-294] [P]: Live smoke script scripts/smoke-jev.ts (npm run smoke:jev) & recurring .github/workflows/smoke-jev.yml
   ├─► [X] T051 [AGY-294] [P]: Synchronize spec, contract, plan, research, quickstart & dependency chart artifacts
   └─► [X] T052 [AGY-294]: Full verification gate (npm run lint, npm run build, npm test across all 117 files, npm run smoke:jev)

=======================================================================================================================
                                     ▼ ALL PHASES COMPLETE (PHASES 1–11) ▼
=======================================================================================================================
```

---

## Component Data Flow & Dual-Engine Architecture (ASCII)

```text
[ Stage 1: Top-of-Funnel Job Farming (DEFAULT_MAX_QUERIES = 20) ]
   ├── Direct Employer ATS Adapters (Greenhouse, Lever, Ashby — Zero API Cost)
   └── PII-Stripped Search-Grounded Discovery (Google Search Grounding, Exa)
          │
          ▼
[ Stage 2: Deterministic Pre-Filtering & Hygiene Gate ]
   ├── 30-Day Freshness Filter (freshnessFilter.ts)
   ├── Link Disposition & Soft-404 Check (<3000ms timeout, reject 404/410 & root /careers redirects)
   ├── Cross-Lifecycle Canonical Deduplication (PENDING_PRESENTATION, PRESENTED, DISMISSED, APPLIED)
   └── Deterministic Zero-LLM Dealbreaker Filter (Location, Comp Floor, Blacklists)
          │
          ▼
[ Stage 3: Shift-Left Application Simulator (simulator.ts) ]
   ├── System 1: TypeSafe AI Jev (typesafeClient.ts, <150ms p50 / <300ms p95, <1500ms timeout)
   │      ├── hiring_manager_defensibility (0, 20, 35, 50 pts)
   │      ├── functional_depth_level (Level 0–4 -> 0, 13, 25, 38, 50 pts)
   │      ├── ats_keyword_vulnerability (noul probability)
   │      ├── bridgeable_gap_type
   │      └── Calibrated Verdict: direct_match (>=75) | adjacent_match (>=60) | stretch (>=45, depth >=2) | mismatch (<45)
   │
   ├── [Qualifying: direct_match | adjacent_match | stretch] (Counts toward maxYield)
   │      └──► System 2: Gemini 3.8 Flash (tailoringAgent.ts, maxConcurrency = 5, <3000ms p95)
   │              ├── Empathetic boardPlacementReason ("Put on your board because...")
   │              ├── atsScreenDiagnosis (missingKeywords, analogousBridges, verbatim truth guardrail)
   │              └── tailoringPunchlist (>=2 verified-fact cards with suggestedContent rewrites)
   │
   └── [Non-Qualifying: mismatch] (Excluded from maxYield)
          └──► Deterministic boardPlacementReason + tailoringPunchlist: []
          │
          ▼
[ Stage 4: Cloud Firestore & Artemis Presentation ]
   ├── Firestore: user_profiles/{uid}/job_listings/{identityHash}
   │      ├── simulation: ApplicationSimulation (Immutable)
   │      └── simulationProgress: { completedPunchlistIds: string[], updatedAt: string } (Mutable via PATCH)
   ├── KanbanCard.tsx (Azure Minimalist Verdict Pills: Direct Match, Adjacent, Stretch, Mismatch)
   ├── ApplicationSimulatorDrawer.tsx (<100ms render, 4-Step Stepper, 0/N Punchlist, On-Demand Re-simulate)
   └── "✨ Discuss with Atlas in Chat" -> AppShell.tsx -> AccountPartner.ts (<ACTIVE_JOB_CONTEXT>)
```
