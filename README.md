# Atlas — AI Account Partner (AI-AGY)

Atlas is a full-stack, Human-in-the-Loop (HITL) candidate intelligence platform. It acts as an elite personal recruiting agency partner—diagnostically profiling your career history, dynamically synthesizing your 1:1 Search Brief narrative, and aligning high-impact career opportunities.

---

## 🌟 Core Capabilities

```
  📁 Resume PDF / Manual Skip
       │
       ▼
 🩺 [ACCOUNT PARTNER] ────────► Diagnostic Socratic Interview (SSE Streaming)
       │                         │
       ▼                         ▼
 📝 Profile Canvas     ═════════► Strategic Search Brief & Narrative Synthesis
       │                                     │
       ▼                                     ▼
 🎯 Curated Match Board ◄═══════ Multi-Vector Criteria & Market Alignment
       │                                     ▲
       ▼                                     │ (Closed-Loop Exclusions)
 📋 [ARTEMIS JOB TRACKER] ───────────────────┘
    • 5-Stage Optimistic Kanban (Inbox → Saved → Applied → Interviewing → Offer)
    • Transparent 5D Fit Breakdown & Background Overlap
    • One-Click "Discuss with Atlas" Copilot Handoff
    • Closed-Loop Dealbreaker Distillation (SearchBrief + Mem0)
```

- **Diagnostic Profiling**: Conversational Socratic extraction of technical architecture decisions, performance metrics, and cultural non-negotiables.
- **1:1 Search Brief Narrative Engine**: Real-time LLM narrative synthesis representing candidate positioning, target roles, working conditions, and compensation floors.
- **Interactive Profile Canvas & Matrix**: Live synchronization between conversational chat, structured profile state, and Markdown brief exports.
- **Long-Term Semantic Memory**: Integrated with Mem0 SaaS and Firestore checkpointers to retain candidate preferences across sessions.
- **Autonomous Background Job Finder Agent (Artemis)**: Non-interactive background discovery supervised by Atlas. Combines Exa Neural ATS Search across major hiring platforms, direct ATS boards (Greenhouse, Lever, Ashby), and Google Search Grounding with strict financial cost governance (<$0.01/run).
- **Executive Market Intelligence & Strategic Advisor Take**: Enriches candidate job cards with real-time company funding context (Series A–D, Unicorn, Public) and 3-bullet personalized strategic advisor takes synthesized directly from candidate career memories.
- **Evidentiary 5D Match Scoring & Deduplication**: Evaluates candidates across 5 dimensions (Role, Technical, Location, Compensation, Culture) with strict brief citations and SHA-256 canonical identity hashing (0% duplicate listings).
- **Interactive Job Application Tracker (AGY-158)**: Live Kanban pipeline with optimistic drag-and-drop transitions, aging/unread indicators, application checklists, interview round scheduler, and private notes.
- **Atlas Chat Copilot Handoff**: Instant split-screen consultation from any job card or drawer with structured `jobContext` automatically injected into Atlas's active prompt.
- **Closed-Loop Dealbreaker Feedback**: Archiving rejected jobs distills dismissal reasons into `SearchBrief` exclusions and Mem0 memory, preventing duplicate bad recommendations in future Artemis discovery runs.

---

## 🛠️ Stack & Architecture

The codebase enforces a strict tripartite separation of concerns:

```
src/
├── client/          # React 19, Vite 6, Tailwind CSS v4, Framer Motion, Zustand
├── server/          # Express API, LangGraph workflows, Job Finder Agent, FirestoreSaver
└── shared/          # Domain models, types, and pure business algorithms
```

| Layer | Technology |
|---|---|
| **Frontend** | React 19, Vite 6, Tailwind CSS v4, Framer Motion, Zustand, Lucide icons |
| **Backend** | Express (`server.ts`), Google GenAI SDK, LangChain |
| **Orchestration** | LangGraph (`StateGraph` + `FirestoreSaver`) + Background Agent Kit |
| **Discovery** | Multi-channel: Direct ATS (Greenhouse, Lever, Ashby) + Exa Neural ATS Search + Google Search Grounding |
| **Persistence** | Cloud Firestore (`user_profiles/{uid}/job_listings`), Firebase Admin SDK |
| **Memory** | Cloud Firestore (thread state & checkpoints) + Mem0 SaaS (semantic memory) |
| **Security** | Zod boot validation, Bearer token auth, PII search assertion, per-hop SSRF validation |
| **QA** | Vitest (unit & integration) + Playwright (E2E journeys) |

