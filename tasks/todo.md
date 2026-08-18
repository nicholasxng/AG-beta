# TODO: Decompose `useAgentWorkflow.tsx` Monolith

> [!NOTE]
> **Historical MVP Document**: This document records an earlier decomposition sprint. Google Sheets and Google Docs tasks described herein have been deprecated per [ADR-002](file:///docs/adr/002-deprecate-google-sheets-and-docs.md).

Branch: `refactor/decompose-workflow-hook`

---

## Phase 1: Zero-Risk Extractions

### Task 1: Extract `useJobFeed` [S]

**What:** Move `refreshJobs`, `loadMoreJobs`, `allUnseenJobs`, `visibleJobsCount`, and all `seen_jobs` Firestore logic (reads + localStorage fallback) out of the provider and into `src/hooks/useJobFeed.ts`.

**Acceptance criteria:**

- [ ] `useJobFeed` accepts `{ user, token, sheetId, docId, saveSettings }` as params and returns `{ jobs, allUnseenJobs, refreshJobs, loadMoreJobs, getJobId, resetJobFeed }`
- [ ] `refreshJobs` and `loadMoreJobs` behave identically to current implementation
- [ ] `getJobId` pure function moves here
- [ ] `useJobFeed.test.tsx` created with: fetch happy path, missing sheetId guard, Firestore timeout fallback to localStorage, `loadMoreJobs` pagination

**Verification:**

- [ ] `npx vitest run src/hooks/useJobFeed.test.tsx`
- [ ] `npx vitest run src/hooks/useAgentWorkflow.test.tsx`

**Dependencies:** None
**Files:** `src/hooks/useJobFeed.ts`, `src/hooks/useJobFeed.test.tsx`

---

### Task 2: Extract `useBackgroundDoc` [XS]

**What:** Move `fetchBackgroundFromDoc`, the `background` state, and its error/progress logic into `src/hooks/useBackgroundDoc.ts`.

**Acceptance criteria:**

- [ ] `useBackgroundDoc` accepts `{ token, docId, sheetId, saveSettings, setError }` as params and returns `{ background, setBackground, fetchBackgroundFromDoc, resetBackground }`
- [ ] Missing `docId` guard surfaces the same error message as today
- [ ] `useBackgroundDoc.test.tsx` created with: happy path, missing docId error, API failure path

**Verification:**

- [ ] `npx vitest run src/hooks/useBackgroundDoc.test.tsx`
- [ ] `npx vitest run src/hooks/useAgentWorkflow.test.tsx`

**Dependencies:** None
**Files:** `src/hooks/useBackgroundDoc.ts`, `src/hooks/useBackgroundDoc.test.tsx`

---

### Task 3: Extract `useDragDrop` [XS]

**What:** Move `handleDragStart`, `handleDrop`, `handleDragOver`, and `droppedJob` state into `src/hooks/useDragDrop.ts`.

**Acceptance criteria:**

- [ ] `useDragDrop` takes no parameters and returns `{ droppedJob, setDroppedJob, handleDragStart, handleDrop, handleDragOver, resetDragDrop }`
- [ ] `useDragDrop.test.tsx` created with: `handleDrop` parses JSON job, `handleDragStart` sets data transfer, `setDroppedJob` updates state

**Verification:**

- [ ] `npx vitest run src/hooks/useDragDrop.test.tsx`
- [ ] `npx vitest run src/hooks/useAgentWorkflow.test.tsx`

**Dependencies:** None
**Files:** `src/hooks/useDragDrop.ts`, `src/hooks/useDragDrop.test.tsx`

---

### ✅ CHECKPOINT: Phase 1

- [ ] `npx vitest run src/hooks/useAgentWorkflow.test.tsx` — green
- [ ] `npx tsc --noEmit` — clean
- [ ] `npm run build` — succeeds

---

## Phase 2: Async Workflow Extractions

### Task 4: Extract `useAssessment` [M]

**What:** Move `assessSpecificJob`, the `assessedJobs` / `assessments` state, SSE streaming logic via `startWorkflowStreamingApi`, and Firestore `seen_jobs` write (with localStorage fallback) into `src/hooks/useAssessment.ts`.

**Acceptance criteria:**

- [ ] `useAssessment` accepts `{ user, token, assessmentConfig, workflowThreadId, setWorkflowThreadId, background, setCurrentStep, setError }` as params and returns `{ assessedJobs, setAssessedJobs, assessments, setAssessments, assessSpecificJob, resetAssessment }`
- [ ] SSE chunk accumulation behaviour is identical to current (`STREAM:` prefix pattern)
- [ ] Firestore write failure falls back to localStorage silently
- [ ] Missing `background` guard surfaces the same error message
- [ ] `useAssessment.test.tsx` created with: happy path (mocked SSE), missing background error, Firestore write failure + localStorage fallback, SSE chunk accumulation

**Verification:**

- [ ] `npx vitest run src/hooks/useAssessment.test.tsx`
- [ ] `npx vitest run src/hooks/useAgentWorkflow.test.tsx`

**Dependencies:** Task 1 (parent state wiring pattern established), Task 3 (workflowThreadId wiring)
**Files:** `src/hooks/useAssessment.ts`, `src/hooks/useAssessment.test.tsx`

---

### Task 5: Extract `useResumeGen` + `usePrepApplication` [M]

**What:** Move `generateResume`, `exportToGoogleDocs`, `generatedResume`, `selectedJobIndex` into `src/hooks/useResumeGen.ts`. Move `prepApplication` and `applicationMapping` into `src/hooks/usePrepApplication.ts`.

**Acceptance criteria (useResumeGen):**

- [ ] Accepts `{ token, writerConfig, workflowThreadId, assessedJobs, setCurrentStep, setError }` and returns `{ generatedResume, setGeneratedResume, selectedJobIndex, setSelectedJobIndex, generateResume, exportToGoogleDocs, resetResumeGen }`
- [ ] SSE streaming behaviour identical to current
- [ ] `selectedJobIndex === null` guard on `exportToGoogleDocs` preserved
- [ ] `useResumeGen.test.tsx`: happy path, stream chunk accumulation, missing index guard, export opens correct URL

**Acceptance criteria (usePrepApplication):**

- [ ] Accepts `{ applicationConfig, workflowThreadId, setCurrentStep, setError }` and returns `{ applicationMapping, setApplicationMapping, prepApplication, resetPrepApplication }`
- [ ] `usePrepApplication.test.tsx`: happy path, API error handling

**Verification:**

- [ ] `npx vitest run src/hooks/useResumeGen.test.tsx`
- [ ] `npx vitest run src/hooks/usePrepApplication.test.tsx`
- [ ] `npx vitest run src/hooks/useAgentWorkflow.test.tsx`

**Dependencies:** Task 4 (needs `workflowThreadId` and `assessedJobs` patterns established)
**Files:** `src/hooks/useResumeGen.ts`, `src/hooks/useResumeGen.test.tsx`, `src/hooks/usePrepApplication.ts`, `src/hooks/usePrepApplication.test.tsx`

---

### ✅ CHECKPOINT: Phase 2

- [ ] `npx vitest run src/hooks/use*.test.tsx` — all green
- [ ] `npx vitest run src/hooks/useAgentWorkflow.test.tsx` — green
- [ ] `npx tsc --noEmit` — clean

---

## Phase 3: Coordinator Refactor

### Task 6: Slim `WorkflowStateProvider` to thin coordinator [S]

**What:** Replace all inline logic in `WorkflowStateProvider` with calls to the 6 extracted hooks. Assemble context value via spread. Implement `clearWorkflowState` as calls to each hook's `reset*` function.

**Acceptance criteria:**

- [ ] `useAgentWorkflow.tsx` is ≤ 100 lines
- [ ] `WorkflowStateContextType` interface is unchanged
- [ ] `clearWorkflowState` calls all 6 `reset*` functions
- [ ] `App.tsx` and `AppShell.tsx` are unchanged
- [ ] All existing `useAgentWorkflow.test.tsx` tests pass without modification

**Verification:**

- [ ] `npx vitest run` — full suite green
- [ ] `npx tsc --noEmit` — clean
- [ ] `npm run build` — succeeds
- [ ] `wc -l src/hooks/useAgentWorkflow.tsx` ≤ 100

**Dependencies:** Tasks 1–5
**Files:** `src/hooks/useAgentWorkflow.tsx` (modified only)

---

### ✅ CHECKPOINT: Complete

- [ ] `npx vitest run` — full suite green
- [ ] `npm run build` — succeeds
- [ ] `npx tsc --noEmit` — clean
- [ ] `useAgentWorkflow.tsx` ≤ 100 lines
- [ ] 6 new hook files exist with test files
- [ ] Human review and merge to main
