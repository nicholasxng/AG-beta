# Tasks: Artemis Job Application Tracker & Pipeline Integration

**Input**: Design documents from `/specs/AGY-158-artemis-jobs-tracker/` (`spec.md`, `plan.md`, `data-model.md`, `research.md`, `contracts/jobs-api.yaml`, `quickstart.md`)  
**Feature Branch**: `009-artemis-jobs-tracker`  
**Constitution Authority**: `.specify/memory/constitution.md` (Principles I–IX)  
**JIRA Epic**: [`AGY-158`](https://nicholas-ng.atlassian.net/browse/AGY-158)  

---

## Format: `- [ ] [ID] [JiraKey] [P?] [Story?] Description with file path`

- **[P]**: Parallelizable task (independent file, no blocking dependencies on incomplete tasks)
- **[Story]**: User story identifier (`[US1]`, `[US2]`, `[US3]`, `[US4]`) for story phases only
- All descriptions include explicit relative repository file paths

---

## Phase 1: Setup (Shared Infrastructure) — `AGY-159` / `AGY-165`

**Purpose**: Establish core data contracts, schemas, and test fixtures for tracked job applications.

- [X] T001 [AGY-165] [P] Define core data schemas (`TrackedJobApplicationSchema`, `InterviewRoundSchema`, `ApplicationChecklistItemSchema`, `ArchiveFeedbackSchema`, `JobContextPayloadSchema`) in `src/shared/types.ts`
- [X] T002 [AGY-165] [P] Synchronize client domain models and stage configurations with shared types in `src/client/types/jobs.ts`
- [X] T003 [AGY-165] [P] Configure Vitest test fixtures and mocks for tracked jobs in `src/client/mocks/jobMocks.ts`

### Phase 1 Retrospective
- **Gaps / Discoveries**: Zod `.default([])` on array extensions makes inferred TypeScript output types required rather than optional, which initially caused mock fixture errors where `interviews` was omitted.
- **Root Cause**: In Zod inference, `.default()` handles input parsing defaults but guarantees output presence.
- **Fix Applied**: Declared `interviews: z.array(InterviewRoundSchema).optional()` and `checklist: z.array(ApplicationChecklistItemSchema).optional()` so partial job listings remain strictly valid. Added `createMockTrackedJob` factory helper to `jobMocks.ts`.
- **Process Improvement**: All client domain types now re-export directly from `src/shared/types.ts`, enforcing a single authoritative type schema across full stack.

---

## Phase 2: Foundational (Blocking Prerequisites) — `AGY-159` / `AGY-166`, `AGY-167`

**Purpose**: Implement server-side Firestore Admin SDK persistence and REST endpoints.

**⚠️ CRITICAL**: No user story work can begin until server persistence and endpoints are validated.

- [X] T004 [AGY-166] Implement `jobTrackerService.ts` for Firestore Admin persistence (`getTrackedJobs`, `updateJobListing`, `archiveJobListing`) in `src/server/api/jobTrackerService.ts`
- [X] T005 [AGY-166] [P] Implement unit tests for `jobTrackerService` in `src/server/api/jobTrackerService.test.ts`
- [X] T006 [AGY-167] Register pipeline REST endpoints (`GET /api/jobs`, `PATCH /api/jobs/:identityHash`, `POST /api/jobs/:identityHash/archive`) in `src/server/api/routes.ts`
- [X] T007 [AGY-167] [P] Implement route contract tests for job pipeline in `src/server/api/routes.jobs.test.ts`

**Checkpoint**: Server persistence and endpoints verified; user stories can now proceed.

### Phase 2 Retrospective
- **Gaps / Discoveries**: `supertest` in route tests requires loopback socket binding (`127.0.0.1`), requiring network permission in test runners. Additionally, in mock mode `verifyThreadOwnership` produced random `thread-${Date.now()}` IDs when no thread context was present.
- **Root Cause**: Default auth helper fell back to randomized thread timestamp strings in mock environments.
- **Fix Applied**: Structured `routes.jobs.test.ts` as an explicit **route-contract test suite** (service and DB mocked) with real auth-header checking to test 401 Unauthorized, 400 validation, 404 not found, and 200 payload serialization. Fixed `POST /archive` to return `memoryUpdated: false` (since memory distillation is Phase 6 / AGY-163). Constrained `reasonChips` to `ArchiveReasonChipSchema` (7 valid chips) and harmonized `JobContextPayload` (added `backgroundFit`), `contactName`/`contactRole`, and date formats across `src/shared/types.ts`, `data-model.md`, and `contracts/jobs-api.yaml`.
- **Process Improvement**: Clarified the testing taxonomy: `routes.jobs.test.ts` serves as the HTTP contract boundary layer, while `jobTrackerService.test.ts` isolates Firestore Admin SDK data persistence. All endpoints enforce strict Zod schemas before service delegation.


---

## Phase 3: User Story 1 - Visual Pipeline Management with Real-Time Persistence (Priority: P1) 🎯 MVP — `AGY-160` / `AGY-168`, `AGY-169`, `AGY-170`

**Goal**: Deliver an interactive Kanban board with 5 active stages (`inbox`, `saved`, `applied`, `interviewing`, `offer`), optimistic stage updates with automatic error rollback, and reactive filtering.

**Independent Test**: Load the Jobs view, move a card from "Inbox" to "Saved" (via drag or picker), refresh the browser, and verify the card remains in "Saved" with state intact in Firestore.

### Tests for User Story 1 ⚠️
> **NOTE: Write these tests FIRST, ensure they FAIL before implementation**

- [X] T008 [AGY-168] [P] [US1] Unit test `useJobPipeline` hook for optimistic moves, server patch, rollback on error, synchronous latency budget assertion (<50ms state transition before network resolution), and discovery trigger in `src/client/hooks/useJobPipeline.test.ts`
- [X] T012 [AGY-170] [P] [US1] Update `JobsView.test.tsx` to verify live hook integration, stage moves, search filtering, error rollback, and missing-salary edge case rendering in `src/client/components/views/JobsView.test.tsx`

### Implementation for User Story 1

- [X] T009 [AGY-168] [US1] Implement `useJobPipeline` custom hook with optimistic updates, rollback, auto-appliedDate, and error toast handling in `src/client/hooks/useJobPipeline.ts`
- [X] T010 [AGY-169] [P] [US1] Add unread indicator, aging indicator (relative time from `retrievedAt` in Inbox or stage entry in active stages), missing compensation fallback display (`"Competitive / Not Published"`), and secure external link attributes (`rel="noopener noreferrer"`) in `src/client/components/jobs/KanbanCard.tsx`
- [X] T011 [AGY-170] [US1] Hydrate `JobsView.tsx` with `useJobPipeline` hook replacing mock array state, and replace simulated `setTimeout` in `handleTriggerDiscovery` with real `POST /api/jobs/discover` trigger and post-scan `refetch()` in `src/client/components/views/JobsView.tsx`

**Checkpoint**: User Story 1 MVP fully functional and independently testable.

### Phase 3 Retrospective
- **Gaps / Discoveries**: Synchronous optimistic latency budget (<50ms) and instant rollback required preserving an immediate snapshot of current jobs. React's asynchronous `setJobs((prev) => ...)` batching meant closures evaluating outside the updater function could not synchronously read values like `autoAppliedDate` before firing `updateTrackedJobApi`.
- **Root Cause**: React reconciler queues state updater callbacks asynchronously, delaying updater side-effects.
- **Fix Applied**: Implemented `jobsRef` inside `useJobPipeline.ts` for immediate synchronous state tracking and targeted job-level rollback (preventing clobbering of concurrent moves). In `JobsView.tsx`, removed mock data seed fallback from production paths, surfaced `pipelineError` in an interactive dismissible banner, wired FR-004 sorting (Inbox jobs sort by retrieval timestamp desc), added unread clearing on drawer selection, and hardened `formatAging` with `isNaN` protection.
- **Process Improvement**: Cross-model review and TDD cycle verified sub-50ms optimistic state switches, targeted rollback, FR-004 sorting, unread state lifecycle, and compensation fallbacks. All 483 repository tests and 43 job-tracker tests pass with 0 TypeScript errors.

---

## Phase 4: User Story 2 - Transparent AI Fit Inspection & Background Comparison (Priority: P1) — `AGY-161` / `AGY-171`, `AGY-172`, `AGY-173`

**Goal**: Provide a slide-out detail sheet displaying the 5-dimension Artemis fit breakdown, candidate background vs. role fit comparison, application checklist, interview round scheduler, and auto-saving personal notes.

**Independent Test**: Click any job card to open the detail drawer, inspect 5 score gauges and candidate background comparison, add an interview round or note, and verify persistence across re-opening.

### Tests for User Story 2 ⚠️

- [x] T013 [AGY-171] [P] [US2] Component tests for `JobDetailDrawer` verifying 5-dimension scores, background comparison section, checklist, and interview scheduler in `src/client/components/jobs/JobDetailDrawer.test.tsx`

### Implementation for User Story 2

- [x] T014 [AGY-172] [US2] Enhance `JobDetailDrawer.tsx` to render Candidate Background vs Role Fit comparison highlights and wire auto-save on blur for notes in `src/client/components/jobs/JobDetailDrawer.tsx`
- [x] T015 [AGY-173] [US2] Wire checklist item toggling/creation and interview round additions to `useJobPipeline.updateJob` in `src/client/components/jobs/JobDetailDrawer.tsx`

**Checkpoint**: User Stories 1 & 2 fully functional and independently testable.

### Phase 4 Retrospective
- **Gaps / Discoveries**: When candidates edit private notes or target compensation in the detail drawer and click outside the drawer (or hit the `X` button) without explicitly blurring the input field first, standard `onBlur` listeners might not fire before unmount in certain synthetic DOM environments, risking loss of the most recent keystrokes.
- **Root Cause**: Relying solely on `onBlur` leaves an edge case where closing actions bypass the blur event cycle before state is persisted.
- **Fix Applied**: Added a `handleClose` interceptor in `JobDetailDrawer.tsx` that performs an immediate diff of `newNote` and `targetSalaryInput` against original props and synchronously triggers `onUpdateJob` on close. Implemented explicit Candidate Background vs. Role Fit rendering (`job.backgroundFit` with strengths/gaps and rationales fallback), inline custom checklist addition/deletion, and full interview round scheduling with status toggling.
- **Process Improvement**: TDD test suite `JobDetailDrawer.test.tsx` (13 tests) verified score gauges, background fit highlights, checklist toggling, custom task addition, interview round scheduling, and keystroke persistence on close. All 496 repository tests pass with 0 errors.

---

## Phase 5: User Story 3 - Seamless Copilot Consultation with Atlas (Priority: P1) — `AGY-162` / `AGY-174`, `AGY-175`

**Goal**: Click "Discuss with Atlas in Chat" from any card or drawer to dock focus mode and open chat primed with structured `jobContext` without manual copy-pasting, initiating with a valid user-turn contract and streaming Atlas's grounded advice.

**Independent Test**: Click "Discuss with Atlas" on a job card, verify app docks to chat, and confirm Atlas acknowledges role title, company, requirements, and candidate fit in opening turn.

### Tests for User Story 3 ⚠️

- [x] T016 [AGY-174] [P] [US3] Unit and stubbed workflow tests for `job_context` state reducer and prompt injection in `src/server/agents/account-partner/AccountPartner.test.ts`

### Implementation for User Story 3

- [x] T017 [AGY-174] [US3] Add `job_context` to `OnboardingStateAnnotation` and inject deterministic `<ACTIVE_JOB_CONTEXT>` block in `casualChatNode` system prompt in `src/server/agents/account-partner/AccountPartner.ts`
- [x] T018 [AGY-175] [US3] Update `POST /api/chat` route to validate `jobContext` against `JobContextPayloadSchema`, pass it into `SupervisorWorkflow.invoke`, and enforce valid `HumanMessage` turn initiation in `src/server/api/routes.ts`
- [x] T019 [AGY-175] [US3] Wire `onDiscussWithAtlas` in `AppShell.tsx` and `JobsView.tsx` to dock focus mode synchronously (<100ms UI dock and store priming), dispatch `POST /api/chat` with `jobContext`, and render initiation as a Context Handoff Card in `src/client/components/AppShell.tsx` and `src/client/components/ChatInterface.tsx`

> **Phase 5 Technical Contract**:
> 1. *Turn Protocol*: Dispatches a real `HumanMessage` to `POST /api/chat` with `jobContext` attached, satisfying Gemini's strict user-first turn rule while rendering in `ChatInterface.tsx` as a sleek Context Handoff Pill (not a fake user speech bubble).
> 2. *Deterministic Grounding*: Injects an immutable `<ACTIVE_JOB_CONTEXT>` block (title, company, compensation, score, key requirements, and background fit strengths/gaps) into Atlas's system instructions.
> 3. *State Persistence*: `job_context` annotation in LangGraph preserves active job context across subsequent conversational turns until cleared or switched.

**Checkpoint**: User Stories 1, 2, and 3 fully functional and integrated.

### Phase 5 Retrospective
- **Gaps / Discoveries**: Cross-model review and end-to-end trace surfaced two critical blockers and real-field provenance gaps:
  1. *Location Type Mismatch (B1)*: `TrackedJobApplication.location` is an object `{ city, state, country, isRemote }`, whereas `JobContextPayloadSchema.location` expected a string, causing real jobs to fail Zod validation with 400 Bad Request.
  2. *SSE Stream Race Condition (B2)*: In `ChatInterface.tsx`, passive effect execution flushed the unfinished-turn effect with `isStreaming=false` from the render snapshot immediately after `pendingHandoff` was set to null, causing `startStream()` to fire while `postChatMessageApi` was still in flight.
  3. *Real Field Provenance (M1, M4)*: Real job applications store compensation on `publishedSalary.raw` (not `salaryBand`), description on `descriptionText` (not `description`), rationales in `scoringDetails.dimensions`, and lack a guaranteed compositeScore (which previously defaulted to an invented 90% match).
  4. *Chat History & Context Reset (M3, M5, m1)*: Chat history rehydration was dropping `jobContext`, `POST /api/chat` was returning 500 on auth errors instead of 401/403, and `job_context` lacked an explicit clear mechanism (`jobContext: null`).
- **Fixes Applied**:
  1. Updated `JobContextPayloadSchema` in `types.ts` to accept `z.union([z.string(), z.object(...).transform(...)])` with automatic human-readable formatting, and updated `AppShell.tsx` to format `locationStr` before sending.
  2. In `AppShell.tsx`, set `isStreaming: true` synchronously when priming `pendingHandoff`. In `ChatInterface.tsx`, guarded the unfinished-turn effect with `chatStore.getState().isStreaming`, and added a strict sequential ordering test in `ChatInterface.test.tsx` proving `startChatStreamApi` never fires before `postChatMessageApi` resolves.
  3. In `AppShell.tsx`, mapped `publishedSalary.raw`, `descriptionText`, and `scoringDetails.dimensions` rationales, and removed the false `?? 90` fallback.
  4. Mapped `jobContext` in `onboarding.ts:608` (`/history/:threadId`) and `useProfileSync.ts:52` for reload persistence.
  5. Mapped `UNAUTHORIZED` / `FORBIDDEN` to 401 / 403 in `routes.ts:268`.
  6. Added explicit `jobContext: null` clearing support in both `POST /api/chat` and `POST /api/onboarding/message/:threadId`.
- **Process Improvement**: Cross-model review and TDD verified sub-100ms docking, sequential network/stream ordering, real-field extraction, and history persistence. All 521 repository tests pass with 0 errors and clean `tsc --noEmit`.

---

## Phase 6: User Story 4 - Closed-Loop Dealbreaker Training & Archiving (Priority: P1) — `AGY-163` / `AGY-176`, `AGY-177`

**Goal**: Provide an Archive modal with 7 preset reason chips and nuance text to dismiss jobs, appending negative preferences directly to candidate `SearchBrief` exclusions and Mem0 semantic memory.

**Independent Test**: Open Archive modal on a job, select "Location / In-Office Requirement", confirm with "Archive & Train Agent", verify card removal, document status `DISMISSED`, and location appended to `SearchBrief.location.exclusions`.

### Tests for User Story 4 ⚠️

- [x] T020 [AGY-176] [P] [US4] Unit tests for dealbreaker feedback distillation to `SearchBrief` exclusions and Mem0 in `src/server/api/feedbackDistiller.test.ts`

### Implementation for User Story 4

- [x] T021 [AGY-176] [US4] Implement `feedbackDistiller.ts` to map deterministic chips (`location`, `company`, `tech`) to `SearchBrief` exclusions without LLM, route `closed` to dismissal status only, and route subjective nuance (`comp`, `level`, `culture`, notes) to Mem0 via `MemoryService.add()` when `updateMemory: true` in `src/server/api/feedbackDistiller.ts`

- [x] T022 [AGY-177] [US4] Wire `archiveJobListing` in `jobTrackerService.ts` to invoke `feedbackDistiller` upon dismissal in `src/server/api/jobTrackerService.ts`
- [x] T023 [AGY-177] [US4] Connect `ArchiveJobModal` archive and delete actions to `useJobPipeline.archiveJob` with feedback toast notifications in `src/client/components/views/JobsView.tsx`

**Checkpoint**: All user stories functional, tested, and integrated.

### Phase 6 Retrospective
- **Gaps / Discoveries**: Field typing distinctions between `SearchBriefSignal` (`{ text, provenance, evidence }`) and `SearchBriefScalar` (`{ value, provenance, evidence, updatedAt }`) required omitting `updatedAt` on array items and setting it at the root profile document level. In addition, `TrackedJobApplication.location` is a union/object requiring defensive property extraction.
- **Root Cause**: `SearchBriefSignalZodSchema` is deliberately compact without timestamp metadata per signal.
- **Fix Applied**:
  1. Implemented `feedbackDistiller.ts` with zero-cost deterministic mappings for `company`, `location` (onsite/city), and `tech` (background fit gaps & key requirements), with deduplication against existing exclusions.
  2. Implemented Mem0 subjective nuance routing for `level`, `culture`, `comp`, and freeform notes via `MemoryService.add()` with dealbreaker metadata.
  3. Integrated `distillFeedback` into `jobTrackerService.archiveJobListing` and `routes.ts`, returning `memoryUpdated` and `exclusionsAppended`.
  4. Verified complete modal behavior with `ArchiveJobModal.test.tsx` and toast verification in `JobsView.test.tsx`.
- **Process Improvement**: Followed strict TDD with a RED phase in `feedbackDistiller.test.ts` before creating the service. Full suite green at 534 passing tests with 0 TypeScript errors.


---

## Phase 7: Polish & Cross-Cutting Concerns — `AGY-164` / `AGY-178`, `AGY-179`, `AGY-180`

**Purpose**: System-wide validation, quality gates, and documentation updates.

- [x] T024 [AGY-178] [P] Verify full TypeScript type safety across client and server (`npm run lint` / `npx tsc --noEmit`)
- [x] T025 [AGY-179] Run full test suites (`npx vitest run src/client` and `npx vitest run src/server`)
- [x] T026 [AGY-180] Execute end-to-end quickstart validation scenarios per `specs/AGY-158-artemis-jobs-tracker/quickstart.md`
- [x] T027 [AGY-180] [P] Update API documentation and system architecture in `docs/designs/system-architecture.md`
- [x] T028 [AGY-181] Fix duplicate coach stream trigger and phantom ghost avatar on job consultation handoff in `src/client/hooks/useChatManager.ts`, `src/client/components/ChatInterface.tsx`, and `src/client/components/chat/ChatMessageItem.tsx`
- [x] T029 [AGY-182] Format raw ATS job descriptions into structured markdown with section headings and bullet lists in `src/client/components/jobs/JobDetailDrawer.tsx`
- [x] T030 [AGY-183] Add collapsible icon-only navigation sidebar toggle to reclaim horizontal canvas real estate in `src/client/components/AppShell.tsx` and `src/client/components/sidebar/NavItem.tsx`


### Phase 7 Retrospective
- **Mistakes Made**: In `ChatInterface.tsx`, mounting during copilot handoff allowed the unfinished-turn watcher to evaluate before `isStreaming` state propagated, triggering two simultaneous SSE streams and duplicate user/coach records.
- **Root Cause**: Missing handoff in-flight mutual exclusion ref in `ChatInterface.tsx` and placeholder appending without deduplication in `useChatManager.ts`.
- **Fix Applied**:
  1. Added `handoffInFlightRef` in `ChatInterface.tsx` to serialize handoff dispatch and block racing effects.
  2. Implemented placeholder reuse in `useChatManager.ts` to prevent duplicate coach message bubbles.
  3. Added ghost avatar suppression in `ChatMessageItem.tsx` (`return null` when empty and not loading).
  4. Verified full TypeScript type safety (`tsc --noEmit` clean) and test suites (**540 passed**, 1 skipped).
  5. Updated `docs/designs/system-architecture.md` with Artemis Job Pipeline & Application Tracker topology and API contracts.
- **Process Improvement**: Filed and tracked `AGY-181` to completion with targeted unit tests, ensuring robust edge-case coverage and zero regression across all 69 test files.


---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: No dependencies — executes immediately.
- **Foundational (Phase 2)**: Depends on Phase 1 completion — BLOCKS all user stories.
- **User Story 1 (Phase 3)**: Depends on Phase 2 completion. Delivers core MVP.
- **User Story 2 (Phase 4)**: Depends on Phase 2 & Phase 3 (`useJobPipeline.updateJob`).
- **User Story 3 (Phase 5)**: Depends on Phase 2 & Phase 3 (job card context trigger).
- **User Story 4 (Phase 6)**: Depends on Phase 2 & Phase 3 (`useJobPipeline.archiveJob`).
- **Polish (Phase 7)**: Depends on completion of all user story phases.

### Within Each User Story

- Test tasks ([P]) written first and verified failing before implementation
- Domain schemas before service logic
- Service methods before endpoint integration
- Client hook before component hydration
- Independent verification before advancing to next story

### Parallel Opportunities

- **Phase 1**: All tasks (`T001`, `T002`, `T003`) touch disjoint files and can run in parallel.
- **Phase 2**: `T005` (unit test) can run alongside `T004`; `T007` (route test) can run alongside `T006`.
- **Phase 3 (US1)**: `T008` and `T012` (tests) can be created in parallel; `T010` (card indicators) can proceed in parallel with `T009` (hook).
- **Phase 4 (US2)**: `T013` (test) can run in parallel with `T014` (drawer enhancement).
- **Phase 5 (US3)**: `T016` (test) can run in parallel with `T017` (supervisor turn state).
- **Phase 6 (US4)**: `T020` (test) can run in parallel with `T021` (feedback distiller).
- **Phase 7**: `T024` and `T027` can run in parallel.

---

## Parallel Execution Examples

### User Story 1 Parallel Execution
```bash
# Author tests for User Story 1:
Task: "T008 [P] [US1] Unit test useJobPipeline hook in src/client/hooks/useJobPipeline.test.ts"
Task: "T012 [P] [US1] Update JobsView.test.tsx in src/client/components/views/JobsView.test.tsx"

# Author UI card indicators:
Task: "T010 [P] [US1] Add unread indicator and aging indicator in src/client/components/jobs/KanbanCard.tsx"
```

### User Story 2 Parallel Execution
```bash
# Author component test and drawer enhancements:
Task: "T013 [P] [US2] Component tests in src/client/components/jobs/JobDetailDrawer.test.tsx"
Task: "T014 [US2] Candidate background comparison in src/client/components/jobs/JobDetailDrawer.tsx"
```

---

## Implementation Strategy

### MVP First (Phase 1 + Phase 2 + Phase 3)
1. Complete Phase 1: Setup data contracts.
2. Complete Phase 2: Foundational Firestore Admin persistence and REST routes.
3. Complete Phase 3: User Story 1 (Visual Pipeline with live `useJobPipeline` hook).
4. **STOP and VALIDATE**: Verify drag-and-drop, optimistic update, server patch, and refresh persistence.

### Incremental Delivery
1. Foundation + US1 $\rightarrow$ Working persistent Kanban board (MVP!).
2. Add US2 $\rightarrow$ Transparent AI fit inspection and background comparison.
3. Add US3 $\rightarrow$ Instant Atlas copilot handoff with structured `jobContext`.
4. Add US4 $\rightarrow$ Closed-loop dealbreaker archiving and SearchBrief memory training.
5. Execute Phase 7 $\rightarrow$ Full regression suite, linting, and docs audit.
