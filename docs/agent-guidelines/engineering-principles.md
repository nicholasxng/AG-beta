# Engineering Principles

## 1. Workflow Purity

- **Route on structured state, not content inference.** Routing decisions in any orchestration layer (LangGraph, custom state machines, etc.) MUST be based on explicit sentinel values written into the graph state by agent nodes — never on substring matching, log parsing, or content-guessing from message text. LangGraph-specific implementation guidance belongs in the feature `plan.md`.
- **Human-in-the-Loop via interrupts, not polling.** Pause execution at defined breakpoints. Inject human decisions back into state before resuming; never re-derive them from message history.
- **Audit accumulating state for per-turn reset requirements.** Any state field that accumulates across turns (e.g., history arrays, output maps) MUST have a deliberate per-turn reset strategy. Stale accumulated state silently short-circuits conditional edges. Document the reset strategy in the feature `plan.md`.

## 2. LLM Engineering & Data Exchange

- **Structured state over text blobs.** Agent state must use typed JSON schemas, not raw string fields. Downstream agents receive explicitly typed parameters, not prompts asking them to guess from the full state block.
- **Prompt-to-parser alignment.** If a prompt specifies JSON output, the parser MUST robustly handle markdown wrappers, truncation, and partial responses. Never assume clean output.
- **Explicit context injection.** Pass upstream insights (e.g., match rationale, identified gaps) explicitly into downstream prompts. Agents must not be expected to re-derive context from the whole state history.

## 3. Graceful Degradation & Resilience

- **Pre-validate before invoking LLMs.** Check external dependencies (URLs, APIs) before running the workflow. Use `HEAD` requests first; fall back to `GET`. Surface dead links to the user — never silently pass them to the LLM and risk confabulation.
- **Fail open on non-critical integrations.** Long-term memory, logging enrichment, and analytics enrichment must time out gracefully and degrade to no-op. The main user flow must never block on them.
- **Surface failovers.** Tell the user when a fallback fires (e.g., model switch due to rate limit). Present a clear, recoverable action.

## 4. Continuous Refactoring & Decomposition

- **No monoliths.** Any file exceeding ~300 lines is a candidate for decomposition. Split into focused functional components and custom hooks. Components are composition layers — side effects and service calls belong in `src/api/` or `src/lib/`.
- **Extract at first duplication.** If the same logic appears twice, extract it. If the same service call appears twice, centralize it.
- **Normalize state shapes.** Avoid duplicated config models. Use centralized types and normalized structures to minimize prop-drilling and divergent representations of the same domain entity.

## 5. State Management & Render Optimization

- **No high-frequency state in global context.** Progress ticks, streaming tokens, and timer updates injected into a global React Context cause full component-tree re-renders. This is a hard prohibition.
- **Isolate ephemeral state.** SSE streams, typing indicators, and any sub-second changing state MUST live in vanilla singleton stores (e.g., `useSyncExternalStore` pattern). Only the components that need it subscribe to it.

## 6. Project Scale & Pragmatism

This is a personal, localhost-first tool for a single user. Optimize for **developer velocity and simplicity**.

- Do not build custom event-sourcing queues, lock managers, or cron dispatchers when a managed SaaS alternative exists (see: Mem0 replacing the AGY-97 custom memory pipeline).
- Do not over-engineer for multi-tenancy, enterprise compliance, or horizontal scalability unless explicitly requested.
- Managed cloud services (Firestore, Mem0 SaaS) are acceptable trade-offs for local-first simplicity.
