# Atlas — AI Account Partner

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
    • Recruiter-First Substantive Scoring (Role Defensibility + Demonstrated Competencies)
    • One-Click "Discuss with Atlas" Copilot Handoff
    • Closed-Loop Dealbreaker Distillation (SearchBrief + Mem0)
       │
       ▼
 ⚡ [PHEME MARKET INTELLIGENCE]
    • Dedicated 3-Tier Executive War Room (Ambient Signals, On-Demand Deep Dives, Pre-Call Cheat Sheets)
    • "So What?" Relevance Gate & Source Hierarchy (Primary, Industry Press, Community)
    • In-Chat Article & URL Single-Pass Distillation (Gemini 1M+ Context)
    • In-Place Sectional Locality & Zero-Pollution Atlas Handoff
```

- **Diagnostic Profiling**: Conversational Socratic extraction of technical architecture decisions, performance metrics, and cultural non-negotiables.
- **1:1 Search Brief Narrative Engine**: Real-time LLM narrative synthesis representing candidate positioning, target roles, working conditions, and compensation floors.
- **Interactive Profile Canvas & Matrix**: Live synchronization between conversational chat, structured profile state, and Markdown brief exports.
- **Long-Term Semantic Memory**: Integrated with Mem0 SaaS and Firestore checkpointers to retain candidate preferences across sessions.
- **Autonomous Background Job Finder Agent (Artemis)**: Non-interactive background discovery supervised by Atlas. Combines Exa Neural ATS Search across major hiring platforms (Greenhouse, Lever, Ashby), direct ATS board adapters, and Google Search Grounding failover with strict financial cost governance (<$0.01/run).
- **Autonomous Market Intelligence Agent (Pheme — AGY-204 / AGY-215)**: Dedicated intelligence view monitoring company hiring velocity, leadership reorganizations, and verified employer updates powered by Exa Neural Search and Google Search Grounding. Features 4-state asynchronous research missions compiling structured 4-part interview positioning playbooks, plus in-chat URL/article distillation with paywall detection and prompt injection isolation.
- **Executive Market Intelligence & Strategic Advisor Take**: Enriches candidate job cards with real-time company funding context (Series A–D, Unicorn, Public) and 3-bullet personalized strategic advisor takes synthesized directly from candidate career memories.
- **Recruiter-First Dual-System Scoring (ADR-009)**: Two-phase cognitive underwriting pipeline:
  1. *System 1 (TypeSafe AI Jev-1.13.0)*: High-speed (<150ms) probabilistic role defensibility gate. Enforces a Pure Verdict Gate (`exceptional_direct_hire` $\le 50$ pts, `defensible_adjacent_hire` $\le 35$ pts, non-qualifying = 0 pts with zero transient tombstones).
  2. *System 2 (Google Gemini)*: Evaluates demonstrated technical competency depth ($\le 50$ pts) and synthesizes 3-bullet internal recruiter positioning takeaways (`advisorTake`). Logistical dimensions (compensation, location, culture) are recorded as 0-weight neutral reviewer context.
- **Interactive Job Application Tracker (AGY-158)**: Live Kanban pipeline with optimistic drag-and-drop transitions, aging/unread indicators, application checklists, interview round scheduler, and private notes.
- **Atlas Chat Copilot Handoff**: Instant split-screen consultation from any job card, drawer, or market intelligence signal with prompt-pure context automatically injected into Atlas's active prompt.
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
| **Backend** | Express (`server.ts`), Google GenAI SDK, LangChain, TypeSafe AI SDK (`@typesafe-ai/sdk`) |
| **Orchestration** | LangGraph (`StateGraph` + `FirestoreSaver`) + Background Agent Kit (`_agent-kit`) |
| **Search & Discovery** | Exa Neural Search (`exa-js`) + Google Search Grounding + Direct ATS Adapters |
| **Persistence** | Cloud Firestore (`user_profiles/{uid}/job_listings`, `market_signals`), Firebase Admin SDK |
| **Memory** | Cloud Firestore (thread state & checkpoints) + Mem0 SaaS (semantic memory) |
| **Security & Privacy** | Zod schema validation, Bearer token auth, PII search assertion, redirect/SSRF guards |
| **QA & Evals** | Vitest (unit/integration) + Playwright (E2E) + Promptfoo (LLM prompt evals) |

### 🧭 Feature & Tooling Ecosystem Matrix

The matrix below details which external tools, AI models, search providers, and data stores power each major capability across the platform:

| Feature / Subsystem | Primary Capabilities | Core Tools & Frameworks | Packages & Services | Architectural Implementation |
| :--- | :--- | :--- | :--- | :--- |
| **Atlas (Account Partner)** | Socratic onboarding, 1:1 Search Brief synthesis, profile matrix extraction, copilot handoff, agent dispatch | LangGraph, Google Gemini, Mem0, Firestore, SSE | `@langchain/langgraph`, `@google/genai` (`gemini-3.8-flash`), `FirestoreSaver`, `Mem0 SaaS` | Drives multi-turn conversational interview with Human-in-the-Loop (`interruptBefore`) pauses. Streams delta updates via SSE. Checkpoints thread state to Firestore and extracts long-term semantic career preferences into Mem0. Dispatches Artemis and Pheme missions via LangChain tools. |
| **Artemis (Job Discovery Agent)** | Autonomous ATS sweeps, Recruiter-First Dual-System underwriting (System 1 Jev + System 2 Gemini), dealbreaker filtering, executive advisor take | TypeSafe AI Jev, Exa Neural Search, Google Search Grounding, Direct ATS, Gemini, Agent Kit | `@typesafe-ai/sdk` (Jev Decision Engine), `exa-js`, `@google/genai` (Search Grounding & Gemini 3.8), `_agent-kit` (`leaseLock`, `executionRecordWriter`), Firestore, Mem0 | Queries Greenhouse, Lever, and Ashby job postings via Exa neural search (capped at 10 results, <$0.01/run) with automatic failover to Google Search Grounding. Strips candidate PII before querying. Evaluates listings via a two-phase underwriting pipeline: System 1 (TypeSafe Jev, <150ms probabilistic role defensibility gate) and System 2 (Gemini qualitative recruiter persona generating 3-bullet executive advisor takes), blended 50/50 into a defensible composite match score. Employs Firestore lease locks to prevent concurrent runs. |
| **Artemis Job Tracker** | 5-stage Kanban board, interview round scheduler, match breakdown drawers, closed-loop dealbreaker distillation | React 19, Framer Motion, Tailwind CSS v4, FeedbackDistiller, Firestore, Mem0 | `motion`, `lucide-react`, `@/server/api/feedbackDistiller`, `Cloud Firestore`, `Mem0 SaaS` | Optimistic drag-and-drop pipeline (Inbox → Saved → Applied → Interviewing → Offer) with Azure Minimalist styling. Archiving rejected jobs distills negative feedback into `SearchBrief` exclusions in Firestore and dealbreaker memories in Mem0, permanently pruning bad future matches. |
| **Pheme (Market Intelligence)** | Ambient market signal sweeps, 4-state asynchronous research missions, interview playbooks, in-chat URL distillation | Exa Neural Search, Google Search Grounding, Gemini 1M+, Link Checker, Agent Kit | `exa-js`, `@google/genai`, `_agent-kit` (`leaseLock`), `fetchWithRedirectGuard`, `link_checker.ts`, Firestore | Sweeps target company hiring velocity, leadership changes, and funding rounds via Exa neural search and Google Grounding. Executes background research missions compiling 4-part interview playbooks (The Standard, Modern Edge, Dated Traps, Candidate Positioning). Single-pass Gemini 1M+ context distills web articles safely inside `<UNTRUSTED_EXTERNAL_WEB_CONTENT>` delimiters. |
| **Profile Canvas & Narrative Engine** | Interactive candidate profile, live matrix scoring, Markdown export, visual diffing | React 19, Zustand, React Markdown, React Diff Viewer, Zod | `zustand`, `react-markdown`, `react-diff-viewer-continued`, `zod`, Firestore | Provides live bidirectional synchronization between conversational chat, structured profile state, and Markdown export. Displays visual diffs during Socratic updates, backed by strict Zod schema validation. |
| **Shared Search & Safety Services** | Multi-provider search routing, circuit breaking, PII sanitization, URL parsing | ProviderCircuitBreaker, PiiGuard, UrlUtils, LinkChecker | `src/server/lib/search/`, `src/server/lib/link_checker.ts` | Centralized search layer shared across Artemis and Pheme. Features per-run circuit latching (trips on HTTP 429), pre-flight candidate PII sanitization, canonical ATS domain extraction, and SSRF/redirect defenses. |
| **QA, Testing & Verification** | Unit, component, and integration tests, E2E browser journeys, prompt evals, live CLI smoke runners | Vitest, Playwright, Promptfoo, MSW, TSX | `vitest` (V8 coverage), `@playwright/test`, `promptfoo`, `msw`, `scripts/smoke-exa-artemis.ts` | Enforces 80%+ line/statement coverage across client/server/shared layers; runs Playwright browser flows; runs automated Promptfoo prompt evals for schema compliance, regression, and injection defense; provides CLI runners for live Exa discovery verification. |
| **Cloud Deployment & DevOps** | Containerization, CI/CD presubmit, automated deploy, secret management, IaC | Docker, Cloud Run, Cloud Build, Secret Manager, Terraform | `Dockerfile`, `cloudbuild.yaml`, `gcloud secrets`, `terraform/` | Production cloud-native continuous deployment to GCP Cloud Run with automated presubmit checks, secret injection for API keys (`EXA_API_KEY`, `GEMINI_API_KEY`, etc.), automated health check probes (`GET /api/health`), and declarative Terraform blueprints. |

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
GEMINI_PRIMARY_MODEL="gemini-3.8-flash"
GEMINI_FALLBACK_MODEL="gemini-3.7-flash"
MEM0_ATLAS_API_KEY="your-mem0-api-key" # Used for long-term semantic memory

# TypeSafe AI Jev Decision Engine (System 1 role defensibility underwriting for Artemis job scoring)
JEV_API_KEY="your-typesafe-api-key" # Also accepts TYPESAFE_API_KEY

# Exa Neural Search (Primary neural discovery engine for Artemis ATS job sweeps & Pheme Market Intelligence missions)
EXA_API_KEY="your-exa-api-key"

# Google Search Grounding (Fallback web discovery & live search grounding for Artemis & Pheme)
GEMINI_GROUNDING_API_KEY="your-gemini-grounding-api-key"
GEMINI_GROUNDING_MODEL="gemini-3.8-flash"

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
| **Unit & Integration** | `npm test` | Runs 113 Vitest test suites (1,091 passed tests, 1 skipped) across client, server, and shared |
| **Coverage Gate** | `npm run test:coverage` | Runs full suite with V8 coverage enforcement ($\ge 80\%$ lines, $\ge 80\%$ statements) |
| **Type Check** | `npm run lint` | Runs `tsc --noEmit` across the entire codebase |
| **Production Build** | `npm run build` | Compiles Vite client assets & Node server bundle (`dist/server.cjs`) |
| **End-to-End** | `npm run test:e2e` | Runs Playwright browser journeys (onboarding, market intel, chat flows) |
| **Prompt Evals** | `npm run eval:prompts` | Runs Promptfoo evaluation testing JSON schema, transferable reasoning, and injection defense |
| **Eval Dashboard** | `npm run eval:view` | Launches local browser dashboard (`http://localhost:15500`) for prompt inspection |
| **Exa Smoke Runner** | `npm run smoke:exa` | Live CLI runner testing Exa neural discovery, link checker, dealbreakers & 5D scoring |

