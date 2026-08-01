# Phase 0: Research & Architecture Decisions

## Decision 1: Agent Registry Implementation

- **Decision**: Use a static code-first registry object exported from `src/agents/registry/index.ts`.
- **Rationale**: Rule #14 prioritizes developer velocity. Building a full DB-backed schema with CRUD operations for agents is overkill for a single-pilot local app. A TypeScript object mapping agent names to their LangGraph node functions is type-safe and instant to update.
- **Alternatives considered**: Storing agent configurations in Firestore and compiling the LangGraph dynamically on boot.

## Decision 2: Mem0 Idempotency Key & Storage Lock

- **Decision**: Perform an atomic write in Firestore (e.g., checking/creating a document in an `extracted_messages` subcollection) using the `message_id` as an idempotency guard _before_ dispatching to Mem0.
- **Rationale**: Solves the race condition where concurrent hits to the background extraction event (e.g., double clicking HITL resume) would bypass in-memory deduplication and create duplicate facts.

## Decision 3: Defensive Background Event Isolation

- **Decision**: Wrap the Node.js `EventEmitter` for Mem0 extraction in a strict `try/catch` boundary with dedicated error logging, ensuring the Express process never crashes due to unhandled promise rejections.
- **Rationale**: Decouples the Mem0 extraction latency from the user-facing request latency while hardening the backend against third-party API instability.

## Decision 4: MemoryService Reliability Patterns

- **Decision**: Implement a 1500ms timeout budget for memory hydration during routing, and a circuit breaker that fails open (returning `""`) when Mem0 degrades.
- **Rationale**: Prevents cascading latency from the SaaS API from blocking LangGraph state compilation.

## Decision 5: Supervisor Infinite Loop Breaker

- **Decision**: Add a `routing_history: string[]` field to the LangGraph state to track agent hops. The Supervisor will enforce a hard limit (e.g., max 5 hops) and force the workflow to an `__end__` state or human escalation if exceeded.
- **Rationale**: Prevents infinite routing loops (A -> B -> A) which would drain LLM tokens rapidly.

## Decision 6: HITL Resumption & Self-Correction

- **Decision**: The `POST /api/chat/resume` endpoint will accept `approve`, `reject`, or `modify` payloads. For `reject`/`modify`, we use `workflow.updateState()` to inject the human's structured feedback directly into the LangGraph state.
- **Rationale**: Allows the upstream agent to self-correct based on human feedback instead of just permanently suspending the thread.
