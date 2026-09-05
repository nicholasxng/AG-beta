# Complete Project Dependency Chart (Feature 010 / AGY-204)

```text
========================================================================================================================
       EPIC: AGY-204 — Pheme: Autonomous Market Intelligence & Research Analyst Agent (Feature 010)
========================================================================================================================

[ Phase 1: Setup (Shared Infrastructure) — AGY-205 / AGY-210 ] (Completed)
   [X] T001 [AGY-210]: Define domain types & Zod schemas (src/server/agents/market-pulse/types.ts)
          │
          ├─► [X] T002 [AGY-210]: Implement outbound query PII assertion module (src/server/agents/market-pulse/piiAssertion.ts)
          │      │
          │      └─► [X] T003 [AGY-210]: Vitest unit tests for PII assertion (src/server/agents/market-pulse/piiAssertion.test.ts)
          │
          ├─► [X] T004 [AGY-210]: Register ENABLE_PHEME_SCHEDULER in envSchema (src/server/config/env.ts)
          │
          └─► [X] T005 [AGY-210]: Define client-side TypeScript domain types (src/client/types/marketIntel.ts)
                 │
                 ▼
[ Phase 2: Foundational (Database Rules, Indexing & Domain Facade) — AGY-205 / AGY-211, AGY-212 ] (Completed)
   [X] T006 [AGY-211]: Update firestore.rules for 5 market intel subcollections (firestore.rules)
   [X] T007 [AGY-211]: Create firestore.indexes.json with composite indexes for signals, dedup & missions (firestore.indexes.json)
          │
          └─► [X] T008 [AGY-211]: Candidate context hydration & sparse profile check (src/server/agents/market-pulse/contextSource.ts)
                 │
                 ├─► [X] T009 [AGY-211]: Unit tests for candidate context hydration (src/server/agents/market-pulse/contextSource.test.ts)
                 │
                 └─► [X] T010 [AGY-212]: Domain prompt templates for gate & synthesis (src/server/agents/market-pulse/prompts.ts)
                        │
                        └─► [X] T011 [AGY-212]: PhemeService facade core with lazy delegates (src/server/agents/market-pulse/phemeService.ts)
                               │
                               └─► [X] T012 [AGY-212]: Vitest unit tests for PhemeService with mocks (src/server/agents/market-pulse/phemeService.test.ts)
                                      │
                 ┌────────────────────┴──────────────────────────────────────┐
                 ▼                                                           ▼
[ Phase 3: User Story 1 (Ambient Sweeps & Delivery MVP) 🎯 MVP — AGY-206 ]  [ Phase 5: User Story 3 (In-Chat Distillation) — AGY-208 ]
   [X] T013 [AGY-213]: Unit tests for sweep runner & gate                    [X] T036 [AGY-219]: Unit tests for distillation
                        (marketPulseRunner.test.ts)                                               (distillationService.test.ts)
   [X] T014 [AGY-213]: Route contract tests for ambient endpoints            [X] T037 [AGY-219]: Route contract tests
                        (routes.market-intel.test.ts)                                             (routes.distill.test.ts)
          │                                                                 │
          └─► [X] T015 [AGY-213]: Ambient sweep runner logic                └─► [X] T038 [AGY-219]: HTML stripping & <UNTRUSTED>
                                  (marketPulseRunner.ts)                                            isolation (distillationService.ts)
                 │                                                                 │
                 ├─► [X] T016 [AGY-213]: Cross-sweep dedup & contradiction        └─► [X] T039 [AGY-219]: Gemini 1M+ full-doc distillation
                 │                       cap (marketPulseRunner.ts)                                 & plug facade (distillationService.ts)
                 │                                                                 │
                 └─► [X] T017 [AGY-213]: In-process sweep scheduler               └─► [X] T040 [AGY-219]: 422 Paywall fallback handler
                                         (scheduler.ts)                                             (distillationService.ts)
                        │                                                                 │
                        ├─► [X] T018 [AGY-214]: Register ambient endpoints                └─► [X] T041 [AGY-220]: Register POST /distill
                        │                       (routes.ts)                                               endpoint (routes.ts)
                        │      │                                                                 │
                        │      ├─► [X] T019 [AGY-214]: Atlas market_context &                     └─► [X] T042 [AGY-220]: Extend POST /api/chat
                        │      │                       <ACTIVE_MARKET_PULSE> in                            pre-flight with link distillation
                        │      │                       casualChatNode (AccountPartner.ts)                  (extends T031) (routes.ts)
                        │      │
                        │      └─► [X] T020 [AGY-214]: Wire pre-turn market_context
                        │                              hydration in POST /api/chat (routes.ts)
                        │                                     │
                        │                                     └─► [X] T021 [AGY-215]: useMarketBriefing custom hook (useMarketBriefing.ts)
                        │                                            │
                        │                                            ├─► [X] T022 [AGY-215]: SignalCurationMenu component
                        │                                            │                       (SignalCurationMenu.tsx)
                        │                                            │
                        │                                            └─► [X] T023 [AGY-215]: MarketBriefingCard component
                        │                                                                    (MarketBriefingCard.tsx)
                        │                                                   │
                        │                                                   └─► [X] T024 [AGY-215]: Mount BriefingCard in JobsView
                        │                                                                           (JobsView.tsx)
                        │                                                          │
                        ├──────────────────────────────────────────────────────────┘
                        │
                        ▼
[ Phase 4: User Story 2 (On-Demand Commissioned Research Missions) — AGY-207 ]
   [X] T025 [AGY-216]: Unit tests for mission worker state machine (missionWorker.test.ts)
   [X] T026 [AGY-216]: Route contract tests for mission endpoints (routes.missions.test.ts)
          │
          └─► [X] T027 [AGY-216]: 4-State asynchronous mission worker with progressState updates (missionWorker.ts)
                 │
                 ├─► [X] T028 [AGY-216]: Search query routing to Exa & Google Grounding (missionWorker.ts)
                 │      │
                 │      └─► [X] T029 [AGY-216]: 4-Section playbook compiler & 30-day stale flag (missionWorker.ts)
                 │             │
                 │             ├─► [X] T030 [AGY-217]: Conversational intent classifier & plug commissionMission (phemeService.ts)
                 │             │      │
                 │             │      └─► [X] T031 [AGY-217]: Pre-turn chat intent dispatch in POST /api/chat (routes.ts)
                 │             │             │
                 │             │             └─► [X] T032 [AGY-217]: Progressive disclosure & conversational stale refresh in Atlas (AccountPartner.ts)
                 │             │
                 │             └─► [X] T033 [AGY-218]: Register mission endpoints (/missions, /feedback) (routes.ts)
                 │                    │
                 │                    └─► [X] T034 [AGY-218]: useResearchMission custom hook with progressState polling (useResearchMission.ts)
                 │                           │
                 │                           └─► [X] T035 [AGY-218]: DossierDrawer with one-click refresh & SC-006 rating (DossierDrawer.tsx)
                 │                                  │
                 ┌──────────────────────────────────┴───────────────────────────────────────────────────────┘
                 ▼
[ Phase 6: Polish, Quality Gates & Verification — AGY-209 ]
   [X] T043 [AGY-221]: Rolling 4-week gate precision telemetry calculation (phemeService.ts)
   [X] T044 [AGY-221]: E2E lifecycle test asserting SC-003 & SC-004 latency SLAs (phemeLifecycle.test.ts)
          │
          └─► [X] T045 [AGY-222]: Full Vitest suite execution, 0 PII leak audit & lint check
                 │
                 └─► [X] T046 [AGY-222]: Update quickstart.md with verified execution logs (quickstart.md)

========================================================================================================================
                                     ▼ READY FOR EXECUTION (MVP: PHASES 1–3) ▼
========================================================================================================================
```

