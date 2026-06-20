# Phase 0: Research & Outline

## Unknown: Reusable Components from /AG-temp
- **Decision**: Adapt `OnboardingModal.tsx` and `LoadingAnimation.tsx` from `/AG-temp/src/components`.
- **Rationale**: The user specifically instructed not to reinvent the wheel. These components provide the required functionality and can be styled according to `DESIGN.md`.
- **Alternatives**: Building entirely from scratch. Rejected to save time and enforce the design system efficiently.

## Unknown: LLM Orchestration
- **Decision**: Use `LangGraph` (`StateGraph`, `MemorySaver`) for the backend workflow (Resume Ingest Node -> Meet & Greet Node -> Finalize Node).
- **Rationale**: Project constitution mandates LangGraph workflow purity.

## Unknown: UI Streaming Contract
- **Decision**: Use Server-Sent Events (SSE) via existing `fetch` mechanisms in `WorkflowService` or standard streaming endpoints.
- **Rationale**: Best approach for streaming token-by-token LLM output to the frontend without heavy WebSockets.

## Unknown: Styling & Aesthetics
- **Decision**: Adhere strictly to the Amber Tech Narrative in `DESIGN.md`. All reused components from `/AG-temp` must be reviewed and refactored if their Tailwind classes do not match the new design tokens (e.g. Epilogue font, amber primary).
- **Rationale**: Instructed by the updated Constitution.
