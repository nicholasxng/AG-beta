# Atlas

[![Version](https://img.shields.io/badge/version-1.2.0-blue.svg)](./package.json)
[![Tests](https://img.shields.io/badge/tests-1%2C200%2B%20passed-success.svg)](./package.json)
[![Stack](https://img.shields.io/badge/stack-React%2019%20%7C%20LangGraph%20%7C%20TypeScript-6366f1.svg)]()
[![License](https://img.shields.io/badge/license-Private-gray.svg)]()

> **Human-in-the-Loop Candidate Intelligence Platform**  
> Atlas acts as an elite executive recruiter—diagnostically profiling your career history, dynamically synthesizing your 1:1 Search Brief, autonomously discovering high-fit roles, and pre-flighting applications with real-time ATS simulation.

---

## ⚡ Quickstart

### 1. Install Dependencies
```bash
npm install
```

### 2. Configure Environment
Copy `.env.example` to `.env`:
```bash
cp .env.example .env
```

Ensure the following core variables are configured in `.env`:
```env
# Application Host URL
APP_URL="http://localhost:3000"

# Core AI & Semantic Memory
LLM_PROVIDER="opencode"
OPENCODE_API_KEY="your-opencode-go-api-key"
OPENCODE_PRIMARY_MODEL="your-primary-model-id"
OPENCODE_FALLBACK_MODEL="your-fallback-model-id"
MEM0_ATLAS_API_KEY="your-mem0-api-key"

# ATS Simulation
JEV_API_KEY="your-jev-api-key"

# Search & Market Intelligence
EXA_API_KEY="your-exa-api-key"
GEMINI_GROUNDING_API_KEY="your-gemini-grounding-api-key"

# Client Firebase Configuration (Required for browser Auth & Firestore)
VITE_FIREBASE_API_KEY="your-api-key"
VITE_FIREBASE_AUTH_DOMAIN="your-project.firebaseapp.com"
VITE_FIREBASE_PROJECT_ID="your-project-id"
VITE_FIREBASE_STORAGE_BUCKET="your-project.firebasestorage.app"
VITE_FIREBASE_MESSAGING_SENDER_ID="your-sender-id"
VITE_FIREBASE_APP_ID="your-app-id"
```

### 3. Launch Dev Server
```bash
npm run dev
```
Open [http://localhost:3000](http://localhost:3000) to begin the diagnostic interview.

---

## 🧭 Workflow

```
   [Resume PDF or Manual Input]
                │
                ▼
   Diagnostic Socratic Interview
                │
                ▼
   Strategic Search Brief & Profile Canvas
                │
        ┌───────┴───────┐
        ▼               ▼
   Job Discovery   Market Intelligence
    • ATS sweeps    • Company hiring velocity
    • 5D fit score  • Leadership updates
    • Kanban board  • Strategic interview playbooks
        │
        ▼
   Application Simulator (ATS Pre-Flight)
    • Pre-submission screen diagnosis
    • Missing keyword & qualification gap analysis
    • Actionable resume tailoring punchlist
```

---

## 🌟 Key Capabilities

- **Diagnostic Career Profiling**: Multi-turn Socratic interview extracting technical architecture depth, performance metrics, and cultural non-negotiables via SSE streaming.
- **Dynamic Search Brief**: Live 1:1 positioning narrative synchronized in real time with an interactive Profile Canvas and Markdown exports.
- **Autonomous Job Discovery**: Background sweeps across Greenhouse, Lever, and Ashby using Exa Neural Search and Google Search Grounding with strict cost controls.
- **Application Simulator & ATS Pre-Flight**: Pre-submission ATS screen emulation via Typesafe AI Jev. Surfaces qualification gaps, bridges analogous experience, and generates a resume tailoring punchlist in an interactive drawer before applying.
- **Market Intelligence**: Real-time employer hiring velocity, leadership changes, funding updates, deep-dive interview playbooks, and in-chat article distillation.
- **Interactive Kanban & Copilot Handoff**: Optimistic 5-stage pipeline tracking (Inbox → Saved → Applied → Interviewing → Offer) with instant split-screen consultation ("Discuss with Atlas") from any job card or market signal.
- **Closed-Loop Feedback**: Archiving rejected jobs distills dismissal reasons into search exclusions and semantic memory, continuously refining future matches.

---

## 🛠️ Stack & Architecture

| Layer | Technology |
|---|---|
| **Frontend** | React 19, Vite 6, Tailwind CSS v4, Motion (Framer Motion v12), Lucide icons |
| **Backend & Orchestration** | Node.js, Express (`server.ts`), LangGraph (`StateGraph`), Google GenAI SDK |
| **Search & Discovery** | Exa Neural Search (`exa-js`), Google Search Grounding |
| **ATS Pre-Flight Simulation** | Typesafe AI Jev SDK (`@typesafe-ai/sdk`), SystemOne ATS Emulation |
| **Database & Checkpointing** | Cloud Firestore, Firebase Admin SDK |
| **Long-Term Memory** | Mem0 SaaS (Semantic Memory) |
| **File Storage** | Firebase Storage (Resume PDFs) |
| **Quality & Evaluation** | Vitest, Playwright, Promptfoo |
| **Infrastructure & Cloud** | GCP Cloud Run, Cloud Build, Docker, Terraform |

> **Automated Deployment:** Continuous deployment is automated via Google Cloud Build on every push to `main`, deploying containerized builds directly to GCP Cloud Run with automated health check verification.

*For deep architectural diagrams and data flows, see the [System Architecture Guide](./docs/designs/system-architecture.md).*

---

## 🧪 Testing & Verification

Atlas maintains strict test-driven quality gates across 115+ test suites:

| Command | Target | Description |
|---|---|---|
| `npm test` | **Unit & Integration** | Runs Vitest across client, server, and shared (1,200+ passing tests) |
| `npm run test:coverage` | **Coverage Gate** | Enforces $\ge 80\%$ line and statement coverage |
| `npm run lint` | **Type Check** | Runs `tsc --noEmit` across entire project |
| `npm run test:e2e` | **End-to-End** | Playwright browser journeys (onboarding, Kanban, market intel) |
| `npm run eval:prompts` | **Prompt Evals** | Automated Promptfoo evaluation for JSON schema & injection safety |
| `npm run smoke:exa` | **Job Discovery Smoke** | Live CLI runner testing neural discovery and 5D scoring |
| `npm run smoke:jev` | **ATS Simulator Smoke** | Live CLI runner testing Typesafe AI Jev ATS integration |

---

## 📖 Key Documentation

- [Changelog](./CHANGELOG.md) — Version release notes and change history across all releases.
- [System Architecture](./docs/designs/system-architecture.md) — End-to-end topology, data contracts, and agent boundaries.
- [Design System (`DESIGN.md`)](./DESIGN.md) — Azure Minimalist UI specifications.
- [Application Simulator Specification](./specs/AGY-231-shift-left-application-simulator/spec.md) — ATS simulation engine & acceptance criteria.
- [Market Intelligence Specification](./specs/AGY-204-pheme-market-intel/spec.md) — Market intelligence agent specification.
- [Prompt Evaluation Guide](./evals/README.md) — Promptfoo eval architecture and authoring.
- [Local Developer & Agent Skills Setup](./docs/dev-setup.md) — Installing and syncing external agent skills (`agency-agents`, SpecKit) across macOS and Windows.
