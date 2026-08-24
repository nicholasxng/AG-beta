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
   [ ] AGY-150: Direct ATS (Greenhouse/Lever/Ashby) & Google Search Adapters (T031-T034, T036-T039)
          │
          └─► [ ] AGY-151: 30-Day Freshness Filter, Provenance & Link Pre-Validation (T035, T040-T041)
                 │
                 ▼
[ Phase 7: User Story 5 (Adaptive Context, Dealbreakers & PII) — AGY-138 ]
   [ ] AGY-152: Deterministic Zero-LLM Dealbreaker Pre-Filter Gate (T042, T045)
   [ ] AGY-153: Outbound Search Query PII Pre-Flight Assertion Validator (T044, T046)
          │
          └─► [ ] AGY-154: Proportional Renormalization Engine & Runner Integration (T043, T047-T048)
                 │
                 ▼
[ Phase 8: Polish, Automated Drift Pins & E2E Validation — AGY-139 ]
   [ ] AGY-155: Developer CLI Smoke Verification Script (T049, T058)
   [ ] AGY-156: Automated Architectural Drift Pins 1-7 (T050-T056)
   [ ] AGY-157: Full Lint & Test Quality Gate Verification (T057)

========================================================================================
                               ▼ READY FOR EXECUTION ▼
========================================================================================
```