---

## 🚀 Quickstart & Development

### 1. Prerequisites & Dependencies
```bash
npm install
```

### 2. Environment Configuration
Create a `.env` file in the root directory:
```env
# Core LLM Keys
GEMINI_API_KEY="your-gemini-api-key"
GEMINI_PRIMARY_MODEL="gemini-3.7-flash"
GEMINI_FALLBACK_MODEL="gemini-3.6-flash"
MEM0_ATLAS_API_KEY="your-mem0-api-key" # Used for long-term semantic memory

# Google Search Grounding (Dedicated paid-tier key for web discovery)
GEMINI_GROUNDING_API_KEY="your-gemini-grounding-api-key"
GEMINI_GROUNDING_MODEL="gemini-3.6-flash"

# Exa Neural Search (Primary Channel 2 discovery across major ATS domains)
EXA_API_KEY="your-exa-api-key"

# Job Discovery Configuration (Optional knobs, defaults shown)
JOB_DISCOVERY_MAX_YIELD=10          # Max qualifying listings to persist per run (1–20, default: 10)
JOB_DISCOVERY_SCORE_THRESHOLD=70   # Min match score to qualify (0–100, default: 70)
JOB_DISCOVERY_DAILY_HOUR_UTC=10    # UTC hour for daily scheduled discovery
SCHEDULER_SECRET=""                # Shared secret for Cloud Scheduler & HTTP triggers
ADMIN_UID="default-candidate"      # Fallback UID for local dev on-boot runs (production automatically sweeps all accounts)
ENABLE_IN_PROCESS_SCHEDULER=false # Optional: Set true to enable standalone in-process scheduler and on-boot sweep (default: false)
```

### 3. Development Server
Start the Express server with embedded Vite middleware on `http://localhost:3000`:
```bash
npm run dev
```

---

## 🧪 Testing & Verification

| Task | Command | Description |
|---|---|---|
| **Unit & Integration** | `npm test` | Runs 77 Vitest test suites (652 passed tests, 1 skipped) across client, server, and shared |
| **Type Check** | `npm run lint` | Runs `tsc --noEmit` across the entire codebase |
| **End-to-End** | `npm run test:e2e` | Runs Playwright browser journeys (onboarding & chat flows) |
| **Production Build** | `npm run build` | Compiles Vite client assets & Node server bundle (`dist/server.cjs`) |
| **Exa Smoke Runner** | `npm run smoke:exa` | Live CLI runner testing Exa neural discovery, link checker, dealbreakers & 5D scoring |

---

## 📖 Documentation & Guides

- [System Architecture (`docs/designs/system-architecture.md`)](./docs/designs/system-architecture.md) — Complete end-to-end topology, data flows, and multi-channel discovery engine.
- [UI & UX Patterns Contract (`docs/designs/ui-patterns.md`)](./docs/designs/ui-patterns.md) — Azure Minimalist layout patterns, chat ergonomics, and Kanban hydration feedback gates.
- [Architectural Decision Records (`docs/adr/`)](./docs/adr/) — ADRs 001–006 covering Search Brief Extraction, Multi-Agent Boundaries, State Scoring, and Exa Neural Discovery.
- [Artemis Job Tracker Pipeline (`specs/AGY-158-artemis-jobs-tracker/spec.md`)](./specs/AGY-158-artemis-jobs-tracker/spec.md) — AGY-158 Feature Specification & Verification.
- [Background Job Finder Agent (`specs/AGY-132-job-search-agent/spec.md`)](./specs/AGY-132-job-search-agent/spec.md) — AGY-132 Feature Specification and Architecture.
- [Job Finder Quickstart & Testing (`specs/AGY-132-job-search-agent/quickstart.md`)](./specs/AGY-132-job-search-agent/quickstart.md) — Smoke runner, environment knobs, and drift pins.
- [Design System (`DESIGN.md`)](./DESIGN.md) — Azure Minimalist UI specifications and typography rules.
- [Agent Guidelines (`AGENTS.md`)](./AGENTS.md) — Engineering principles, test strategy, and skill maps.
- [GCP Cloud Run Deployment (`docs/deployment/gcp-cloud-run.md`)](./docs/deployment/gcp-cloud-run.md) — Container build, Cloud Build pipeline, and production operations runbook.
- [GCP Infrastructure as Code / Terraform Blueprint (`terraform/README.md`)](./terraform/README.md) — Declarative Terraform blueprint for disaster recovery and cloud resource recreation.