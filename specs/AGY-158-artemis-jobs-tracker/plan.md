# Implementation Plan: Artemis Job Application Tracker & Pipeline Integration

**Branch**: `009-artemis-jobs-tracker` | **Date**: 2026-08-28 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `specs/AGY-158-artemis-jobs-tracker/spec.md`

---

## Summary

Promote the validated Kanban job tracker prototype on branch `009-artemis-jobs-tracker` (`JobsView.tsx`, `KanbanCard.tsx`, `JobDetailDrawer.tsx`, `ArchiveJobModal.tsx`) from local mock arrays to a live, end-to-end persisted pipeline. 

All job listing persistence is mediated by new server-side Express REST endpoints (`GET /api/jobs`, `PATCH /api/jobs/:identityHash`, `POST /api/jobs/:identityHash/archive`) utilizing the **Firebase Admin SDK** to strictly honor Firestore security rules. Client state is managed by a custom `useJobPipeline` hook supporting 60fps optimistic stage transitions with automatic rollback on network failure. Copilot handoff is formalized via a typed `jobContext` schema injected into `POST /api/chat` and Atlas's `SupervisorWorkflow` (`src/server/agents/account-partner/AccountPartner.ts`). Rejection feedback is parsed by a distillation service into deterministic `SearchBrief` exclusions and Mem0 semantic memory.

---

## Technical Context

**Language/Version**: TypeScript 5.x, Node.js 20+  
**Primary Dependencies**: React 19, Express 4, LangGraph, Firebase Admin SDK (`firebase-admin`), Framer Motion (Motion 12), Lucide React, Zod  
**Storage**: Cloud Firestore (`user_profiles/{uid}/job_listings/{identityHash}`) + Mem0 SaaS (semantic dealbreaker memory)  
**Testing**: Vitest 4.x (JSDOM client tests, Node server tests), Supertest  
**Target Platform**: Web application (localhost-first Express API + Vite React SPA)  
**Project Type**: Full-stack web service & interactive SPA  
**Performance Goals**: Sub-50ms perceived UI latency for card moves (optimistic updates); 60fps Framer Motion layout transitions; <200ms API response time for pipeline updates  
**Constraints**: Zero client-side direct Firestore writes for job listings (must use server-side Admin SDK to comply with security rules); 100% backward compatibility with `DiscoveredJobListingSchema`  
**Scale/Scope**: Single-user localhost-first architecture (~50–200 active tracked jobs per candidate); 5 pipeline stages + archive  

---

## Constitution Check

_GATE: Evaluated against `.specify/memory/constitution.md`._

| Principle | Status | Architectural Compliance |
|---|---|---|
| **I. LangGraph Workflow Purity** | **PASS** | `jobContext` is injected as a first-class typed field into turn state; no ad-hoc prompt string hacking or log parsing. |
| **II. LLM Engineering Rigor** | **PASS** | Strict TypeScript and Zod schemas govern `jobContext`, `ArchiveFeedback`, and `TrackedJobApplication`. |
| **III. Graceful Degradation & Resilience** | **PASS** | Optimistic UI transitions feature automatic rollback on server error with user-facing toast alerts. External ATS links open safely in external tabs. |
| **IV. Continuous Refactoring & Decomposition** | **PASS** | State and API logic extracted into `useJobPipeline.ts` and `jobTrackerService.ts`, avoiding monolithic component files. |
| **V. Continuous Validation (TDD)** | **PASS** | Comprehensive Vitest coverage for the hook, Express routes, and component views; `npm run lint` and `npx vitest run src/client` pass with 0 errors. |
| **VI. State Management & Optimization** | **PASS** | Ephemeral drag state isolated inside `useJobPipeline` to prevent application-wide re-renders. |
| **VII. Surgical Feature Branching** | **PASS** | All changes isolated cleanly on branch `009-artemis-jobs-tracker`. |
| **VIII. Design System Adherence** | **PASS** | Retains 100% of validated Azure Minimalist design tokens (Epilogue font, high contrast, `#2563eb` primary, subtle container grays). |
| **IX. Phase Retrospective & Ticket Sync** | **PASS** | Execution retrospectives will be recorded in `tasks.md`. |

---

## Project Structure

### Documentation (`specs/AGY-158-artemis-jobs-tracker/`)
```text
specs/AGY-158-artemis-jobs-tracker/
├── spec.md              # Feature specification
├── plan.md              # Implementation plan (this document)
├── research.md          # Phase 0: Technical decisions & research
├── data-model.md        # Phase 1: Entity models, schemas & state machine
├── quickstart.md        # Phase 1: End-to-end verification guide
├── contracts/
│   └── jobs-api.yaml    # Phase 1: OpenAPI 3.1 contract specification
└── tasks.md             # Phase 2: Actionable, dependency-ordered tasks
```

### Source Code Organization

