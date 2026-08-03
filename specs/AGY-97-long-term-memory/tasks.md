# Tasks: Long-Term Memory Graph (Phase 2a)

**Input**: Design documents from `/specs/AGY-97-long-term-memory/`

**Prerequisites**: plan.md (required), spec.md (required for user stories), data-model.md

**Organization**: Tasks are grouped by user story to enable independent implementation and testing of each story.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependencies)
- **[Story]**: Which user story this task belongs to (e.g., AGY-98, AGY-99)
- Include exact file paths in descriptions

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Project initialization and basic structure

- [x] AGY-105 Setup background cron dispatcher

### Phase Retrospective

<!-- Capture mistakes, gaps, and fixes here to sync to JIRA -->

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Core infrastructure that MUST be complete before ANY user story can be implemented

**⚠️ CRITICAL**: No user story work can begin until this phase is complete

- [x] AGY-106 Implement token-aware semantic pruning in `backend/src/lib/memory_extractor.ts`
- [x] AGY-107 Define `MemoryEntry` schema using Zod
- [x] AGY-112 Implement Firestore Security Rules for Memory Graph

**Checkpoint**: Foundation ready - user story implementation can now begin in parallel

### Phase Retrospective

- **AGY-106 (Token-aware semantic pruning)**: Implemented a greedy token-pruning algorithm in `src/api/lib/memory_extractor.ts`. Corrected the target file path from `backend/src/lib/memory_extractor.ts` to match the repository structure at `src/api/lib/memory_extractor.ts`. Added comprehensive test coverage in `src/api/lib/memory_extractor.test.ts` to enforce the 2000 token limit while dropping the lowest priority and oldest memory events first. All unit tests passed.

## Phase 3: User Story 1 - Automatic Memory Extraction (Priority: P1) [AGY-98] 🎯 MVP

**Goal**: Automatically capture open-ended, structured facts from conversations to enrich user profile.

**Independent Test**: Have a conversation with Atlas, then inspect the Memory Graph in Firestore.

### Tests for User Story 1 ⚠️

- [x] AGY-100 [P] [AGY-98] Create integration test for memory extraction flow in `backend/tests/memory_extractor.test.ts`

### Implementation for User Story 1

- [x] AGY-101 [AGY-98] Update `backend/src/api/onboarding.ts` to trigger async extraction job
- [x] AGY-102 [AGY-98] Implement intent classifier, chronological event fetching, and semantic merge LLM call with basic `processing_at` lock in `backend/src/lib/memory_extractor.ts`

**Checkpoint**: At this point, User Story 1 should be fully functional and testable independently

### Phase Retrospective

- **AGY-102 (Automatic Memory Extraction)**: Implemented `processMemoryEvents` in `src/api/lib/memory_extractor.ts` using `@langchain/google-genai` for the intent classifier and semantic merger. Added pessimistic locking via `processing_at` and optimistic concurrency control (OCC) for the memory graph update using Firestore transactions.
- **AGY-100 (Memory Extraction Integration Test)**: Implemented the integration test `Integration: processMemoryEvents` in `src/api/lib/memory_extractor.test.ts` to validate the full end-to-end memory extraction flow. Mocked `@langchain/google-genai` and `firestore-admin` transactions/batches to verify the pessimistic locking and OCC logic on the memory graph. Verifies events with actionable facts are merged, while phatic chatter events are ignored. All tests pass.

## Phase 4: User Story 2 - Memory-Informed Responses (Priority: P1) [AGY-99]

**Goal**: Atlas's responses reflect facts from the Memory Graph for personalized advice.

**Independent Test**: Start a session with an empty chat history but populated Memory Graph, verify Atlas uses those facts.

### Tests for User Story 2 ⚠️

- [x] AGY-103 [P] [AGY-99] Create integration test for context hydration in `backend/tests/onboardingWorkflow.test.ts`

### Implementation for User Story 2

- [x] AGY-104 [AGY-99] Read Memory Graph from Firestore and hydrate system prompt in `backend/src/agents/onboardingWorkflow.ts`

**Checkpoint**: All user stories should now be independently functional

### Phase Retrospective

- **AGY-103 (Integration test for context hydration)**: Implemented integration test in `src/agents/onboardingWorkflow.test.ts` to mock `firestore-admin` and verify that `meetAndGreetNode` correctly fetches the memory graph and hydrates the system prompt before calling the LLM.
- **AGY-104 (Hydrate system prompt)**: Modified `src/agents/onboardingWorkflow.ts` to read the long-term memory graph from Firestore using the user's `uid`, extracted the entities and concepts ordered by priority, and appended them to the system prompt to enable memory-informed responses. _(Note: Post-PR review identified a fatal bug where the Firestore path was missing the trailing `/graph` segment, causing hydration to silently fail. This slipped past the AGY-103 integration tests because the `firestore-admin` mocks did not strictly validate the exact string path passed to `.doc()`. Fixed by appending `/graph`)._

## Phase 5: Polish & Cross-Cutting Concerns

**Purpose**: Improvements that affect multiple user stories

- [x] AGY-108 Run quickstart.md validation
- [x] AGY-109 Implement max-retry kill-switch (delete after 3 fails) to prevent infinite LLM loops

### Phase Retrospective

- **AGY-108 (Run quickstart.md validation)**: Created `scripts/validate_quickstart.ts` to execute end-to-end testing against real LLM APIs. Scenarios 1, 2, and 3 passed validating async fact extraction, context injection, and fact deduplication successfully. Fixed model naming bugs where `@langchain/google-genai` threw 404s due to attempting to call `models/gemini-1.5-flash` which is actually an invalid model on this tier; restored valid `gemini-3.1-flash-lite` and `gemini-2.5-flash` in the environment to ensure the execution worked successfully.
- **AGY-109 (Max-retry kill-switch)**: Added a poison pill deletion mechanism in `src/api/lib/memory_extractor.ts` to drop `memory_events` documents if `processing_attempts` reach 3, preventing infinite retry loops and poison pill deadlocks while accurately advancing valid documents.

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: No dependencies - can start immediately
- **Foundational (Phase 2)**: Depends on Setup completion - BLOCKS all user stories
- **User Stories (Phase 3+)**: All depend on Foundational phase completion
- **Polish (Final Phase)**: Depends on all desired user stories being complete

### Parallel Opportunities

- All tests for a user story marked [P] can run in parallel
- Once Foundational phase completes, User Stories can be developed sequentially or in parallel.
