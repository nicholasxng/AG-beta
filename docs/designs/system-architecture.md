# 🕸️ Atlas System Architecture

This document maps out the core topologies and ecosystem layers of the Atlas multi-agent system.

## 1. Core Component Ecosystem

Modeled after the [LangChain Component Architecture](https://docs.langchain.com/oss/javascript/langchain/component-architecture), our stack is organized into five functional layers:

```text
 ┌─────────────────────────────────────────────────────────────────────────────┐
 │                                                                             │
 │                           5. ORCHESTRATION                                  │
 │                 (Coordinate via Agents & Memory Systems)                    │
 │                                                                             │
 │  ┌───────────────────────┐ ┌───────────────────────┐ ┌───────────────────┐  │
 │  │   Supervisor Graph    │ │ Job Application Graph │ │    HITL Gates     │  │
 │  │ (Evaluator-Optimizer) │ │  (Sequential Chain)   │ │ (interruptBefore) │  │
 │  └───────────────────────┘ └───────────────────────┘ └───────────────────┘  │
 │                                                                             │
 └──────────────────────────────────────┬──────────────────────────────────────┘
                                        │
 ┌──────────────────────────────────────▼──────────────────────────────────────┐
 │                                                                             │
 │                             4. GENERATION                                   │
 │              (AI Models to create responses and use tools)                  │
 │                                                                             │
 │  ┌───────────────────────┐ ┌───────────────────────┐ ┌───────────────────┐  │
 │  │  Primary Model Pool   │ │ TypeSafe Jev Engine   │ │ Structured Output │  │
 │  │ (Gemini 3.8 Flash /   │ │ (System 1 Underwrite) │ │ (Zod Schemas +    │  │
 │  │  Gemini 3.1 Pro)      │ │                       │ │  Type.OBJECT)     │  │
 │  └───────────────────────┘ └───────────────────────┘ └───────────────────┘  │
 │                                                                             │
 └──────────────────────────────────────┬──────────────────────────────────────┘
                                        │
 ┌──────────────────────────────────────▼──────────────────────────────────────┐
 │                                                                             │
 │                              3. RETRIEVAL                                   │
 │                 (Find relevant info based on user queries)                  │
 │                                                                             │
 │  ┌───────────────────────┐ ┌───────────────────────┐ ┌───────────────────┐  │
 │  │  Context Hydration    │ │ Exa Neural Discovery  │ │ Two-Phase Scoring │  │
 │  │ (Mem0 -> UserContext) │ │ (ATS Subdomain Search)│ │ (Jev + Gemini)    │  │
 │  └───────────────────────┘ └───────────────────────┘ └───────────────────┘  │
 │                                                                             │
 └──────────────────────────────────────┬──────────────────────────────────────┘
                                        │
 ┌──────────────────────────────────────▼──────────────────────────────────────┐
 │                                                                             │
 │                        2. EMBEDDING & STORAGE                               │
 │                 (Store and search vector representations)                   │
 │                                                                             │
 │  ┌───────────────────────┐ ┌───────────────────────┐ ┌───────────────────┐  │
 │  │   Mem0 SaaS Storage   │ │ Firestore (Thread)    │ │ Firebase Storage  │  │
 │  │ (Semantic LT Memory)  │ │ (Checkpointer Saver)  │ │ (Master Resumes)  │  │
 │  └───────────────────────┘ └───────────────────────┘ └───────────────────┘  │
 │                                                                             │
 └──────────────────────────────────────┬──────────────────────────────────────┘
                                        │
 ┌──────────────────────────────────────▼──────────────────────────────────────┐
 │                                                                             │
 │                          1. INPUT PROCESSING                                │
 │                (Transform raw data into structured state)                   │
 │                                                                             │
 │  ┌───────────────────────┐ ┌───────────────────────┐ ┌───────────────────┐  │
 │  │  Resume Ingestion     │ │ SSE Streaming Inputs  │ │ State Graph Store │  │
 │  │ (PDF/Text parsing)    │ │ (Human Feedback)      │ │ (Annotation.Root) │  │
 │  └───────────────────────┘ └───────────────────────┘ └───────────────────┘  │
 │                                                                             │
 └─────────────────────────────────────────────────────────────────────────────┘
```

## 2. Multi-Agent Graph Topologies

Our LangGraph implementations follow two distinct patterns with explicit Human-in-the-Loop (HITL) blocking approval gates.

### Job Application Graph (`workflow.ts`)
**Pattern**: Sequential Chain

```text
               ┌───────────────┐
  [START] ────►│  recruiter    │ (Analyzes jobs against background)
               └──────┬────────┘
                      │
            [HITL: interruptBefore] 
                      ▼
               ┌───────────────┐
               │   writer      │ (Drafts tailored resume)
               └──────┬────────┘
                      │
            [HITL: interruptBefore] 
                      ▼
               ┌───────────────┐
               │   applier     │ (Preps application mapping)
               └──────┬────────┘
                      │
                   [END]
```

### Account Partner / Supervisor Graph (`AccountPartner.ts`)
**Pattern**: Evaluator-Optimizer Loop + State Machine

```text
                             [START]
                                │
                                ▼
                         (routeFromStart)
                         /              \
         [no profile / start]        [chat mode / complete]
                /                              \
               ▼                                ▼
       ┌───────────────┐                  ┌────────────┐
       │ ingestResume  │                  │ casualChat │ ◄───────┐
       └───────┬───────┘                  └──────┬─────┘         │
               │                                 │               │
               │                      [HITL: interruptBefore]    │
               │                                 │               │
               │                       (routeAfterCasualChat)    │
               │                       /                    \    │
               │                 [needs_review]       [casualChat]
               │                      /                      │   │
               │                     ▼                       ▼   │
               │             ┌─────────────┐             [continue loop]
               │             │ HumanReview │                     │
               │             └──────┬──────┘                     │
               │                    │                            │
               │           [HITL: interruptBefore]               │
               │                    │                            │
               │                    └────────────────────────────┘
               ▼ 
    ┌────────────────────┐ 
    │  generateQuestion  │ 
    └──────────┬─────────┘ 
               │
      [HITL: interruptBefore] 
               │
               ▼ 
     ╔══════════════════╗ 
 ┌───╢   semanticGate   ╟◄───────┐
 │   ╚═════════╦════════╝        │
 │             │                 │
 │      (routeEvaluation)        │
 │   /      |       |      \     │
 │  /       |       |       \    │
 │ ▼        ▼       ▼        ▼   │
 │[genQ] [record] [clarify] [end]│
 │ │        │       │            │
 │ │        │   ┌───┴─────┐      │
 │ │        │   │ clarify ├──────┘
 │ │        │   └─────────┘
 │ │        ▼
 │ │  ┌───────────┐
 │ │  │ recordAnd │
 │ │  │  Advance  │
 │ │  └─────┬─────┘
 │ │        │
 │ │  (routeAfterRecord)
 │ │   /          \
 │ │ [genQ]   [finalizeProfile]
 │ │   │            │
 │ └───┘            ▼
 │          ┌───────────────┐
 │          │finalizeProfile│
 │          └───────┬───────┘
 │                  │
 │                  ▼
 │           [casualChat] (enters chat loop)
 │
 └──────────────► [END]
```

---

## 3. Artemis Job Pipeline & Application Tracker Architecture (`AGY-158`)

The Artemis Job Pipeline bridges autonomous discovery, human visual workflow management, and closed-loop memory training.

### Component Topology

```text
  ┌─────────────────────────────────────────────────────────────────────────────┐
  │                             CLIENT LAYER                                    │
  │                                                                             │
  │  ┌───────────────────────┐ ┌───────────────────────┐ ┌───────────────────┐  │
  │  │   JobsView (Kanban)   │ │  JobDetailDrawer      │ │ ArchiveJobModal   │  │
  │  │ (5 Active Columns)    │ │ (Deep Fit Inspection) │ │ (Dealbreaker UI)  │  │
  │  └───────────┬───────────┘ └───────────┬───────────┘ └─────────┬─────────┘  │
  │              │                         │                       │            │
  │              └─────────────────────────┼───────────────────────┘            │
  │                                        ▼                                    │
  │                             useJobPipeline Hook                             │
  │              (Optimistic Updates, Handoff Dispatch, Aging Stamping)         │
  └────────────────────────────────────────┬────────────────────────────────────┘
                                           │ HTTP / JSON
  ┌────────────────────────────────────────▼────────────────────────────────────┐
  │                             BACKEND API LAYER                               │
  │                                                                             │
  │  GET    /api/jobs                     ──► fetchTrackedJobs                  │
  │  PATCH  /api/jobs/:identityHash       ──► updateJobListing (stage/notes)    │
  │  POST   /api/jobs/:identityHash/archive──► archiveJobListing & Distiller    │
  └────────────────────────────────────────┬────────────────────────────────────┘
                                           │
  ┌────────────────────────────────────────▼────────────────────────────────────┐
  │                           CORE SERVICES LAYER                               │
  │                                                                             │
  │  ┌───────────────────────┐ ┌───────────────────────┐ ┌───────────────────┐  │
  │  │   jobTrackerService   │ │   feedbackDistiller   │ │ dealbreakerFilter │  │
  │  │ (Firestore CRUD Ops)  │ │ (Memory vs Brief Mappings) (Artemis Ingestion) │
  │  └───────────┬───────────┘ └───────────┬───────────┘ └───────────────────┘  │
  │              │                         │                                    │
  └──────────────┼─────────────────────────┼────────────────────────────────────┘
                 │                         │
  ┌──────────────▼─────────────────────────▼────────────────────────────────────┐
  │                           STORAGE & MEMORY LAYER                            │
  │                                                                             │
  │  ┌────────────────────────────────────┐ ┌─────────────────────┐ ┌───────────────────┐  │
  │  │ Firestore Admin                    │ │ Mem0 Semantic SaaS  │ │ Account Partner   │  │
  │  │ user_profiles/{uid}/job_listings   │ │ (Subjective Nuance) │ │ LangGraph State   │  │
  │  └────────────────────────────────────┘ └─────────────────────┘ └───────────────────┘  │

  └─────────────────────────────────────────────────────────────────────────────┘
```

### Key Integration Invariants

1. **Optimistic UI Execution**: Kanban drag-and-drop and column select transitions render at 0ms latency on the client, with rollback on server failure. Moving to `applied` automatically stamps `appliedDate = new Date().toISOString()`.
2. **Active Job Context Handoff**: Clicking "Discuss with Atlas" docks the Kanban view into split-screen mode, primes `chatStore`, and passes structured `JobContextPayload` to `/api/onboarding/message/:threadId`. The Account Partner graph injects a deterministic `<ACTIVE_JOB_CONTEXT>` block into `casualChatNode`.
3. **Closed-Loop Dealbreaker Training**:
   - **Deterministic Brief Exclusions**: Company, Location (city/onsite), and Skills/Tools route directly to `user_profiles/{uid}.searchBrief.rules.exclusions` and Artemis discovery filters.
   - **Semantic Nuance Training**: Compensation, Level, Culture, and freeform notes route to Mem0 long-term memory via `MemoryService.add()`, fail-open against network timeouts.

---

## 4. Artemis Autonomous Discovery Engine Architecture (`AGY-132` / `AGY-137`)

The Artemis Job Discovery Engine autonomously searches, filters, validates, scores, and curates high-alignment career postings for active candidate profiles.

### Multi-Channel Retrieval & Discovery Topology

```text
                                  [Candidate Search Brief]
                                              │
                                              ▼
                             ┌─────────────────────────────────┐
                             │    CandidateContextSnapshot     │
                             │  (Roles, Locs, Exclusions, Mem) │
                             └────────────────┬────────────────┘
                                              │
                     ┌────────────────────────┴────────────────────────┐
                     │                                                 │
          [Iteration 1 (Hybrid)]                          [Iteration 2+ (Targeted)]
                     │                                                 │
          ┌──────────┴──────────┐                                      │
          ▼                     ▼                                      ▼
┌──────────────────┐  ┌──────────────────┐                   ┌──────────────────┐
│ Channel 1: ATS   │  │ Channel 2: Exa   │                   │ Direct ATS +     │
│ Direct Scraping  │  │ Neural Search    │                   │ Google Search    │
│ (Greenhouse,     │  │ (ATS subdomains, │                   │ Grounding        │
│  Lever, Ashby)   │  │  30-day publish) │                   │ (5k queries free)│
└─────────┬────────┘  └─────────┬────────┘                   └─────────┬────────┘
          │                     │                                      │
          └─────────────────────┼──────────────────────────────────────┘
                                ▼
                   ┌─────────────────────────┐
                   │ Universal Link Verify   │ (HEAD/GET check, drops 404s/redirect loops)
                   └────────────┬────────────┘
                                ▼
                   ┌─────────────────────────┐
                   │  Dealbreaker Evaluation │ (Zero-tolerance floor & exclusion filters)
                   └────────────┬────────────┘
                                ▼
                   ┌─────────────────────────┐
                   │ System 1: Jev Engine    │ (<150ms probabilistic role defensibility gate:
                   │ (TypeSafe AI)           │  Candidate background fit vs role requirements)
                   └────────────┬────────────┘
                                ▼
                   ┌─────────────────────────┐
                   │ System 2: Gemini Recruiter│ (Recruiter persona: qualitative fit, 3-bullet
                   │ + Market Intelligence   │  advisorTake, market context & compensation)
                   └────────────┬────────────┘
                                ▼
                   ┌─────────────────────────┐
                   │ 50/50 Composite Blending│ (Composite score, fallback on Jev error)
                   └────────────┬────────────┘
                                ▼
                   ┌─────────────────────────┐
                   │  Firestore Persistence  │ (user_profiles/{uid}/job_listings)
                   └─────────────────────────┘
```

### Key Engineering & Financial Guardrails

1. **Dual-Channel Fallback Architecture**:
   - **Primary Channel 2**: Exa Neural ATS Search (`exaAdapter.ts`) queries `boards.greenhouse.io`, `jobs.lever.co`, `jobs.ashbyhq.com`, `jobs.gem.com`, and `careers.workable.com` within a rolling 30-day publish window.
   - **Resilience**: If Exa yields 0 listings, is rate-limited (429), or fails, `ProviderCircuitBreaker` trips and execution gracefully falls back to Google Search Grounding (`executeSearchGroundingDiscovery`).
2. **Cost Governance & Financial Constraints**:
   - **Base Pricing Tier Cap**: Search results capped at `numResults: 10` ($7.00/1k base pricing tier; $0.00 extra result surcharge).
   - **Query Throttling**: Exa neural search executes **only on Iteration 1**. Iterations 2+ fall back to free direct ATS boards or Google Search Grounding (~79% cost reduction per run).
   - **Scheduler Decoupling Guard**: In-process scheduler (boot sweep and 30-minute interval loop) is disabled across all environments by default unless explicitly overridden by `ENABLE_IN_PROCESS_SCHEDULER=true` (or legacy `ENABLE_DEV_BOOT_SWEEP=true`), ensuring Cloud Scheduler is the sole autonomous trigger in production.
3. **Market Intelligence & Executive Take**:
   - Batched scoring prompt extracts `companyMarketContext` (`category`, `fundingContext`, `hiringSignal`), surfacing whether the employer is early-stage, growth-stage, a private unicorn, or a public firm.
   - Generates an executive-level `advisorTake` (3 concise bullet points) synthesized from candidate career memories, target preferences, and resume history.
4. **Recruiter-First Dual-System Underwriting (ADR-009)**:
   - **System 1 (TypeSafe AI Jev Engine)**: Ultra-fast ($<150\text{ ms}$) probabilistic assessment of whether the candidate's background defensibly satisfies the core role requirements. Computes a quantitative baseline score and evaluates candidate background fit.
   - **System 2 (Google Gemini)**: Qualitative recruiter evaluation analyzing role subtleties, work culture, growth trajectories, and synthesizing a 3-bullet executive `advisorTake`.
   - **50/50 Composite Blending**: Blends System 1 and System 2 into a unified composite match score ($50\%\text{ Jev} + 50\%\text{ Gemini}$). If Jev is unreachable or encounters an error, the engine gracefully falls back to Gemini's 5D match score with zero user-facing degradation.
5. **Universal Link Verification & Freshness (`link_checker.ts`)**:
   - Pre-screen and re-verification endpoint (`POST /api/jobs/reverify`) leverages `src/server/lib/link_checker.ts` with redirect loop guards, status code validation, and ATS-specific closure detection (`⚠️ Requisition Closed`).

---

## 5. Pheme Market Intelligence & Autonomous Research Analyst (`AGY-204` / `AGY-215` / `AGY-230`)

Pheme acts as an autonomous back-office market intelligence and research analyst specialist agent for Atlas. It monitors macro hiring momentum, company reorganizations, and verified employer developments for candidate target companies (weekly) and curated topics (monthly), while executing on-demand deep-dive research missions and distilling in-chat article URLs and text snippets.

### Component Topology & Data Flow

```text
  ┌─────────────────────────────────────────────────────────────────────────────┐
  │                                CLIENT LAYER                                 │
  │                                                                             │
  │  ┌───────────────────────────────────────────────────────────────────────┐  │
  │  │                  MarketIntelView (Dedicated Navigation View)          │  │
  │  │  ┌───────────────────────┐ ┌───────────────────────┐ ┌─────────────┐  │  │
  │  │  │ Section 1: Signals    │ │ Section 2: Deep Dive  │ │ Section 3:  │  │  │
  │  │  │ (3-Col Grid ≤5 Items) │ │ (On-Demand Research)  │ │ Cheat Sheets│  │  │
  │  │  └───────────┬───────────┘ └───────────┬───────────┘ └──────┬──────┘  │  │
  │  │              │                         │                    │         │  │
  │  │              └─────────────────────────┼────────────────────┘         │  │
  │  │                                        ▼                              │  │
  │  │                  useMarketBriefing / useResearchMission Hooks         │  │
  │  │              (Optimistic Updates, Polling Guards, Locality Routing)   │  │
  │  └────────────────────────────────────────┬──────────────────────────────┘  │
  └───────────────────────────────────────────┼─────────────────────────────────┘
                                              │ HTTP / JSON
  ┌───────────────────────────────────────────▼─────────────────────────────────┐
  │                              BACKEND API LAYER                              │
  │                                                                             │
  │  GET  /api/market-intel/briefing            ──► fetchActiveBriefing         │
  │  POST /api/market-intel/sweep               ──► triggerManualOrCronSweep    │
  │  POST /api/market-intel/signals/:id/dismiss ──► dismissSignal               │
  │  POST /api/market-intel/signals/:id/save-to-prep ──► saveSignalToPrep       │
  │  POST /api/market-intel/missions            ──► commissionMission           │
  │  GET  /api/market-intel/missions/:id        ──► getMissionStatus            │
  │  POST /api/market-intel/missions/:id/feedback ──► recordDossierFeedback     │
  │  POST /api/market-intel/distill             ──► distillArticleOrSnippet     │
  └───────────────────────────────────────────┬─────────────────────────────────┘
                                              │
  ┌───────────────────────────────────────────▼─────────────────────────────────┐
  │                             CORE SERVICES LAYER                             │
  │                                                                             │
  │  ┌───────────────────────┐ ┌───────────────────────┐ ┌───────────────────┐  │
  │  │      PhemeService     │ │   marketPulseRunner   │ │   missionWorker   │  │
  │  │ (Domain Facade &      │ │ (Ambient Sweeps, Gate │ │ (4-State Machine, │  │
  │  │  Pre-Turn Hydration)  │ │  & Precision Telemetry)│ │  Exa + Grounding) │  │
  │  └───────────┬───────────┘ └───────────┬───────────┘ └─────────┬─────────┘  │
  │              │                         │                       │            │
  │              │             ┌───────────▼───────────────────────┘            │
  │              │             │ Shared Search Layer (src/server/lib/search/)   │
  │              │             │ (ExaClient, GoogleSearchClient, piiGuard)      │
  │              │             └───────────────────┬────────────────────────────┘
  │              ▼                                 │
  │  ┌───────────────────────┐                     │
  │  │   distillationService │                     │
  │  │ (Gemini 1M+ Context)  │                     │
  │  └───────────┬───────────┘                     │
  └──────────────┼─────────────────────────────────┼────────────────────────────┘
                 │                                 │
  ┌──────────────▼─────────────────────────────────▼────────────────────────────┐
  │                            STORAGE & MEMORY LAYER                           │
  │                                                                             │
  │  ┌───────────────────────────────────────────────────────────────────────┐  │
  │  │ Firestore Admin                                                       │  │
  │  │ user_profiles/{uid}/market_signals                                     │  │
  │  │ user_profiles/{uid}/research_missions                                  │  │
  │  │ user_profiles/{uid}/intelligence_dossiers                             │  │
  │  │ user_profiles/{uid}/custom_insights                                    │  │
  │  │ user_profiles/{uid}/market_telemetry                                   │  │
  │  └───────────────────────────────────────────────────────────────────────┘  │
  └─────────────────────────────────────────────────────────────────────────────┘
```

### Key Engineering Invariants

1. **Pre-Turn State Annotation Hydration & Prompt Purity**:
   - Atlas consumes market intelligence lazily via `market_context` state annotation on `OnboardingStateAnnotation`.
   - Pre-turn middleware injects a structured, token-bounded `<ACTIVE_MARKET_PULSE>` block into `casualChatNode`.
   - On "Discuss with Atlas" handoffs from market signal cards, synthetic dummy job entities are strictly omitted, passing pure strategic signal text without hallucinating false employers.
2. **In-Place Sectional Locality & Concurrency Locks**:
   - Each of the three sections in `MarketIntelView.tsx` operates as an autonomous unit where progress state and resulting dossiers render strictly inside the originating container element (`missionOriginsRef` mapping per `missionId`).
   - Mutual disabled locks prevent rapid cross-section commissioning races from abandoning active in-flight polling loops.
3. **Passive Container Boots ($0 Boot Spend)**:
   - On Cloud Run container cold starts, automated sweeps perform zero outbound external searches (`ENABLE_IN_PROCESS_SCHEDULER=false` and `ENABLE_PHEME_SCHEDULER=false` by default).
   - Google Cloud Scheduler acts as the sole recurring sweep trigger in production via authenticated HTTP POST (`x-scheduler-secret`):
     - **Artemis Daily Discovery**: `POST /api/jobs/discover`
     - **Pheme Weekly Sweep**: `POST /api/market-intel/sweep`
   - Dual-channel authentication seamlessly supports both scheduled cron sweeps (`x-scheduler-secret`) and interactive candidate UI manual sweeps (`Authorization: Bearer <ID_TOKEN>`).

