# Phase 0: Research & Unknowns Resolution

## 1. Server-Sent Events (SSE) with LangGraph

- **Decision**: Use `EventSource` on the React frontend to consume `workflow.streamEvents()` from Express.
- **Rationale**: SSE is natively supported by browsers and LangGraph's `@langchain/core` provides `EventStream` making it perfect for one-way streaming of LLM tokens during the meet and greet phase.
- **Alternatives**: WebSockets (too heavy, requires extra infrastructure) or polling (too slow, clunky UX).

## 2. Interrupts and Human-in-the-Loop

- **Decision**: Use `interrupt()` from `@langchain/langgraph` inside the `meetAndGreet` node.
- **Rationale**: When the Account Partner finishes its message, it must pause execution to wait for user corrections. `interrupt()` gracefully suspends the graph state. The `/message` endpoint will then use `workflow.updateState()` and `invoke(null)` to resume.
- **Alternatives**: Using a separate state machine logic, but LangGraph natively supports `Command` and `interrupt` for this exact use case.
