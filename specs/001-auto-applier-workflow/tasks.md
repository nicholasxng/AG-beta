---
description: "Task list template for feature implementation"
---

# Tasks: Auto Applier End-to-End Workflow

**Input**: Design documents from `/specs/001-auto-applier-workflow/`

**Prerequisites**: plan.md (required), spec.md (required for user stories), research.md, data-model.md, contracts/

**Organization**: Tasks are grouped by user story to enable independent implementation and testing of each story.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependencies)
- **[Story]**: Which user story this task belongs to (e.g., US1, US2, US3)
- Include exact file paths in descriptions

## Path Conventions

- **Web app**: Monolithic structure with `backend/` and `frontend/` roots as defined in `plan.md`.

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Project initialization and basic structure

- [x] T001 Create monolithic project structure per implementation plan (React frontend, Express backend)
- [ ] T002 Initialize LangGraph and GenAI dependencies in backend `package.json`
- [x] T003 Initialize Tailwind CSS and Lucide icons in frontend `package.json`

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Core infrastructure that MUST be complete before ANY user story can be implemented

**⚠️ CRITICAL**: No user story work can begin until this phase is complete

- [ ] T004 Define LangGraph state interfaces (`ProfileState`, `JobMatch`) in `backend/src/api/graph/state.ts`
- [ ] T005 [P] Setup ephemeral Zustand store for log streaming in `frontend/src/lib/ProgressStore.ts`
- [ ] T006 [P] Setup Express server and LangGraph MemorySaver checkpointer in `backend/server.ts`

**Checkpoint**: Foundation ready - user story implementation can now begin.

---

## Phase 3: User Story 1 - Resume Upload & Profile Extraction (Priority: P1) 🎯 MVP

**Goal**: A job seeker uploads their resume, triggering an interactive chat with an Account Manager (AM) agent that extracts constraints into a Profile Canvas.

**Independent Test**: Upload a PDF and interact with the chat UI until a correct Profile Canvas is generated.

### Implementation for User Story 1

- [ ] T007 [US1] Implement `POST /api/upload` endpoint using `multer` in `backend/src/api/upload_routes.ts`
- [ ] T008 [US1] Implement the LangGraph `account_manager.ts` node with structured output parsing in `backend/src/api/graph/account_manager.ts`
- [ ] T009 [US1] Implement `POST /api/coach/chat` endpoint to dispatch state to graph in `backend/src/api/upload_routes.ts`
- [ ] T010 [P] [US1] Create drag-and-drop resume upload UI in `frontend/src/components/SetupScreen.tsx`
- [ ] T011 [US1] Build interactive chat interface and profile canvas display in `frontend/src/components/Coach.tsx`

**Checkpoint**: At this point, User Story 1 should be fully functional.

---

## Phase 4: User Story 2 - Automated Interval Search & Match Analysis (Priority: P1)

**Goal**: The system periodically searches for job openings, scoring them against the profile and presenting them in a list.

**Independent Test**: Manually invoke the `/api/jobs/search` interval with a hardcoded profile and verify the generated job list UI.

### Implementation for User Story 2

- [ ] T012 [P] [US2] Implement HTTP HEAD pre-validation utility for job URLs in `backend/src/api/jobs_routes.ts`
- [ ] T013 [US2] Create the LangGraph `job_matcher.ts` node to evaluate and score jobs in `backend/src/api/graph/job_matcher.ts`
- [ ] T014 [US2] Expose `POST /api/jobs/search` manual trigger endpoint in `backend/src/api/jobs_routes.ts`
- [ ] T015 [US2] Implement `node-cron` scheduler inside `backend/server.ts`
- [ ] T016 [P] [US2] Build `JobDashboard.tsx` to list scored matches in `frontend/src/components/JobDashboard.tsx`

**Checkpoint**: At this point, User Stories 1 AND 2 should both work independently

---

## Phase 5: User Story 3 - Interactive Follow-Up & Pitch Crafting (Priority: P2)

**Goal**: Borderline and good-fit jobs prompt proactive QA from the AM or allow user-initiated drill-downs.

**Independent Test**: Mock a borderline job match and verify the "Follow Up" chat flow.

### Implementation for User Story 3

- [ ] T017 [US3] Extend `account_manager.ts` schema to handle context-aware Q&A for specific jobs in `backend/src/api/graph/account_manager.ts`
- [ ] T018 [US3] Add 'Invoke AM' and 'Follow Up' CTAs to match cards in `frontend/src/components/JobDashboard.tsx`
- [ ] T019 [US3] Route Follow-Up actions back into the Coach chat UI in `frontend/src/components/Coach.tsx`

**Checkpoint**: All user stories should now be independently functional

---

## Phase 6: Polish & Cross-Cutting Concerns

**Purpose**: Improvements that affect multiple user stories

- [ ] T020 Code cleanup and removal of any remaining dummy/mock data
- [ ] T021 Implement Vitest tests for the LangGraph agent state transitions in `backend/tests/account_manager.test.ts`
- [ ] T022 Run `quickstart.md` validation to ensure end-to-end pipeline execution

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: No dependencies - can start immediately
- **Foundational (Phase 2)**: Depends on Setup completion - BLOCKS all user stories
- **User Stories (Phase 3+)**: All depend on Foundational phase completion
  - User stories can then proceed sequentially in priority order (P1 → P2 → P3)
- **Polish (Final Phase)**: Depends on all desired user stories being complete

### User Story Dependencies

- **User Story 1 (P1)**: Can start after Foundational (Phase 2)
- **User Story 2 (P1)**: Can start after Foundational (Phase 2)
- **User Story 3 (P2)**: Depends on US1 (needs the Coach interface) and US2 (needs the Dashboard)