```text
src/
├── client/
│   ├── components/
│   │   ├── jobs/
│   │   │   ├── KanbanCard.tsx         # [REUSE & PROMOTE] Stage picker, Atlas CTA, archive trigger
│   │   │   ├── KanbanColumn.tsx       # [REUSE & PROMOTE] Column header, card stack
│   │   │   ├── JobDetailDrawer.tsx    # [REUSE & PROMOTE] 5-dimension score bars, tracker, notes
│   │   │   └── ArchiveJobModal.tsx    # [REUSE & PROMOTE] 7-reason chips, memory sync toggle
│   │   └── views/
│   │       ├── JobsView.tsx           # [MODIFY] Hydrate from useJobPipeline hook
│   │       └── JobsView.test.tsx      # [UPDATE] Test live hook integration
│   ├── hooks/
│   │   └── useJobPipeline.ts          # [NEW] Custom hook for fetch, optimistic moves, auto-appliedDate
│   └── types/
│       └── jobs.ts                    # [REUSE & EXPAND] Domain models & UI config
└── server/
    ├── api/
    │   ├── routes.ts                  # [MODIFY] Register /api/jobs routes & jobContext in /api/chat
    │   ├── jobTrackerService.ts       # [NEW] Persistence & query methods using adminDb
    │   └── feedbackDistiller.ts       # [NEW] Distills archive feedback to SearchBrief & Mem0
    └── agents/
        └── account-partner/
            └── AccountPartner.ts      # [MODIFY] Ingest jobContext into SupervisorWorkflow turn state
```

---

## Phased Implementation Architecture

### Phase 1: Server-Side Persistence & REST Endpoints
1. Create `src/server/api/jobTrackerService.ts`:
   - Use `adminDb` from `src/server/api/lib/firestore-admin.ts` to query `user_profiles/{uid}/job_listings`.
   - `getTrackedJobs(uid, options)`: Read all non-archived or stage-filtered listings.
   - `updateJobListing(uid, identityHash, updates)`: Update stage, notes, interviews, checklist. If `stage === 'applied'` and `!appliedDate`, auto-set `appliedDate = new Date().toISOString()`.
   - `archiveJobListing(uid, identityHash, feedback)`: Set `presentationStatus = 'DISMISSED'`, `stage = 'archived'`, or delete document if `permanentDelete: true`.
2. Register endpoints in `src/server/api/routes.ts`:
   - `GET /api/jobs`: Auth-protected handler calling `getTrackedJobs`.
   - `PATCH /api/jobs/:identityHash`: Auth-protected handler with input validation calling `updateJobListing`.
   - `POST /api/jobs/:identityHash/archive`: Auth-protected handler calling `archiveJobListing`.

### Phase 2: Client Pipeline Hook & Component Hydration
1. Create `src/client/hooks/useJobPipeline.ts`:
   - State for `jobs`, `isLoading`, `error`, `discoveryNotification`.
   - `fetchJobs()`: Calls `GET /api/jobs` on mount.
   - `moveStage(jobId, newStage)`: Optimistic card update; issues `PATCH /api/jobs/:id`; on error, rolls back state and displays toast.
   - `updateJob(updatedJob)`: Updates notes/interviews and persists.
   - `archiveJob(job, feedback)`: Removes card from active board, calls `POST /api/jobs/:id/archive`, and displays memory update toast.
2. Wire `useJobPipeline` into `src/client/components/views/JobsView.tsx`, replacing static mock arrays.
3. Wire `onDiscoveryComplete` so running a manual Artemis scan refreshes the board.

### Phase 3: Copilot Context Injection (Atlas Integration)
1. In `src/shared/types.ts`: Define `JobContextPayloadSchema` and `JobContextPayload` interface.
2. In `src/server/api/routes.ts`: Accept optional `jobContext` in `POST /api/chat`, validate with `JobContextPayloadSchema`, pass as typed field to `SupervisorWorkflow.invoke`, ensuring turn protocol begins with valid `HumanMessage`.
3. In `src/server/agents/account-partner/AccountPartner.ts`: Add `job_context` to `OnboardingStateAnnotation`. In `casualChatNode` system instructions, inject deterministic `<ACTIVE_JOB_CONTEXT>` block containing role title, company, location, compensation, match score, requirements, and background strengths/gaps. Preserve across multi-turn thread state.
4. In `src/client/components/AppShell.tsx` & `ChatInterface.tsx`: Wire `onDiscussWithAtlas` to dock focus mode, dispatch `POST /api/chat` with `jobContext`, and render opening user turn as a Context Handoff Card rather than a fake user text bubble.

### Phase 4: Dealbreaker Feedback Distillation
1. Create `src/server/api/feedbackDistiller.ts`:
   - Maps deterministic reason chips (`location`, `company`, `tech`) to `SearchBrief` exclusions.
   - Routes subjective nuance (`comp`, `level`, `culture`, notes) to Mem0 via `MemoryService.add()` for semantic extraction (as SearchBrief has no compensation exclusions array).
2. Verify deterministic dealbreaker gate in Artemis (`src/server/agents/job-finder/`) skips matching jobs.


### Phase 5: Verification & Quality Gate
1. Execute unit and component tests: `npx vitest run src/client/components/views/JobsView.test.tsx`.
2. Execute server integration tests: `npx vitest run src/server`.
3. Verify linting: `npm run lint`.
4. Full build check: `npx vite build`.

---

## Complexity Tracking

_No Constitution violations detected. System uses clean layered Express endpoints, Firebase Admin SDK, and standard custom hooks without unnecessary abstractions._
