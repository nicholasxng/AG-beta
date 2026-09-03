# Complete Project Dependency Chart (Feature 008 / AGY-132)

```text
========================================================================================
             EPIC: AGY-132 — Atlas Background Job Finder Agent (Feature 008)
========================================================================================

[ Phase 1: Setup (Shared Infrastructure) — AGY-133 ]
   [X] AGY-140: Define Shared Types, Config Knobs & MSW Golden Fixtures (T001-T006)
          │
          ▼
[ Phase 2: Foundational (Agent Kit & Link Checker) — AGY-133 ]
   [X] AGY-141: Implement Reusable Agent Kit, Lease Lock & Additive Logger (T007-T013)
   [X] AGY-142: Extend Link Checker Taxonomy & Challenge Detection (T014-T015)
          │
          ├─────────────────────────────────────────┐
          ▼                                         ▼
[ Phase 3: User Story 1 (Discovery Runner MVP) — AGY-134 ]
   [X] AGY-143: Candidate Context Snapshot Hydration & Integration Test Suite (T016-T018)
          │
          └─► [X] AGY-144: Core Discovery Agentic Loop Runner Implementation (T019)
                 │
                 └─► [X] AGY-145: HTTP Discovery Route & In-Process Triggers (T020-T021)
                        │
                        ▼
[ Phase 4: User Story 2 (Canonical Identity & Deduplication) — AGY-135 ]
   [X] AGY-146: Lexical Normalization, Abbreviation Expansion & Seniority Hashing (T022, T024)
          │
          └─► [X] AGY-147: Firestore Cross-Lifecycle Deduplication & Runner Integration (T023, T025-T026)
                 │
                 ▼
[ Phase 5: User Story 3 (Evidentiary Match Rationale & Scoring) — AGY-136 ]
   [X] AGY-148: Batched Scoring Prompts & Structured Zod Output Schemas (T027-T028)
          │
          └─► [X] AGY-149: Single-Call Batched LLM Scoring Engine & Evidence Linking (T029-T030)
                 │
                 ▼
[ Phase 6: User Story 4 (Dual-Channel Discovery & Link Validation) — AGY-137 ]
   [X] AGY-150: Direct ATS (Greenhouse/Lever/Ashby) & Google Search Adapters (T031-T034, T036-T039)
          │
          └─► [X] AGY-151: 30-Day Freshness Filter, Provenance & Link Pre-Validation (T035, T040-T041)
                 │
                 ▼
[ Phase 7: User Story 5 (Adaptive Context, Dealbreakers & PII) — AGY-138 ]
   [X] AGY-152: Deterministic Zero-LLM Dealbreaker Pre-Filter Gate (T042, T045)
   [X] AGY-153: Outbound Search Query PII Pre-Flight Assertion Validator (T044, T046)
          │
          └─► [X] AGY-154: Proportional Renormalization Engine & Runner Integration (T043, T047-T048)
                 │
                 ▼
[ Phase 8: Polish, Automated Drift Pins & E2E Validation — AGY-139 ]
   [X] AGY-155: Developer CLI Smoke Verification Script (T049, T058)
   [X] AGY-156: Automated Architectural Drift Pins 1-7 (T050-T056)
   [X] AGY-157: Full Lint & Test Quality Gate Verification (T057)
          │
          ▼
[ Phase 9: Convergence Remediation & Multi-Candidate Sweep — AGY-132 / AGY-184 ]
   [X] T059: Environment-Gated Stub Elimination (Zero Synthetic Records in Prod)
   [X] T060: Bounded Multi-Step Agentic Discovery Loop & Telemetry Trace
   [X] T061: Dual-Channel Request Budgets & Provider Circuit Breaker
   [X] T062: SDK Wire Plumbing: tools: [{ type: 'google_search' }] Request Contract
   [X] T063: Part A: Robust Grounded Markdown & Plain-URL Prose Extractor
   [X] T064: Part B: MALFORMED_FUNCTION_CALL & Empty-Text Tool Execution Retry
   [X] T065: { googleSearch: {} } Tool Contract, Additive callLLMWithResponse & Dual API Keys
   [X] T066: Narrative & LevelFloor Fallback Role Extraction in Context Hydration
   [X] T067: Candidate Pre-Ranking & Evidentiary Sub-Batched Scoring (No ?? 15)
   [X] T068: Structured Job Blocks & 4-Tier Search Grounding Parser
   [X] T069: Careers Landing Page & Aggregator URL Guards in Link Checker
   [X] T070: Cross-Channel Deduplication & Location Segment Inversion Normalization
   [X] T071: Test Suite Mock Isolation (clearMockStore) & Repo Artifact Hygiene
   [X] T072: Multi-Candidate Account Sweep for Scheduled Job Discovery (AGY-184)
          │
          ▼
[ Phase 10: Exa Neural ATS Discovery & Market Intelligence — AGY-137 / AGY-185–AGY-191 ]
   [X] T073: Extend DiscoveredJobListing Schema with Market Context & Advisor Take (AGY-185)
   [X] T074: Implement ExaAdapter Neural ATS Search with Golden Fixture & MSW Tests (AGY-186)
          │
          └─► [X] T075: Wire ExaAdapter in JobFinderRunner with Google Search Fallback (AGY-187)
          │
   [X] T076: Update Batched Scoring Prompt & Engine for Market Context & Advisor Take (AGY-188)
          │
          ├─────────────────────────────────────────┐
          ▼                                         ▼
   [X] T077: Update KanbanCard & Drawer UI     [X] T078: Implement Standalone Live CLI
             for Market Context (AGY-189)                Smoke Script (AGY-190)
          │                                         │
          └────────────────────┬────────────────────┘
                               ▼
   [X] T079: Full Regression Quality Gate & Drift Pin Verification (AGY-191)
          │
          ▼
[ Phase 11: Defect Remediation (Dev Boot Scheduler Sweep & Hydration Gate) — AGY-192 ]
   [X] T080: Disable Immediate Boot Sweep in Dev / Watch Mode (scheduler.ts)
   [X] T081: Add Hydration & Connecting Loading State to Action Buttons (JobsView.tsx)
          │
          ▼
[ Phase 12: Cost Optimization (Exa Result Capping & Query Throttling) — AGY-193 ]
   [X] T082: Cap Exa numResults to 10 (Base Tier) (exaAdapter.ts)
   [X] T083: Restrict Exa Neural Query to Iteration 1 (jobFinderRunner.ts)

========================================================================================
                               ▼ ALL PHASES COMPLETE ▼
========================================================================================
```

