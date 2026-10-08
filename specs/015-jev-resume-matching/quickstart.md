# Quickstart Validation Guide: Jev Job Matching & Artemis Job Cards

**Feature**: `015-jev-resume-matching`  
**Date**: 2026-10-07  
**Branch**: `015-jev-resume-matching`

This guide details runnable scenarios to validate the Jev scoring engine, analogous skill evaluation, non-match persistence, and redesigned Artemis job cards.

---

## 1. Prerequisites & Environment Setup

Verify that environment variables are set in `.env.local` or testing environment:

```bash
# TypeSafe AI Jev API configuration
export TYPESAFE_API_KEY="test-or-live-typesafe-key"
export JEV_MODEL="jev-latest"

# Google Gemini API configuration
export GEMINI_API_KEY="test-or-live-gemini-key"
```

Install dependencies if needed:
```bash
npm install
```

---

## 2. Unit & Integration Test Suites

### 2.1 Jev Evaluator & Rubrics Verification
Validates that `DefaultJevEvaluator` evaluates candidate context against job postings and correctly produces typed `score`, `noul`, and `choice` answers:
```bash
npx vitest run src/server/lib/jev/jevEvaluator.test.ts
```

### 2.2 Scoring Engine & 0–100 Composite Score
Tests the 0–100 composite formula, defensibility point scaling, competency depth conversion, and proportional renormalization:
```bash
npx vitest run src/server/agents/job-finder/scoringEngine.test.ts
```

### 2.3 Head-to-Head & Golden Transferable Skills Benchmarks
Verifies that:
- Direct matches (e.g. Go/Kafka $\rightarrow$ Go/Kafka) qualify with high scores (≥85%).
- Known-adjacent transferable candidates (e.g. Go/Kafka $\rightarrow$ Java/Flink) are recognized as `defensible_adjacent_hire` and qualify (70–80%).
- Real mismatches (e.g. Sales Ops Manager $\rightarrow$ Principal Distributed Systems) score <30% (`indefensible_mismatch`).
```bash
npx vitest run src/server/agents/job-finder/scoringEngine.golden.test.ts
```

### 2.4 Artemis UI Components & Redesigned Cards
Tests rendering of redesigned `KanbanCard`, `JobListItem`, `JobDetailDrawer`, and the non-match toggle in `JobsView`:
```bash
npx vitest run src/client/components/jobs/KanbanCard.test.tsx
npx vitest run src/client/components/jobs/JobDetailDrawer.test.tsx
npx vitest run src/client/components/views/JobsView.test.tsx
```

---

## 3. End-to-End Browser Flow (Playwright)

Run the Playwright E2E suite to verify live UI rendering, score badges, drawer expansion, and pipeline stage transitions:
```bash
npx playwright test e2e/qaEvidenceCapture.spec.ts
```

---

## 4. Full Quality Gate Verification

Ensure all static analysis and build gates pass before concluding the phase:
```bash
npm run lint
npm test
npm run build
```
