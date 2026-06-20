# Phase 1: Contracts

## `POST /api/onboarding/upload`
- Accepts `multipart/form-data` with `.pdf` or `.docx`.
- Starts the LangGraph onboarding workflow.
- Returns `threadId`.

## `GET /api/onboarding/stream/:threadId`
- Opens a Server-Sent Events (SSE) stream.
- Emits chunks of LLM output for real-time streaming to the chat UI.
- Emits state updates for the Profile Canvas.

## `POST /api/onboarding/message/:threadId`
- Accepts `{"message": string}`.
- Resumes the LangGraph thread to process the user's correction or affirmation.
