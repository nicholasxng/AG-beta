# Implementation Plan: Decompose `useAgentWorkflow.tsx` Monolith

> [!NOTE]
> **Historical MVP Document**: This document records an earlier decomposition sprint. Google Sheets and Google Docs references described herein have been deprecated per [ADR-002](file:///docs/adr/002-deprecate-google-sheets-and-docs.md).

## Overview

[`useAgentWorkflow.tsx`](file:///Users/nicholasng/Documents/Aotearoa/AG-beta/src/hooks/useAgentWorkflow.tsx) is a 424-line provider that fuses 6 unrelated concerns: job fetching, seen-job Firestore tracking, SSE-streaming assessment, Google Doc background import, resume generation + export, application prep, and drag-and-drop event handling. We decompose it into 6 focused single-concern hooks, each with its own test file. The `WorkflowStateProvider` becomes a thin coordinator (~80 lines) that assembles the same context shape consumers already depend on — so **`App.tsx` and `AppShell.tsx` require zero changes**.

---

## Architecture Decisions

- **Preserve the public API**: `WorkflowStateContext`, `WorkflowStateContextType`, `WorkflowStateProvider`, and `useWorkflowState` retain identical shapes. Zero downstream churn.
- **Internal hooks are NOT exported from the context** — they live in `src/hooks/` as standalone files consumed only by `WorkflowStateProvider`. Components remain context-only consumers.
- **Spread assembly pattern**: The provider assembles the context value with `{ ...jobFeed, ...assessment, ...backgroundDoc, ...resumeGen, ...prepApp, ...dragDrop, currentStep, ... }`. TypeScript enforces the full contract via `WorkflowStateContextType`.
- **Dependency injection, not global state**: Each sub-hook receives its dependencies (e.g. `workflowThreadId`, `setCurrentStep`) as explicit parameters — no new contexts, no singletons.
- **One test file per hook**: `useJobFeed.test.tsx`, `useAssessment.test.tsx`, etc. The existing `useAgentWorkflow.test.tsx` becomes an integration smoke-test for the assembled provider.
- **Extraction order = risk ascending**: Pure/sync hooks first (drag-drop), async Firestore-only next, SSE-streaming last.

---

## Dependency Graph

```
useAuth  useSettings
    │         │
    └────┬────┘
         │
  WorkflowStateProvider   (thin coordinator — T6)
         │
    ┌────┼────────────────────────────┐
    │    │                            │
useJobFeed   useBackgroundDoc    useDragDrop
 (T1)           (T2)               (T3)
    │
    ├── useAssessment    (T4)  ← depends on: background (state), workflowThreadId
    │
    ├── useResumeGen     (T5)  ← depends on: workflowThreadId, assessedJobs (from useAssessment)
    │
    └── usePrepApplication (T5) ← depends on: workflowThreadId
```

T1–T3 are independent and can be extracted in any order.
T4 depends on T1 and T3 being in place (needs parent state wired up).
T5 depends on T4 (needs `workflowThreadId` and `assessedJobs` to be in place).
T6 (coordinator refactor) depends on all of T1–T5.

---

## Task List

### Phase 1: Zero-Risk Extractions (T1–T3)

- [ ] Task 1: Extract `useJobFeed`
- [ ] Task 2: Extract `useBackgroundDoc`
- [ ] Task 3: Extract `useDragDrop`

### Checkpoint: Phase 1

- [ ] `npx vitest run src/hooks/useAgentWorkflow.test.tsx` passes
- [ ] `npx tsc --noEmit` clean
- [ ] `npm run build` succeeds

### Phase 2: Async Workflow Extractions (T4–T5)

- [ ] Task 4: Extract `useAssessment`
- [ ] Task 5: Extract `useResumeGen` + `usePrepApplication`

### Checkpoint: Phase 2

- [ ] All new test files pass (`npx vitest run src/hooks/use*.test.tsx`)
- [ ] Existing integration test still passes
- [ ] `npx tsc --noEmit` clean

### Phase 3: Coordinator Refactor (T6)

- [ ] Task 6: Slim down `WorkflowStateProvider` to thin coordinator

### Checkpoint: Complete

- [ ] All tests pass (`npx vitest run`)
- [ ] `npm run build` succeeds
- [ ] `npx tsc --noEmit` clean
- [ ] Line count of `useAgentWorkflow.tsx` ≤ 100

---

## Risks and Mitigations

| Risk                                                                 | Impact | Mitigation                                                                                       |
| -------------------------------------------------------------------- | ------ | ------------------------------------------------------------------------------------------------ |
| Stale closure on `workflowThreadId` in sub-hooks                     | High   | Pass `workflowThreadId` as a parameter; do NOT capture it via closure at hook definition time    |
| `clearWorkflowState` must reset all sub-hook state                   | Med    | Call each sub-hook's individual reset function from coordinator's `clearWorkflowState`           |
| `background` state ownership ambiguity                               | Med    | `background` lives in `useBackgroundDoc` and is passed down; coordinator exposes it on context   |
| Test isolation — sub-hook tests need to mock `useAuth`/`useSettings` | Low    | Wrap with same `AuthContext.Provider` + `SettingsContext.Provider` pattern used in existing test |
| TypeScript spread may fail if sub-hook return shape overlaps         | Low    | Define explicit return types on each sub-hook; tsc will catch collisions at compile time         |

---

## Open Questions

None — the existing tests and context API provide a complete acceptance baseline. Ready to implement after human approval.

---

## Verification Plan

### Automated Tests

```bash
# Gate between every task:
npx vitest run src/hooks/useAgentWorkflow.test.tsx

# Gate at phase checkpoints:
npx vitest run src/hooks/use*.test.tsx
npx tsc --noEmit
npm run build
```

### Coverage Target

Each new hook file must have a corresponding `.test.tsx` file covering:

- Happy path
- Error / failure path
- Any Firestore timeout / fallback path

### Manual Verification

- App loads without console errors
- Job refresh flow works end-to-end
- Drag-a-job → assess flow works
- Resume generation and Google Docs export work
