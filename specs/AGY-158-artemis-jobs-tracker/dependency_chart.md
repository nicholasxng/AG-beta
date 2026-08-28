# Complete Project Dependency Chart (Feature 009 / AGY-158)

```text
========================================================================================
       EPIC: AGY-158 — Artemis Job Application Tracker & Pipeline Integration (Feature 009)
========================================================================================

[ Phase 1: Setup (Shared Infrastructure) — AGY-159 ]
   [ ] AGY-165: Shared Types, Domain Models & Vitest Mocks (T001-T003)
          │
          ▼
[ Phase 2: Foundational (Server Persistence & REST Endpoints) — AGY-159 ]
   [ ] AGY-166: Firestore Admin Persistence Service & Unit Tests (T004-T005)
          │
          └─► [ ] AGY-167: Job Pipeline REST Endpoints & Route Integration Tests (T006-T007)
                 │
                 ├─────────────────────────────────────────┐
                 ▼                                         ▼
[ Phase 3: User Story 1 (Visual Pipeline Management MVP) — AGY-160 ]
   [ ] AGY-168: useJobPipeline Hook Implementation & Unit Tests (T008-T009)
   [ ] AGY-169: Kanban Card Badges & Unread/Aging Indicators (T010)
          │
          └─► [ ] AGY-170: JobsView Live Hook Hydration & Component Tests (T011-T012)
                 │
                 ├─────────────────────────────────────────┐
                 ▼                                         ▼
[ Phase 4: User Story 2 (AI Fit & Background Comparison) — AGY-161 ]
   [ ] AGY-171: JobDetailDrawer Component Test Suite (T013)
          │
          ├─► [ ] AGY-172: Candidate Background Comparison & Auto-Saving Notes (T014)
          └─► [ ] AGY-173: Interactive Checklist & Interview Loop Scheduler (T015)
                 │
                 ▼
[ Phase 5: User Story 3 (Atlas Copilot Context Injection) — AGY-162 ]
   [ ] AGY-174: Atlas Copilot JobContext Turn State & Test Suite (T016-T017)
          │
          └─► [ ] AGY-175: POST /api/chat jobContext Validation & Client Handoff (T018-T019)
                 │
                 ▼
[ Phase 6: User Story 4 (Dealbreaker Memory Archiving) — AGY-163 ]
   [ ] AGY-176: Dealbreaker Feedback Distiller Service & Tests (T020-T021)
          │
          └─► [ ] AGY-177: Archive Service Integration & Modal UI Feedback Wiring (T022-T023)
                 │
                 ▼
[ Phase 7: Polish, Quality Gates & Verification — AGY-164 ]
   [ ] AGY-178: TypeScript Lint & Type Safety Verification (T024)
   [ ] AGY-179: Client & Server Test Suites Execution (T025)
   [ ] AGY-180: Quickstart E2E Verification & Design Architecture Docs (T026-T027)

========================================================================================
                          ▼ READY FOR EXECUTION (MVP: PHASES 1-3) ▼
========================================================================================
```