---

## Component Data Flow & Architecture (ASCII)

```text
[ External Sources ]
   ├── Exa Neural Search (Blogs, Standards, Compliance)
   ├── Google Search Grounding (Breaking News, Layoffs, Hires)
   └── In-Chat Drop (Candidate URL or Plaintext Excerpt)
          │
          ▼
[ Security & Sanitization Barrier ]
   ├── piiAssertion.ts (Zero Candidate PII Outbound — SC-005)
   ├── CircuitBreaker (Automatic Failover from Exa to Google)
   ├── Web Sanitization (Strip Scripts/Styles & Isolate in <UNTRUSTED_EXTERNAL_WEB_CONTENT>)
   ├── "So What?" Gate (Discard Generic PR/Fluff — FR-002)
   └── Cross-Sweep Dedup Engine (Prevent Dismissed/Saved Resurfacing — FR-005)
          │
          ▼
[ Pheme Core Processing Engines ]
   ├── MarketPulseRunner (Scheduled Weekly Company & Monthly Topic Sweeps)
   ├── PhemeMissionWorker (Asynchronous 4-State Dossier Compiler with progressState)
   ├── PhemeDistillationService (Gemini 1M+ Full-Doc Single-Pass Extractor)
   └── PhemeService Facade (Atlas State Annotation, Intent Classifier & API Handler)
          │
          ▼
[ Cloud Firestore Persistence (user_profiles/{uid}/) ]
   ├── market_signals/{signalId}           (Active & Curated Signals)
   ├── research_missions/{missionId}       (Execution State & Ledger)
   ├── intelligence_dossiers/{dossierId}   (4-Section Structured Playbooks)
   ├── custom_insights/{insightId}         (Distilled Article Takeaways)
   └── market_telemetry/                   (SC-006 Dossier Ratings & SC-007 Precision)
          │
          ▼
[ Candidate Delivery Surfaces ]
   ├── Atlas Conversational Coach (casualChatNode with <ACTIVE_MARKET_PULSE> & Lazy Lookups)
   ├── MarketBriefingCard (Mounted in JobsView.tsx Above Kanban Board with Provenance)
   └── DossierDrawer (Slide-Over 4-Section Playbook Viewer with 1–5 Star Rating Footer)
```

