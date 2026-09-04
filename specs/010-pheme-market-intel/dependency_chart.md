# Complete Project Dependency Chart (Feature 010 — Pheme Market Intelligence Agent)

```text
========================================================================================================================
                      FEATURE 010: Pheme — Autonomous Market Intelligence & Research Analyst Agent
========================================================================================================================

[ Phase 1: Setup (Shared Infrastructure) ] (Ready)
   [ ] T001: Define domain types & Zod schemas (src/server/agents/market-pulse/types.ts)
          │
          ├─► [ ] T002: Implement outbound query PII assertion module (src/server/agents/market-pulse/piiAssertion.ts)
          │      │
          │      └─► [ ] T003: Vitest unit tests for PII assertion (src/server/agents/market-pulse/piiAssertion.test.ts)
          │
          ├─► [ ] T004: Register ENABLE_PHEME_SCHEDULER in envSchema (src/server/config/env.ts)
          │
          └─► [ ] T005: Define client-side TypeScript domain types (src/client/types/marketIntel.ts)
                 │
                 ▼
[ Phase 2: Foundational (Database Rules, Indexing & Domain Facade) ] (Pending Phase 1)
   [ ] T006: Update firestore.rules for 5 market intel subcollections (firestore.rules)
   [ ] T007: Create firestore.indexes.json with composite indexes for signals, dedup & missions (firestore.indexes.json)
          │
          └─► [ ] T008: Candidate context hydration & sparse profile check (src/server/agents/market-pulse/contextSource.ts)
                 │
                 ├─► [ ] T009: Unit tests for candidate context hydration (src/server/agents/market-pulse/contextSource.test.ts)
                 │
                 └─► [ ] T010: Domain prompt templates for gate & synthesis (src/server/agents/market-pulse/prompts.ts)
                        │
                        └─► [ ] T011: PhemeService facade core with lazy delegates (src/server/agents/market-pulse/phemeService.ts)
                               │
                               └─► [ ] T012: Vitest unit tests for PhemeService with mocks (src/server/agents/market-pulse/phemeService.test.ts)
                                      │
                 ┌────────────────────┴──────────────────────────────────────┐
                 ▼                                                           ▼
[ Phase 3: User Story 1 (Ambient Sweeps & Direct Delivery MVP) 🎯 MVP ]  [ Phase 5: User Story 3 (In-Chat Distillation) ]
   [ ] T013: Unit tests for sweep runner & gate (marketPulseRunner.test.ts) [ ] T036: Unit tests for distillation (distillationService.test.ts)
   [ ] T014: Route contract tests for ambient endpoints (routes.market-intel.test.ts) [ ] T037: Route contract tests (routes.distill.test.ts)
          │                                                                 │
          └─► [ ] T015: Ambient sweep runner logic (marketPulseRunner.ts)   └─► [ ] T038: HTML stripping & <UNTRUSTED> isolation (distillationService.ts)
                 │                                                                 │
                 ├─► [ ] T016: Cross-sweep dedup & contradiction cap (marketPulseRunner.ts) └─► [ ] T039: Gemini 1M+ full-doc distillation & plug to facade (distillationService.ts)
                 │                                                                 │
                 └─► [ ] T017: In-process sweep scheduler (scheduler.ts)           └─► [ ] T040: 422 Paywall fallback handler (distillationService.ts)
                        │                                                                 │
                        ├─► [ ] T018: Register ambient endpoints (routes.ts)              └─► [ ] T041: Register POST /distill endpoint (routes.ts)
                        │      │                                                                 │
                        │      ├─► [ ] T019: Atlas market_context & <ACTIVE_MARKET_PULSE>        └─► [ ] T042: Extend POST /api/chat pre-flight with link
                        │      │             in casualChatNode (AccountPartner.ts)                      distillation (extends T031) (routes.ts)
                        │      │
                        │      └─► [ ] T020: Wire pre-turn market_context hydration
                        │                    in POST /api/chat (routes.ts)
                        │                           │
                        │                           └─► [ ] T021: useMarketBriefing custom hook (useMarketBriefing.ts)
                        │                                  │
                        │                                  ├─► [ ] T022: SignalCurationMenu component (SignalCurationMenu.tsx)
                        │                                  │
                        │                                  └─► [ ] T023: MarketBriefingCard component (MarketBriefingCard.tsx)
                        │                                         │
                        │                                         └─► [ ] T024: Mount BriefingCard in JobsView (JobsView.tsx)
                        │                                                │
                        ├────────────────────────────────────────────────┘
                        │
                        ▼
[ Phase 4: User Story 2 (On-Demand Commissioned Research Missions) ]
   [ ] T025: Unit tests for mission worker state machine (missionWorker.test.ts)
   [ ] T026: Route contract tests for mission endpoints (routes.missions.test.ts)
          │
          └─► [ ] T027: 4-State asynchronous mission worker with progressState updates (missionWorker.ts)
                 │
                 ├─► [ ] T028: Search query routing to Exa & Google Grounding (missionWorker.ts)
                 │      │
                 │      └─► [ ] T029: 4-Section playbook compiler & 30-day stale flag (missionWorker.ts)
                 │             │
                 │             ├─► [ ] T030: Conversational intent classifier & plug commissionMission (phemeService.ts)
                 │             │      │
                 │             │      └─► [ ] T031: Pre-turn chat intent dispatch in POST /api/chat (routes.ts)
                 │             │             │
                 │             │             └─► [ ] T032: Progressive disclosure & conversational stale refresh in Atlas (AccountPartner.ts)
                 │             │
                 │             └─► [ ] T033: Register mission endpoints (/missions, /feedback) (routes.ts)
                 │                    │
                 │                    └─► [ ] T034: useResearchMission custom hook with progressState polling (useResearchMission.ts)
                 │                           │
                 │                           └─► [ ] T035: DossierDrawer with one-click refresh & SC-006 rating (DossierDrawer.tsx)
                 │                                  │
                 ┌──────────────────────────────────┴────────────────────────┘
                 ▼
[ Phase 6: Polish, Quality Gates & Verification ]
   [ ] T043: Rolling 4-week gate precision telemetry calculation (phemeService.ts)
   [ ] T044: E2E lifecycle test asserting SC-003 & SC-004 latency SLAs (phemeLifecycle.test.ts)
          │
          └─► [ ] T045: Full Vitest suite execution, 0 PII leak audit & lint check
                 │
                 └─► [ ] T046: Update quickstart.md with verified execution logs (quickstart.md)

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
