# Implementation Plan: Account Partner Onboarding

**Branch**: `001-agy-1` | **Date**: 2026-06-17 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `/specs/AGY-1-account-partner-onboarding/spec.md`

## Summary

Implement the "Account Partner" onboarding journey. Users log in via a full-page **LoginScreen**. If it's their first time, they are routed through a 4-step split-screen FTUE (Welcome -> Intent -> Upload CV -> Voicemail). Users upload a `.pdf` or `.docx` resume, which is extracted by a low-cost Gemini model via a LangGraph orchestration backend. The extracted profile is presented on a frontend "profile canvas", and the Account Partner initiates a real-time token-streamed chat to verify the data and gather missing context (intangibles, motivations, etc.). The final output includes a structured **Search Brief Matrix**. We will style the UI according to the `DESIGN.md` Azure Minimalist theme, and introduce a dedicated **Profile Editor** tab featuring a visual matrix and "+ Add Signal" modals for manual JSON tuning.

_New in this plan_: Raw resumes will be securely stored in Firebase Storage for downstream search capabilities, and users can upload replacement resumes via the Profile Editor.

## Technical Context

**Language/Version**: TypeScript (Node/Vite React)

**Primary Dependencies**: React, Tailwind CSS, LangGraph (JS), Express, @google/genai

**Storage**: Firebase Firestore (for final profile save), Firebase Storage (for raw resume files), MemorySaver (for LangGraph state)

**Testing**: Vitest

**Target Platform**: Web Browsers

**Project Type**: Web Application

**Performance Goals**: < 15s initial resume extraction, real-time token streaming for chat

**Constraints**: Must rigorously adhere to `DESIGN.md` (Azure Minimalist) and reuse `/AG-temp` components.

**Scale/Scope**: End-to-end onboarding workflow (Login Page + Split-screen FTUE + Canvas + Backend LangGraph Graph)

### Phase 0: TDD & API Contracts

- Initialize LangGraph orchestrator (`onboardingWorkflow.ts`) and define state schemas.
- Set up base Express API endpoints (`/upload`, `/stream/:threadId`, `/message/:threadId`).

### Phase 1: Setup (Shared UI Infrastructure)

- Implement `LoginScreen.tsx` and integrate resume detection logic to trigger the FTUE.
- Adapt shared components (`OnboardingModal.tsx` as a 4-step split-screen FTUE, `LoadingAnimation.tsx`).

### Phase 2: User Story 1 (Resume Upload & Initial Profile Generation MVP)

- Create `ProfileCanvas.tsx` to display extracted resume data.
- Connect the FTUE to the `/upload` endpoint.
- Implement the `ingestResume` LangGraph node using the Gemini API for native multimodal extraction (no pdf-parse).
- Decompose monolithic UI into `AppShell.tsx` and isolated components.

### Phase 2.5 & 2.6: Tests & Adversarial Hardening

- Establish Integration Boundary Tests (Supertest API tests, Playwright E2E tests).
- Harden `ingestResume` node against JSON parsing failures and add retry logic.

### Phase 3: User Story 2 (Account Partner Meet & Greet Verification)

- Create `<ChatInterface />` component for real-time streamed chat.
- Buffer `workflow.streamEvents()` natively via React's `EventSource` on `GET /stream/:threadId`.
- Resume execution from `interruptBefore` via `POST /message/:threadId`.
- Add loop guard (`detectRepetition`) and native LLM fallback routing (configured via `GEMINI_PRIMARY_MODEL` and `GEMINI_FALLBACK_MODEL` environment variables).

### Phase 4: User Story 3 (Final Profile Synthesis)

- Implement `finalizeProfile` node to output summary to chat.
- Save final `UserProfile` state into Firestore database.

### Phase 5: User Story 4 (GUI Profile Editor)

- Create a dedicated `<ProfileEditor />` tab for raw JSON editing, locked when the chat is streaming.
- Implement `<SearchBriefMatrix />` and `<AddSignalModal />` to visually represent the 4x4 matrix.

### Phase 6: Polish & Cross-Cutting Concerns

- Extract SSE state to `ChatStore.ts` using `useSyncExternalStore`.
- UX Polish & Design System Alignment across all components.

### Phase 7: User Story 5 (Resume Storage & Replacement)

- Set up Firebase Storage upload during FTUE `POST /upload` endpoint.
- Store the Firebase Storage URL in the User Profile Firestore document (`resumeStorageUrl`).
- Add "Upload New Resume" button and flow to `ProfileEditor.tsx`.
- Create new API logic to overwrite the resume in Storage, extract text with Gemini, and perform a "Smart Merge" with the existing profile JSON.
- Inject a hidden user message into the LangGraph state to force the Account Partner to acknowledge the resume update and summarize changes.

### Phase 8: User Story 6 (Returning User Continuity)

- Implement a Firestore message log (`users/{userId}/messages/{messageId}`) as a durable parallel store to LangGraph's MemorySaver.
- Update `/history/:threadId`, `/message/:threadId`, and `/stream/:threadId` endpoints to read/write from the Firestore messages subcollection.
- Update `AppShell.tsx` and `ChatInterface.tsx` to properly hydrate history for returning users without race conditions (avoiding auto-triggered greetings if history already exists).

## Constitution Check

_GATE: Must pass before Phase 0 research. Re-check after Phase 1 design._

- [x] Does this rely on native LangGraph schemas (No ad-hoc routing hacks)?
- [x] Are JSON schemas used for agent data exchange?
- [x] Are external dependencies pre-validated (Graceful degradation)?
- [x] Does this decompose large components and normalize state?
- [x] Are Vitest tests planned for all new features?
- [x] Are ephemeral states isolated outside of global React context?
- [x] Is this feature scoped surgically to allow multiple check-ins per day?
- [x] Are UI components adhering strictly to DESIGN.md?

## Project Structure

### Documentation (this feature)

```text
specs/[###-feature]/
├── plan.md              # This file (/speckit-plan command output)
├── research.md          # Phase 0 output (/speckit-plan command)
├── data-model.md        # Phase 1 output (/speckit-plan command)
├── quickstart.md        # Phase 1 output (/speckit-plan command)
├── contracts/           # Phase 1 output (/speckit-plan command)
└── tasks.md             # Phase 2 output (/speckit-tasks command - NOT created by /speckit-plan)
```

### Source Code (repository root)

```text
src/
├── agents/             # LangGraph definitions
│   └── onboardingWorkflow.ts
├── api/                # Express backend routes
│   └── onboarding.ts
├── components/         # UI components
│   ├── LoginScreen.tsx
│   ├── OnboardingModal.tsx
│   ├── LoadingAnimation.tsx
│   ├── ProfileCanvas.tsx
│   ├── ChatInterface.tsx
│   ├── ProfileEditor.tsx
│   ├── SearchBriefMatrix.tsx
│   └── AddSignalModal.tsx
├── hooks/
│   └── useOnboarding.ts
├── lib/
│   └── apiClient.ts
```

**Structure Decision**: Utilizing the existing single-project web app structure (Express + Vite React concurrently). The `agents` folder will house the LangGraph definitions, while `components` will hold the adapted `/AG-temp` UI.

## Complexity Tracking

No violations.