> **Automated Quality Gates:** Every pull request runs the GitHub Actions Presubmit suite (`.github/workflows/pr-checks.yml`) testing Gitleaks secret scanning, TypeScript compilation, Vitest coverage thresholds, and production Vite/esbuild bundle generation. Production deployments to Cloud Run via Cloud Build execute an automated post-deploy health check probe (`GET /api/health`). See the [Testing Strategy](./docs/agent-guidelines/testing-strategy.md) for architectural details.

---

## 📖 Documentation & Guides

- [Prompt Evaluation Guide (`evals/README.md`)](./evals/README.md) — Architecture, custom provider design, and authoring guidelines for Promptfoo LLM prompt evaluation suites.
- [System Architecture (`docs/designs/system-architecture.md`)](./docs/designs/system-architecture.md) — Complete end-to-end topology, data flows, multi-channel discovery engine, and Pheme market intelligence.
- [UI & UX Patterns Contract (`docs/designs/ui-patterns.md`)](./docs/designs/ui-patterns.md) — Azure Minimalist layout patterns, chat ergonomics, and Kanban hydration feedback gates.
- [Architectural Decision Records (`docs/adr/`)](./docs/adr/) — ADRs 001–009 covering Search Brief Extraction, Multi-Agent Boundaries, State Scoring, Exa Neural Discovery, Market Intel View Relocation, and Jev Decision Engine Underwriting.
- [ADR-009: TypeSafe AI Jev Decision Engine Underwriting (`docs/adr/009-jev-scoring-engine.md`)](./docs/adr/009-jev-scoring-engine.md) — Two-phase Recruiter-First scoring pipeline combining System 1 probabilistic defensibility with System 2 qualitative advisor reasoning.
- [Pheme Market Intelligence Specification (`specs/AGY-204-pheme-market-intel/spec.md`)](./specs/AGY-204-pheme-market-intel/spec.md) — AGY-204 Feature Specification, User Stories & Acceptance Criteria.
- [Pheme Market Intelligence Implementation Plan (`specs/AGY-204-pheme-market-intel/plan.md`)](./specs/AGY-204-pheme-market-intel/plan.md) — Complete component phasing and work breakdown.
- [Pheme Quickstart & Testing Guide (`specs/AGY-204-pheme-market-intel/quickstart.md`)](./specs/AGY-204-pheme-market-intel/quickstart.md) — Manual sweep triggering, mission curls, and test suites.
- [Artemis Job Tracker Pipeline (`specs/AGY-158-artemis-jobs-tracker/spec.md`)](./specs/AGY-158-artemis-jobs-tracker/spec.md) — AGY-158 Feature Specification & Verification.
- [Background Job Finder Agent (`specs/AGY-132-job-search-agent/spec.md`)](./specs/AGY-132-job-search-agent/spec.md) — AGY-132 Feature Specification and Architecture.
- [Job Finder Quickstart & Testing (`specs/AGY-132-job-search-agent/quickstart.md`)](./specs/AGY-132-job-search-agent/quickstart.md) — Smoke runner, environment knobs, and drift pins.
- [Design System (`DESIGN.md`)](./DESIGN.md) — Azure Minimalist UI specifications and typography rules.
- [Agent Guidelines (`AGENTS.md`)](./AGENTS.md) — Engineering principles, test strategy, and skill maps.
- [GCP Cloud Run Deployment (`docs/deployment/gcp-cloud-run.md`)](./docs/deployment/gcp-cloud-run.md) — Container build, Cloud Build pipeline, and production operations runbook.
- [GCP Infrastructure as Code / Terraform Blueprint (`terraform/README.md`)](./terraform/README.md) — Declarative Terraform blueprint for disaster recovery and cloud resource recreation.
