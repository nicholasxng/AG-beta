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
 │  │  Primary Model Pool   │ │ Fallback Model Pool   │ │ Structured Output │  │
 │  │ (OpenCode Primary)    │ │ (OpenCode Fallback)   │ │ (Zod Schemas +    │  │
 │  │  (env-configured)     │ │  (env-configured)     │ │  Type.OBJECT)     │  │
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
 │  │  Context Hydration    │ │ Exa Neural Discovery  │ │ Search Brief Eval │  │
 │  │ (Mem0 -> UserContext) │ │ (ATS Subdomain Search)│ │ (5D Match Scoring) │  │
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
       │ ingestResume  │                  │ casualChat │ ◄──┐
       └───────┬───────┘                  └──────┬─────┘    │
               │                                 │          │
               ▼                      [HITL: interruptBefore]
     ╔══════════════════╗                        │          │
 ┌───╢   semanticGate   ╟◄───────┐               └──────────┘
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
 │           [casualChat] (enters conversational chat loop)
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
                   │ Link Liveness Filter    │ (HEAD/GET check, drops 404s/redirect loops)
                   └────────────┬────────────┘
                                ▼
                   ┌─────────────────────────┐
                   │  Dealbreaker Evaluation │ (Zero-tolerance floor & exclusion filters)
                   └────────────┬────────────┘
                                ▼
                   ┌─────────────────────────┐
                   │ Jev Scoring             │ (TypeSafe AI System 1: defensibility &
                   │ + System 2 Tailoring    │  functional depth; punchlists on matches)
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
3. **Scoring & Assessment Ownership**:
   - Job scoring is Jev's (`src/server/lib/jev`): TypeSafe AI System 1 evaluates hiring-manager defensibility and functional depth deterministically; System 2 tailoring runs only on qualifying roles.
   - The LLM batched scorer (`scoringEngine.ts`), which produced optional `advisorTake` / `companyMarketContext` prose, had no production caller and was deleted with ADR 009. Those fields remain optional on the shared listing type so older documents still parse; nothing populates them.

---

## 5. Pheme Research Subagent (back office behind Atlas)

Pheme is not a front door. Per [ADR 009](../adr/009-restore-account-manager-model.md), the
candidate talks only to Atlas; Atlas delegates research to Pheme, Pheme retrieves
from Exa, and the result is a read-only feed of **raw sources** that the user
distills themselves. There is no synthesis, no ranking, and no curation knobs on
our side.

The dedicated `MarketIntelView`, the ambient signal sweep (`marketPulseRunner`),
the signal lifecycle (`market_signals`, `market_telemetry`), the pre-turn
`<ACTIVE_MARKET_PULSE>` injection, and in-chat URL distillation were deleted on
`refactor/delete-legacy-pheme-frontend`. The spike that justified the reversal is
[`spike-atlas-market-radar.md`](./spike-atlas-market-radar.md); the deletion is
recorded in [`docs/audits/2026-10-30-unplug-legacy-pheme.md`](../audits/2026-10-30-unplug-legacy-pheme.md).

### Component Topology & Data Flow

```text
  ┌─────────────────────────────────────────────────────────────────────────────┐
  │                                CLIENT LAYER                                 │
  │                                                                             │
  │  Atlas chat (ChatInterface) ── user states intent in a sentence             │
  │  Market Radar feed (forthcoming: feat/atlas-market-radar) ── read-only      │
  └────────────────────────────────────────┬────────────────────────────────────┘
                                           │ HTTP / JSON
  ┌────────────────────────────────────────▼────────────────────────────────────┐
  │                              BACKEND API LAYER                              │
  │                                                                             │
  │  POST /api/market-intel/missions        ──► commissionMission               │
  │  GET  /api/market-intel/missions/:id    ──► mission + dossier (read path)   │
  │  GET  /api/market-intel/dossiers/:id    ──► dossier (read path)             │
  └────────────────────────────────────────┬────────────────────────────────────┘
                                           │
  ┌────────────────────────────────────────▼────────────────────────────────────┐
  │                             CORE SERVICES LAYER                             │
  │                                                                             │
  │  ┌───────────────────────┐ ┌───────────────────────┐ ┌───────────────────┐  │
  │  │      PhemeService     │ │     missionWorker     │ │  Shared Search    │  │
  │  │ (Facade: commission,  │ │ (4-State Machine,     │ │  Layer            │  │
  │  │  dossier lookup)      │ │  Exa + Grounding)     │ │  (exaClient,      │  │
  │  └───────────┬───────────┘ └───────────┬───────────┘ │  googleSearch,    │  │
  │              │                         │             │  piiGuard)        │  │
  │              └─────────────────────────┴─────────────┴─────────┬─────────┘  │
  └────────────────────────────────────────────────────────────────┼────────────┘
                                                                   │
  ┌────────────────────────────────────────────────────────────────▼────────────┐
  │                            STORAGE LAYER                                    │
  │                                                                             │
  │  user_profiles/{uid}/research_missions                                      │
  │  user_profiles/{uid}/intelligence_dossiers                                  │
  └─────────────────────────────────────────────────────────────────────────────┘
```

### Key Engineering Invariants

1. **One front door.** Atlas reads intent from the conversation. There is no
   regex keyword classifier, chip, or category selector deciding what the user
   wants — that pattern was deleted with `detectChatIntelligenceIntent`.
2. **Raw sources, not synthesis.** Retrieval returns headline, source domain,
   date, excerpt, and entities. The dossier path remains available for
   commissioned deep-dives Atlas explicitly requests; it is not the radar feed.
3. **Exa is the retrieval layer.** We own orchestration, memory, and taste —
   not custom sweeps, ranking, or relevance gates.
4. **Outbound queries carry no PII.** `assertPhemeQueryNoPII` gates every
   research query against candidate name, employer, email, and phone.
5. **Passive container boots ($0 boot spend).** No in-process market sweep
   exists any more; nothing runs on cold start.
