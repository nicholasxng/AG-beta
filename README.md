# CareerAgent ── Your Personal Job Search Agency Suite

CareerAgent is a high-fidelity, full-stack workflow orchestrator configured to act as your very own, personal elite recruiting agency. Instead of navigating disorganized portals and cold-mailing recruiters, this application streamlines the end-to-end hunting process into a human-in-the-loop candidate development pipeline.

---

## 🌟 The Agency Workflow

CareerAgent coordinates three distinct, highly integrated specialized agents:

```
  📁 Base Resume
       │
       ▼
 🩺 [1. ACCOUNT PARTNER]  ────────► Dynamic Interview (Interactive Chat)
       │                         │
       ▼                         ▼
 📝 Profile Canvas     ═════════► Strategic Profile Sync (95%+ Readiness)
       │
       ▼
 🌐 [2. RECRUITER AGENT] ──────► Multi-source Web Crawlers (Preset Intervals)
       │                         │
       ▼                         ▼
 🎯 Curated Match Board ◄════════╝ Company Deep-Dives & Clarifying Qs
       │
       ▼ (Pass to Writer)
 ✍️ [3. RESUME LAB WRITER] ────► ATS-Beating Dynamic Diff Analysis & Rewriting
```

### 1. The Account Partner

- **Resume Ingestion Engine**: Drag-and-drop structural parser scans your historical credentials, immediately aligning your technical competency clusters.
- **Conversational Profiler**: Conducts a focused diagnostic interview to extract high-impact performance metrics, technical architecture decisions, and team leadership traits.
- **Dynamic Profile Canvas**: Keeps a real-time ledger of your updated credentials, readiness score, and automated AI-verified milestone notations.

### 2. The Smart Recruiter Web Crawler

- **Crawl Automation**: Scans aggregated tech boards (e.g., LinkedIn, Indeed, TechCrunch) on on-demand triggers or customizable preset intervals (Daily, Real-time, Weekly).
- **Relevance Rating**: Scores roles based on cultural preferences and technical stacks, displaying clear bullet points on _Why You Fit_.
- **Clarifying Questions**: Prompts you to fill in specific profile gaps identified in target job descriptions to boost your matching rate (+8% Match applied dynamically upon responding).

### 3. The ATS Resume Lab Writer

- **Real-time Tailoring**: Automatically feeds match parameters and credentials into the Resume Tailoring engine, performing contextual re-drafts via the Gemini-powered `/api/tailor/resume` backend.
- **Interactive Diff Panel**: Displays clear comparison panels highlighting suggested updates, original phrasing, and expert ATS parsing logic.
- **Granular Integration Control**: Accept or reject suggestions button-by-button, modifying raw experience bullets in real-time.

---

## 🛠️ Stack & Infrastructure Architecture

- **Frontend**: React (Vite), Tailwind CSS, Lucide Icons, and `motion` layout transitions.
- **Backend**: Express Server (`server.ts`) hosting API proxy endpoints and serving compiled static builds in production.
- **Orchestration**: LangGraph (`StateGraph`, `MemorySaver`) for executing multi-agent workflows and managing state via human-in-the-loop interrupts.
- **Data & Storage**: Firebase Firestore for candidate profiles and search briefs, and Firebase Storage for master resume PDFs.
- **Models & SDKs**: LangChain & `@google/genai` TypeScript SDK with dual-tier fallback architecture (`GEMINI_PRIMARY_MODEL` and `GEMINI_FALLBACK_MODEL`).
- **Design Framework**: Azure Minimalist design pairing elegant "Epilogue" display typography with high-contrast minimalist styling.

---

## 🚀 Dev Setup & Executions

1. **Install Dependencies**:

   ```bash
   npm install
   ```

2. **Configure Environment Variables**:
   Create a local `.env` matching `.env.example`:

   ```env
   GEMINI_API_KEY="your-gemini-api-key"
   APP_URL="http://localhost:3000"
   GEMINI_PRIMARY_MODEL="gemini-3.7-flash"
   GEMINI_FALLBACK_MODEL="gemini-3.6-flash"
   ```

3. **Start Development Server**:
   Launches the dual Express-Vite middleware on port `3000`:

   ```bash
   npm run dev
   ```

4. **Verify Health & Type Integrity**:
   Run our configured static analysis toolchain to ensure type safety:

   ```bash
   npm run lint
   ```

5. **Run Tests**:
   Execute our comprehensive test suites. We use Vitest for unit/integration tests and Playwright for full E2E user journeys:

   ```bash
   npx vitest run
   npx playwright test
   ```

6. **Build for Production**:
   Compiles frontend assets to `dist/` and compiles the Node backend entrypoint into `dist/server.cjs` via `esbuild`:
   ```bash
   npm run build
   ```
