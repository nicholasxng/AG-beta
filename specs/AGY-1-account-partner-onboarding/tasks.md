# Tasks: Account Partner Onboarding (AGY-1)

**Input**: Design documents from `/specs/AGY-1-account-partner-onboarding/`

**Prerequisites**: plan.md (required), spec.md (required for user stories), research.md, data-model.md, contracts/api.md

**Organization**: Tasks are grouped by user story to enable independent implementation and testing of each story.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependencies)
- **[Story]**: Which user story this task belongs to (e.g., US1, US2, US3)

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Project initialization and basic structure

- [ ] T001 Copy `/AG-temp/src/components/OnboardingModal.tsx` to `src/components/OnboardingModal.tsx` and refactor styling to match `DESIGN.md`
- [ ] T002 Copy `/AG-temp/src/components/LoadingAnimation.tsx` to `src/components/LoadingAnimation.tsx` and refactor styling to match `DESIGN.md`
- [ ] T003 Initialize LangGraph orchestrator file `src/agents/onboardingWorkflow.ts`

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Core infrastructure that MUST be complete before ANY user story can be implemented

- [ ] T004 [P] Set up `POST /api/onboarding/upload` base endpoint in `src/api/onboarding.ts`
- [ ] T005 [P] Set up `GET /api/onboarding/stream/:threadId` SSE streaming endpoint in `src/api/onboarding.ts`
- [ ] T006 Define LangGraph `State` schema and `UserProfile` entity within `src/agents/onboardingWorkflow.ts`

---

## Phase 3: User Story 1 - Resume Upload & Initial Profile Generation (Priority: P1) 🎯 MVP

**Goal**: User without a resume logs in, is prompted with a modal, uploads a `.pdf`/`.docx`, and system ingests it to generate their profile canvas.

### Implementation for User Story 1

- [ ] T007 [P] [US1] Create frontend `ProfileCanvas.tsx` component in `src/components/ProfileCanvas.tsx`
- [ ] T008 [P] [US1] Connect `OnboardingModal` to hit the `POST /api/onboarding/upload` endpoint using `src/lib/apiClient.ts`
- [ ] T009 [US1] Implement LangGraph Node `ingestResume` in `src/agents/onboardingWorkflow.ts` utilizing Gemini API extraction
- [ ] T010 [US1] Update `POST /api/onboarding/upload` to execute `ingestResume` node and return LangGraph thread ID

**Checkpoint**: At this point, User Story 1 should be fully functional and testable independently

---

## Phase 4: User Story 2 - Account Partner Meet & Greet Verification (Priority: P1)

**Goal**: Account Partner initiates a real-time streamed chat to verify extracted resume data, allowing users to make corrections, then asks follow-up questions.

### Implementation for User Story 2

- [ ] T011 [P] [US2] Create frontend `ChatInterface.tsx` component in `src/components/ChatInterface.tsx` to connect to SSE stream
- [ ] T012 [P] [US2] Implement `POST /api/onboarding/message/:threadId` to resume LangGraph thread
- [ ] T013 [US2] Implement LangGraph Node `meetAndGreet` in `src/agents/onboardingWorkflow.ts` for dynamic chat and state correction
- [ ] T014 [US2] Wire `GET /api/onboarding/stream/:threadId` to emit Gemini tokens from `meetAndGreet` node

**Checkpoint**: At this point, User Stories 1 AND 2 should both work independently

---

## Phase 5: User Story 3 - Final Profile Synthesis (Priority: P2)

**Goal**: Account Partner reads back the completed profile summarizing experience, skills, intangibles, motivations, and next role.

### Implementation for User Story 3

- [ ] T015 [US3] Implement LangGraph Node `finalizeProfile` in `src/agents/onboardingWorkflow.ts` to output summary to chat
- [ ] T016 [US3] Connect `finalizeProfile` node to save final `UserProfile` state into Firestore database

**Checkpoint**: All user stories should now be independently functional

---

## Phase N: Polish & Cross-Cutting Concerns

**Purpose**: Improvements that affect multiple user stories

- [ ] T017 [P] Add fallback/retry logic for Gemini API extraction failures (prompt manual entry)
- [ ] T018 Add Vitest unit tests for the LangGraph workflow in `src/agents/onboardingWorkflow.test.ts`
- [ ] T019 Ensure all ephemeral state (SSE stream buffers) is strictly outside global React Context