---

## Research Mission State Machine (ASCII)

```text
       [ User Commissions Mission ]
       (Chat turn keyword OR POST /missions)
                     │
                     ▼ (SLA < 2s)
               ┌───────────┐
               │  QUEUED   │
               └─────┬─────┘
                     │
                     ▼ (MissionWorker acquires lease lock)
             ┌───────────────┐
             │  IN_PROGRESS  │ ──► progressState: "Searching engineering blogs (2/3)..."
             └───────┬───────┘     progressState: "Synthesizing playbook..."
                     │
         ┌───────────┴───────────┐
         ▼                       ▼
(Synthesis Succeeded)    (Circuit Open / Search Failure)
   ┌───────────┐           ┌──────────┐
   │ COMPLETED │           │  FAILED  │
   └─────┬─────┘           └──────────┘
         │
         ├─► Atlas progressive disclosure cites playbook during chat turns
         └─► DossierDrawer renders 4-section playbook + SC-006 rating footer
```

---

## Signal Curation & Gate Precision Lifecycle (ASCII)

```text
       [ Ambient Sweep Evaluates Raw Candidate Signals ]
                             │
                             ▼
             [ "So What?" Relevance Gate ]
              /                         \
    (Passes Relevance)            (Fails: Generic PR/Fluff)
            │                                   │
            ▼                                   ▼
 [ Cross-Sweep Dedup Engine ]             [ Discard Signal ]
  (60-day URL deduplication)              (Increment evaluatedCount only)
            │
            ▼
    ┌───────────────┐
    │    ACTIVE     │ ──► Displayed in MarketBriefingCard (<= 5 items)
    └───────┬───────┘     & injected into Atlas <ACTIVE_MARKET_PULSE>
            │
      ┌─────┴────────────────┐
      ▼                      ▼
 [ Dismiss ]          [ Save to Prep ]
(Mute signal &        (Route into company
 record reason)        interview notes)
      │                      │
      ▼                      ▼
┌───────────┐         ┌──────────────┐
│ DISMISSED │         │ SAVED_TO_PREP│
└─────┬─────┘         └──────┬───────┘
      │                      │
      └──────────┬───────────┘
                 │
                 ▼
[ Rolling 4-Week Telemetry Calculation (SC-007) ]
   precisionRatio = (retained + savedToPrep) / totalSurfaced
   GATE PASS: precisionRatio >= 70% AND dismissed < 20%
```
