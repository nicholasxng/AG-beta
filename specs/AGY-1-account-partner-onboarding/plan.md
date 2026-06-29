# Implementation Plan: Account Partner Onboarding

**Branch**: `001-agy-1` | **Date**: 2026-06-17 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `/specs/AGY-1-account-partner-onboarding/spec.md`

## Summary

Implement the "Account Partner" onboarding journey. Users log in via a full-page **LoginScreen**. If it's their first time, they are routed through a 4-step split-screen FTUE (Welcome -> Intent -> Upload CV -> Voicemail). Users upload a `.pdf` or `.docx` resume, which is extracted by a low-cost Gemini model via a LangGraph orchestration backend. The extracted profile is presented on a frontend "profile canvas", and the Account Partner initiates a real-time token-streamed chat to verify the data and gather missing context (intangibles, motivations, etc.). The final output includes a structured **Search Brief Matrix**. We will style the UI according to the `DESIGN.md` Azure Minimalist theme, and introduce a dedicated **Profile Editor** tab featuring a visual matrix and "+ Add Signal" modals for manual JSON tuning.

## Technical Context

**Language/Version**: TypeScript (Node/Vite React)

**Primary Dependencies**: React, Tailwind CSS, LangGraph (JS), Express, @google/genai

**Storage**: Firebase Firestore (for final profile save), MemorySaver (for LangGraph state)

**Testing**: Vitest

**Target Platform**: Web Browsers

**Project Type**: Web Application

**Performance Goals**: < 15s initial resume extraction, real-time token streaming for chat

**Constraints**: Must rigorously adhere to `DESIGN.md` (Azure Minimalist) and reuse `/AG-temp` components.

**Scale/Scope**: End-to-end onboarding workflow (Login Page + Split-screen FTUE + Canvas + Backend LangGraph Graph)

### Phase 0: TDD & API Contracts
- Initialize LangGraph orchestrator (`onboardingWorkflow.ts`) and define state schemas.
- Set up base Express API endpoints (`/upload`, `/stream/:threadId`, `/message/:threadId`).
- Write Vitest unit tests for the LangGraph workflow prior to implementation.

### Phase 1: Setup (Shared UI Infrastructure)
- Implement `LoginScreen.tsx` and integrate resume detection logic to trigger the FTUE.
- Adapt shared components (`OnboardingModal.tsx` as a 4-step split-screen FTUE, `LoadingAnimation.tsx`) to match Azure Minimalist design.

### Phase 2: User Story 1 (Resume Upload MVP)
- Create `ProfileCanvas.tsx` to display extracted resume data.
- Connect the FTUE to the `/upload` endpoint.
- Implement the `ingestResume` LangGraph node using the Gemini API for data extraction.
- Establish Integration Boundary Tests (Supertest API tests, Playwright E2E tests) and Adversarial Hardening (JSON parsing resilience).

### Phase 3 Extensions (Meet & Greet SSE)
- Create `<ChatInterface />` component for real-time streamed chat with the Account Partner.
- Buffer `workflow.streamEvents()` natively via React's `EventSource` on `GET /stream/:threadId`.
- Resume execution from `interruptBefore` via `POST /message/:threadId`.

### Phase 4 Extensions (Profile Editor & Search Brief)
- Create a dedicated `<ProfileEditor />` tab for raw JSON editing, locked when the chat is streaming.
- Implement `<SearchBriefMatrix />` and `<AddSignalModal />` to visually represent the 4x4 matrix (Categories x Fit Levels) and append user-defined signals.

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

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
