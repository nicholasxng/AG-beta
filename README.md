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
       │
       ▼
 🎯 Curated Match Board ◄═══════ Multi-Vector Criteria & Market Alignment
```

- **Diagnostic Profiling**: Conversational Socratic extraction of technical architecture decisions, performance metrics, and cultural non-negotiables.
- **1:1 Search Brief Narrative Engine**: Real-time LLM narrative synthesis representing candidate positioning, target roles, working conditions, and compensation floors.
- **Interactive Profile Canvas & Matrix**: Live synchronization between conversational chat, structured profile state, and Markdown brief exports.
- **Long-Term Semantic Memory**: Integrated with Mem0 SaaS and Firestore checkpointers to retain candidate preferences across sessions.
- **Autonomous Background Job Finder Agent (Artemis)**: Non-interactive background discovery supervised by Atlas. Queries direct ATS feeds (Greenhouse, Lever, Ashby) and Google Search Grounding to curate fresh, verified job opportunities.
- **Evidentiary 5D Match Scoring & Deduplication**: Evaluates candidates across 5 dimensions (Role, Technical, Location, Compensation, Culture) with strict brief citations and SHA-256 canonical identity hashing (0% duplicate listings).

---

## 🛠️ Stack & Architecture

The codebase enforces a strict tripartite separation of concerns:

```
src/
├── client/          # React 19, Vite 6, Tailwind CSS v4, Framer Motion
├── server/          # Express API, LangGraph workflows, Job Finder Agent, FirestoreSaver
└── shared/          # Domain models, types, and pure business algorithms
```

| Layer | Technology |
|---|---|
| **Frontend** | React 19, Vite 6, Tailwind CSS v4, Framer Motion, Lucide icons |
| **Backend** | Express (`server.ts`), Google GenAI SDK, LangChain |
| **Orchestration** | LangGraph (`StateGraph` + `FirestoreSaver`) + Background Agent Kit |
| **Discovery** | Dual-channel: Direct ATS (Greenhouse, Lever, Ashby) + Google Search Grounding |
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

# Job Discovery Configuration (Optional knobs, defaults shown)
JOB_DISCOVERY_MAX_YIELD=10          # Max qualifying listings to persist per run (1–20, default: 10)
JOB_DISCOVERY_SCORE_THRESHOLD=70   # Min match score to qualify (0–100, default: 70)
JOB_DISCOVERY_DAILY_HOUR_UTC=10    # UTC hour for daily scheduled discovery
SCHEDULER_SECRET=""                # Shared secret for Cloud Scheduler & HTTP triggers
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
| **Unit & Integration** | `npm test` | Runs 60 Vitest test suites (428+ tests) across client, server, and shared |
| **Type Check** | `npm run lint` | Runs `tsc --noEmit` across the entire codebase |
| **End-to-End** | `npm run test:e2e` | Runs Playwright browser journeys (onboarding & chat flows) |
| **Production Build** | `npm run build` | Compiles Vite client assets & Node server bundle (`dist/server.cjs`) |

---

## 📖 Documentation & Guides

- [Background Job Finder Agent (`specs/AGY-132-job-search-agent/spec.md`)](./specs/AGY-132-job-search-agent/spec.md) — AGY-132 Feature Specification and Architecture.
- [Job Finder Quickstart & Testing (`specs/AGY-132-job-search-agent/quickstart.md`)](./specs/AGY-132-job-search-agent/quickstart.md) — Smoke runner, environment knobs, and drift pins.
- [Design System (`DESIGN.md`)](./DESIGN.md) — Azure Minimalist UI specifications and typography rules.
- [Agent Guidelines (`AGENTS.md`)](./AGENTS.md) — Engineering principles, test strategy, and skill maps.
- [GCP Cloud Run Deployment (`docs/deployment/gcp-cloud-run.md`)](./docs/deployment/gcp-cloud-run.md) — Container build, Cloud Build pipeline, and production operations runbook.