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

- [ ] AGY-105 Setup background cron dispatcher

### Phase Retrospective
<!-- Capture mistakes, gaps, and fixes here to sync to JIRA -->

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Core infrastructure that MUST be complete before ANY user story can be implemented

**⚠️ CRITICAL**: No user story work can begin until this phase is complete

- [ ] AGY-106 Implement token-aware semantic pruning in `backend/src/lib/memory_extractor.ts`
- [ ] AGY-107 Define `MemoryEntry` schema using Zod
- [ ] AGY-112 Implement Firestore Security Rules for Memory Graph

**Checkpoint**: Foundation ready - user story implementation can now begin in parallel

### Phase Retrospective
<!-- Capture mistakes, gaps, and fixes here to sync to JIRA -->

## Phase 3: User Story 1 - Automatic Memory Extraction (Priority: P1) [AGY-98] 🎯 MVP

**Goal**: Automatically capture open-ended, structured facts from conversations to enrich user profile.

**Independent Test**: Have a conversation with Atlas, then inspect the Memory Graph in Firestore.

### Tests for User Story 1 ⚠️

- [ ] AGY-100 [P] [AGY-98] Create integration test for memory extraction flow in `backend/tests/memory_extractor.test.ts`

### Implementation for User Story 1

- [ ] AGY-101 [AGY-98] Update `backend/src/api/onboarding.ts` to trigger async extraction job
- [ ] AGY-102 [AGY-98] Implement intent classifier and semantic merge LLM call with `processing_at` timestamp lock in `backend/src/lib/memory_extractor.ts`

**Checkpoint**: At this point, User Story 1 should be fully functional and testable independently

### Phase Retrospective
<!-- Capture mistakes, gaps, and fixes here to sync to JIRA -->

## Phase 4: User Story 2 - Memory-Informed Responses (Priority: P1) [AGY-99]

**Goal**: Atlas's responses reflect facts from the Memory Graph for personalized advice.

**Independent Test**: Start a session with an empty chat history but populated Memory Graph, verify Atlas uses those facts.

### Tests for User Story 2 ⚠️

- [ ] AGY-103 [P] [AGY-99] Create integration test for context hydration in `backend/tests/onboardingWorkflow.test.ts`

### Implementation for User Story 2

- [ ] AGY-104 [AGY-99] Read Memory Graph from Firestore and hydrate system prompt in `backend/src/agents/onboardingWorkflow.ts`

**Checkpoint**: All user stories should now be independently functional

### Phase Retrospective
<!-- Capture mistakes, gaps, and fixes here to sync to JIRA -->

## Phase 5: Polish & Cross-Cutting Concerns

**Purpose**: Improvements that affect multiple user stories

- [ ] AGY-108 Run quickstart.md validation
- [ ] AGY-109 Verify Firestore rate limit compliance and handle OCC retry mechanism

### Phase Retrospective
<!-- Capture mistakes, gaps, and fixes here to sync to JIRA -->

## Dependencies & Execution Order

### Phase Dependencies
- **Setup (Phase 1)**: No dependencies - can start immediately
- **Foundational (Phase 2)**: Depends on Setup completion - BLOCKS all user stories
- **User Stories (Phase 3+)**: All depend on Foundational phase completion
- **Polish (Final Phase)**: Depends on all desired user stories being complete

### Parallel Opportunities
- All tests for a user story marked [P] can run in parallel
- Once Foundational phase completes, User Stories can be developed sequentially or in parallel.
