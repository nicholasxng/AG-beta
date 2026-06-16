# Research & Architectural Decisions

## 1. Background Interval Execution
- **Decision**: Use `node-cron` within the Express backend for the MVP interval job search.
- **Rationale**: Avoids the complexity of setting up external task queues (like Celery or BullMQ) while the scale is 1 concurrent user for testing. LangGraph's `MemorySaver` will allow the cron to hydrate the user's graph state and perform the search.
- **Alternatives considered**: Triggering via a frontend `setInterval` (rejected due to tab sleeping), AWS Lambda (rejected for MVP simplicity).

## 2. Job URL Pre-Validation
- **Decision**: Implement an HTTP HEAD check on all job URLs before passing them to the LangGraph `job_matcher.ts`.
- **Rationale**: Enforces Constitution Core Principle III (Graceful Degradation). If a job board listing goes offline, the LLM won't waste tokens or confabulate results.
- **Alternatives considered**: Passing URLs directly to an LLM tool (rejected due to token cost and hallucination risk).

## 3. Ephemeral State Logging
- **Decision**: Rely purely on `useProgressStore.ts` (Zustand vanilla store) to dispatch streaming logs from the AM agent to the frontend.
- **Rationale**: Enforces Constitution Core Principle VI. The React Context tree will not re-render every time a log token is received from Gemini.
