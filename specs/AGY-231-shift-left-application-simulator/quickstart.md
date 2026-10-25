# Quickstart Validation Guide: AGY-231 — Shift-Left Application Simulator

**Feature**: `AGY-231-shift-left-application-simulator`  
**Branch**: `AGY-232-jev-resume-matching`  
**JIRA Epic**: [`AGY-231`](https://nicholas-ng.atlassian.net/browse/AGY-231)  
**Date**: 2026-10-14  

This guide details runnable scenarios to validate the Shift-Left Application Simulator, TypeSafe AI Jev System 1 screening, Gemini 3.8 Flash System 2 tailoring, Artemis Kanban cards, and the Application Simulator Drawer.

---

## 1. Prerequisites & Environment Setup

Verify environment variables in `.env.local` or test environment:

```bash
# TypeSafe AI Jev API configuration
export JEV_API_KEY="test-jev-key"
export JEV_MODEL="jev-latest"

# Google Gemini API configuration (Strictly gemini-3.8-flash for System 2 tailoring)
export GEMINI_API_KEY="test-gemini-key"
export GEMINI_PRIMARY_MODEL="gemini-3.8-flash"
export GEMINI_FALLBACK_MODEL="gemini-3.7-flash"
```

---

## 2. Unit & Integration Test Suites (Vitest)

### 2.1 TypeSafe AI Jev Thin Interface & Evaluation
Validates that `TypeSafeClient` and `DefaultJevEvaluator` interface executes screening rubrics (<150ms p50 / <300ms p95, <1500ms hard timeout) and stubs cleanly with `StubJevEvaluator`:
```bash
npx vitest run src/server/lib/jev/typesafeClient.test.ts
```

### 2.2 Shift-Left Application Simulator & Dual-Engine Orchestration
Validates:
- Substantive 0–100 composite scoring (Role Alignment max 50 pts + Functional Depth max 50 pts).
- Calibrated hiring committee verdicts against `SC-005` golden test fixtures (`crusoe-staff-tpm` $\rightarrow$ `stretch`, `nurse-manager-icu` $\rightarrow$ `direct_match`, `industrial-trades-lead` $\rightarrow$ `adjacent_match`, `unrelated-mismatch` $\rightarrow$ `mismatch`).
- Gated System 2 tailoring: qualifying roles (`direct_match`, `adjacent_match`, `stretch`) trigger Gemini 3.8 Flash (`maxConcurrency = 5`, `<3000ms p95` batch); `mismatch` roles skip System 2 with `tailoringPunchlist: []`.
- Edge-mode handling (`partial_thin_jd`, `provisional_no_resume`, `heuristic_fallback`) and unlisted compensation neutrality.
- ATS keyword screen diagnosis and verbatim truth guardrail guidance.
```bash
npx vitest run src/server/agents/job-finder/simulator.test.ts
npx vitest run src/server/agents/job-finder/tailoringAgent.test.ts
```

### 2.3 Job Finder Runner Discovery, API Routes, & Firestore Persistence
Validates end-to-end farming discovery sweep and job pipeline API:
- Multi-channel ingestion (Greenhouse, Lever, Ashby, Google Search Grounding, Exa within `DEFAULT_MAX_QUERIES = 20`).
- 30-day freshness and link reachability (`<3000ms` timeout, HTTP 404/410 and soft-404 rejection).
- Cross-lifecycle canonical deduplication (`identityHash`).
- Deterministic zero-LLM dealbreakers.
- Shift-Left Simulation before persistence.
- Yield counting: `maxYield` strictly caps qualifying listings, while non-qualifying mismatches are persisted alongside them with `tailoringPunchlist: []`.
- Express endpoints (`GET /api/jobs`, `PATCH /api/jobs/:identityHash/punchlist`, `POST /api/jobs/:identityHash/resimulate`).
```bash
npx vitest run src/server/agents/job-finder/jobFinderRunner.test.ts
npx vitest run src/server/api/routes.jobs.test.ts
npx vitest run src/server/api/jobTrackerService.test.ts
```

### 2.4 Artemis UI Components & Application Simulator Drawer
Validates:
- `KanbanCard.tsx`: Verdict pills (`Direct Match` in emerald, `Adjacent` in blue, `Stretch` in amber, `Mismatch` in slate), metadata triad (`Level · Location · Comp`), clean layout following `DESIGN.md`.
- `ApplicationSimulatorDrawer.tsx`: `<100ms` render, 4-step stepper (1. Hygiene & Dealbreakers $\rightarrow$ 2. Role & Depth Scoring $\rightarrow$ 3. ATS Keyword Screen $\rightarrow$ 4. Tailoring Punchlist), verdict empathy popover, interactive punchlist (`0/N marked done`), partial updates, re-simulation resetting punchlist progress, `"Upload CV to Simulate"` CTA when `provisional_no_resume`, and `"✨ Discuss with Atlas in Chat"` handoff.
```bash
npx vitest run src/client/components/jobs/KanbanCard.test.tsx
npx vitest run src/client/components/jobs/ApplicationSimulatorDrawer.test.tsx
npx vitest run src/client/components/views/JobsView.test.tsx
```

---

## 3. End-to-End Browser Flow (Playwright)

Run the Playwright E2E suite to verify live UI rendering, score badges, drawer expansion, and pipeline stage transitions:
```bash
npx playwright test e2e/artemisSimulator.spec.ts
```

---

## 4. Full Quality Gate Verification

Ensure all static analysis, live Jev smoke, prompt evaluation, and build gates pass before concluding:
```bash
npm run lint
npm run build
npm test
npm run smoke:jev
```
