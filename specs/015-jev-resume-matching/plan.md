# Implementation Plan: Jev Job-to-Resume Matching & Redesigned Artemis Cards

**Branch**: `015-jev-resume-matching` | **Date**: 2026-10-07 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `/specs/015-jev-resume-matching/spec.md`

## Summary

Refactor the job-to-resume matching engine to incorporate TypeSafe AI Jev ("System 1" structured decision engine) for sub-150ms candidate fit underwriting. Discovered postings are evaluated directly against candidate background using universal calibrated rubrics (`score`, `choice`, `noul`) to measure functional competency depth, assign defensibility verdicts, detect analogous skill equivalencies, flag ATS keyword vulnerability, and compute an objective 0–100 composite match score. All evaluated listings (including non-matches) are persisted to Firestore and rendered in a redesigned Artemis Kanban view featuring 0–100 score pills, analogous match tags, and an inbox filter toggle, adhering strictly to Azure Minimalist design tokens.

---

## Technical Context

**Language/Version**: TypeScript 5.8, Node.js 22 (ESM)  
**Primary Dependencies**: `@typesafe-ai/sdk`, `@google/genai`, `firebase-admin`, `react` 19, `lucide-react`, `motion` (Framer Motion), Tailwind CSS v4, `zod`  
**Storage**: Google Cloud Firestore (`user_profiles/{uid}/job_listings/{identityHash}`)  
**Testing**: Vitest 4.1 (`npm test`), Playwright 1.60 (`npm run test:e2e`), Promptfoo 0.123  
**Target Platform**: Google Cloud Run (Node.js Express backend), Modern evergreen desktop browsers (Vite React frontend)  
**Project Type**: Full-stack web application (Express API backend + React client)  
**Performance Goals**: < 300ms p50 Jev evaluation latency, < 1.5s total discovery sweep time for 20 candidates, 0ms optimistic UI transitions  
**Constraints**: Strict Azure Minimalist token compliance (`DESIGN.md`), fail-open zero-loss degradation on external API timeouts, sub-second Kanban renders  
**Scale/Scope**: Single-user personal tool deployed to GCP, thousands of evaluated job listings  

---

## Constitution Check

_GATE: Evaluated against `.specify/memory/constitution.md`._

| Principle | Status | Notes |
|---|---|---|
| **I. LangGraph Workflow Purity** | ✅ PASS | Background discovery operates with immutable snapshot context; supervisor conversational graphs use MemorySaver checkpointer. |
| **II. LLM Engineering Rigor** | ✅ PASS | Strict Zod validation on all Jev answers (`JevScoringBlockSchema`) and Gemini output schemas. Zero unverified text parsing. |
| **III. Graceful Degradation & Resilience** | ✅ PASS | Network timeouts or 429 errors degrade strictly to `UNSCORED` without throwing; omitted salary or memories renormalize proportionally without score penalties. |
| **IV. Continuous Refactoring & Decomposition** | ✅ PASS | Isolated Jev evaluator module (`src/server/lib/jev/`), clean scoring engine (`scoringEngine.ts`), and dedicated React custom hooks (`useJobPipeline.ts`). |
| **V. Continuous Validation (TDD)** | ✅ PASS | Vitest test suites for Jev evaluator, scoring engine, golden skill fixtures, and component tests; Playwright E2E coverage. |
| **VI. State Management & Render Optimization** | ✅ PASS | `React.memo` on `KanbanCard` and `JobListItem`; optimistic updates with rollback guards in `useJobPipeline`. |
| **VII. Surgical Feature Branching** | ✅ PASS | Working strictly on feature branch `015-jev-resume-matching`. |
| **VIII. Design System Adherence** | ✅ PASS | Azure Minimalist compliance (Epilogue typography, high-contrast white `#ffffff` / dark `#0b1120`, `#2563eb` primary, Framer Motion). |
| **IX. Phase Retrospective & Ticket Sync** | ✅ PASS | Retrospective block planned in `tasks.md` and synced as comment to Jira `AGY` board upon completion. |

---

## Project Structure

### Documentation (this feature)

```text
specs/015-jev-resume-matching/
├── spec.md                              # Approved feature specification
├── plan.md                              # This implementation plan
├── research.md                          # Phase 0 research & architectural decisions
├── data-model.md                        # Phase 1 entity models & Zod schemas
├── quickstart.md                        # Phase 1 runnable validation guide
├── contracts/
│   ├── jev-rubrics.contract.md         # Jev API questions & response contracts
│   └── job-pipeline-api.contract.md    # Artemis API endpoints & response schemas
└── checklists/
    └── requirements.md                  # Quality requirements checklist
```

### Source Code (repository root)

```text
src/
├── shared/
│   └── types.ts                         # DiscoveredJobListing, JevScoringBlock, JobScoringDetails
├── server/
│   ├── lib/
│   │   └── jev/
│   │       ├── typesafeClient.ts        # TypeSafeClient initialization with timeout/retry
│   │       ├── rubrics.ts               # Universal job underwriting questions (Score, Choice, Noul)
│   │       ├── jevEvaluator.ts          # DefaultJevEvaluator batched & isolated runner
│   │       └── jevEvaluator.test.ts     # Unit tests with hermetic fetch mocking
│   ├── agents/
│   │   └── job-finder/
│   │       ├── scoringEngine.ts         # Jev underwriting + Gemini narrative synthesis + 0-100 score
│   │       ├── scoringEngine.test.ts    # Scoring engine unit & proportionality tests
│   │       ├── scoringEngine.golden.test.ts # Labeled direct, adjacent, and mismatch golden fixtures
│   │       ├── jobFinderRunner.ts       # Discovery runner persisting all listings to Firestore
│   │       └── prompts.ts               # Gemini narrative prompts (advisorTake, market context)
│   └── api/
│       ├── routes.jobs.ts               # GET /api/jobs (includeNonMatches), PATCH, POST archive
│       └── jobTrackerService.ts         # Firestore CRUD supporting non-match queries & archiving
└── client/
    ├── components/
    │   ├── jobs/
    │   │   ├── KanbanCard.tsx           # Redesigned card: 0-100 score pill, analogous tags, ATS alerts
    │   │   ├── KanbanCard.test.tsx      # Card render & badge unit tests
    │   │   ├── JobListItem.tsx          # Redesigned list item for inbox view
    │   │   ├── JobDetailDrawer.tsx      # Drawer with itemized Jev diagnostic breakdown & requirements
    │   │   └── CandidateBackgroundFitCard.tsx # Detailed 5D fit & transferable rationale card
    │   └── views/
    │       ├── JobsView.tsx             # Kanban board with non-match filter toggle ("Show All")
    │       └── JobsView.test.tsx        # View & filtering unit tests
    └── hooks/
        └── useJobPipeline.ts            # Optimistic pipeline stage management with non-match support
```

---

## Complexity Tracking

_No constitution violations or architectural exceptions requested._
