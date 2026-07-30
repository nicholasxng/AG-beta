# Implementation Plan: Supervisor Router & Long-Term Memory

**Branch**: `003-AGY-113` | **Date**: 2026-07-29 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `specs/AGY-113-agent-registry-router/spec.md`

## Summary

Implement a multi-agent orchestration architecture where a LangGraph Supervisor Router dynamically routes tasks to ephemeral agents defined in a code-first registry (`src/agents/registry/`). Short-term context is persisted via Firestore `MemorySaver`, while long-term semantic memory is asynchronously extracted to Mem0 and hydrated into the LangGraph state (capped at `top_k=5`) via a resilient `MemoryService` wrapper. 
The system features strict isolation (background events), circuit breakers for infinite routing loops, and robust HITL resumption that allows for human modification and rejection.

## Technical Context

**Language/Version**: TypeScript, Node.js (Vite React frontend, Express backend)

**Primary Dependencies**: `@langchain/langgraph`, `@langchain/core`, `firebase-admin`, Mem0 Node.js SDK

**Storage**: Firebase Firestore (Thread State & Idempotency Tracking), Mem0 SaaS API (Long-Term Memory)

**Testing**: Vitest, React Testing Library

**Target Platform**: Localhost (macOS), Node.js server environment

**Project Type**: Full-stack Web Application (Agent Orchestration Backend)

**Performance Goals**: Supervisor routing decision < 1s, non-blocking background extraction with 1.5s timeout on MemoryService

**Constraints**: Agents must not import Mem0 (Strict Abstraction), Mem0 timeouts must gracefully degrade (Empty string fallback via Circuit Breaker), idempotent extractions using atomic Firestore writes.

**Scale/Scope**: Single pilot user (Rule #14: Architectural Pragmatism, local-first)

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

- **LangGraph Workflow Purity**: PASS. Routing relies on standard conditional edges, HITL relies on `interruptBefore` and checkpointers. State injection for human feedback.
- **Graceful Degradation & Resilience**: PASS. `MemoryService` implements strict latency timeouts (1500ms) and fails open. Background extraction is wrapped in strict `try/catch`.
- **State Management & Render Optimization**: PASS. Agents pass structured data via `agent_outputs` to prevent context bloating.
- **Architectural Pragmatism (Rule #14)**: PASS. Choosing Mem0 SaaS and a code-first registry over complex local vector DBs.

## Project Structure

### Documentation (this feature)

```text
specs/AGY-113-agent-registry-router/
├── plan.md              # This file
├── research.md          # Phase 0 output
├── data-model.md        # Phase 1 output
├── quickstart.md        # Phase 1 output
├── contracts/           # Phase 1 output
└── tasks.md             # Phase 2 output
```

### Source Code (repository root)

```text
src/
├── agents/
│   ├── registry/          # Code-first agent definitions
│   │   ├── index.ts
│   │   └── Researcher.ts  # PoC Agent
│   ├── supervisor.ts      # Main LangGraph Supervisor logic
│   └── state.ts           # LangGraph State definitions
├── api/
│   └── memoryService.ts   # Mem0 integration & extraction job
└── lib/
    └── firestore.ts       # Firestore config and LangGraph checkpointer
```

**Structure Decision**: Integrated directly into the existing React/Express monolithic full-stack structure under `src/agents/` and `src/api/` to prevent over-engineering (Rule #4 and Rule #14).
