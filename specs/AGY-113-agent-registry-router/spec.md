# Feature Specification: Supervisor Router & Long-Term Memory

**Feature Branch**: `003-AGY-113`

**Created**: 2026-07-29

**Status**: Draft

**Input**: User description: "Rewrite the specification for Phase 2: The Supervisor Router & Long-Term Memory..."

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Ephemeral Agent Execution (Priority: P1)

As a user interacting with the system, I want my request to be routed to the correct specialized agent (e.g., ResumeWriter) which executes and terminates ephemerally, so that the system remains modular, stateless, and easy to develop locally.

**Why this priority**: Core routing mechanism that underpins the entire AI-AG multi-agent architecture.

**Independent Test**: Can be fully tested by submitting a mock request, verifying the Supervisor dynamically routes to the correct `src/agents/registry/` agent, executes it, and terminates.

**Acceptance Scenarios**:

1. **Given** a user request requiring research, **When** the Supervisor processes the request, **Then** it dynamically imports the Researcher agent from the code registry, executes it, and terminates.

---

### User Story 2 - Short-Term Memory Continuity (Priority: P1)

As a user, I want my immediate conversation history to remain visible in the UI and accessible to the current agent, so that the agent understands the immediate context of my request.

**Why this priority**: Essential for human-in-the-loop chat UX and LangGraph context.

**Independent Test**: Can be tested by verifying Firestore `MemorySaver` correctly logs raw messages and the React UI renders them.

**Acceptance Scenarios**:

1. **Given** an ongoing conversation, **When** the user sends a new message, **Then** the raw message is appended to Firestore and available to the LangGraph thread state.

---

### User Story 3 - Asynchronous Memory Extraction (Priority: P2)

As the system, I want to asynchronously extract long-term semantic facts from finished conversations and save them to Mem0, so that valuable insights about the user are preserved across sessions without blocking the UI.

**Why this priority**: Creates the "Shared Brain" necessary for personalized automation across different tasks and agents.

**Independent Test**: Can be tested by triggering a session end event and verifying an idempotent background task calls Mem0 with the correct `user_id` and raw messages.

**Acceptance Scenarios**:

1. **Given** a LangGraph thread that hits an `interruptBefore` or `__end__` node, **When** the event fires, **Then** an idempotent background task extracts new messages and sends them to Mem0.
2. **Given** a network failure during extraction, **When** the background task retries, **Then** duplicate facts are not created in Mem0 (Idempotency).

---

### User Story 4 - Context Hydration & Graceful Degradation (Priority: P2)

As an ephemeral agent, I want my state to automatically include relevant long-term memories when I boot up, so that I can personalize my work without needing to know about or import Mem0.

**Why this priority**: Implements strict API boundaries (Hyrum's Law) and ensures the system survives third-party API outages.

**Independent Test**: Can be tested by routing to an agent and verifying `State.user_context` is populated. Can also be tested by simulating a Mem0 timeout and verifying the agent still executes with empty context instead of crashing.

**Acceptance Scenarios**:

1. **Given** the Supervisor routing a task, **When** it queries `MemoryService`, **Then** the retrieved Mem0 facts are injected into the agent's `user_context` state field.
2. **Given** the Mem0 API is rate-limiting or down, **When** the Supervisor queries `MemoryService`, **Then** the service catches the error, logs it, and returns `""`, allowing the agent to proceed without crashing.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: The Supervisor Router MUST dynamically scan and invoke ephemeral agents from a code-first registry (e.g., `src/agents/registry/`).
- **FR-002**: The system MUST persist raw chat messages in Firestore for short-term thread state via LangGraph's `MemorySaver`.
- **FR-003**: The system MUST trigger an asynchronous background job to extract semantic memory to the Mem0 SaaS API when a LangGraph session pauses (`interruptBefore`) or completes (`__end__`). The job MUST pass the Firestore `message_id` or `thread_id` to Mem0 to ensure idempotent deduplication.
- **FR-004**: The Supervisor Router MUST query Mem0 for relevant facts using the `user_id` and current request, strictly bounded (e.g., `top_k=5`) to prevent context window bloat before invoking a specialized agent.
- **FR-005**: The Supervisor Router MUST inject retrieved facts into the `user_context: string` field of the LangGraph `State`.
- **FR-006**: Individual agents MUST NOT directly import or interact with the Mem0 SDK.
- **FR-007**: The Supervisor's Mem0 interaction MUST be wrapped in a `MemoryService` that catches network/rate-limit errors and returns an empty string to prevent workflow crashes.

### Key Entities

- **Agent Registry**: Code-based directory of available ephemeral agents and their capabilities.
- **Thread State (Short-Term)**: Raw chat messages stored in Firestore, powering the UI.
- **Semantic Memory (Long-Term)**: Extracted facts stored in Mem0 SaaS, tagged by `user_id`.
- **MemoryService**: The isolated abstraction layer handling all communication with the Mem0 API.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: Agents can be added or removed from the `src/agents/registry/` directory without requiring database updates.
- **SC-002**: The Supervisor successfully injects relevant Mem0 facts into the agent's `State` before execution.
- **SC-003**: Background memory extraction operations execute asynchronously and handle retries idempotently without duplicating facts.
- **SC-004**: System survives a simulated Mem0 API outage (e.g., forced 500 error or timeout) with zero crashed LangGraph threads, gracefully falling back to empty context.
- **SC-005**: Individual agent code files contain zero imports or references to the Mem0 SDK.

## Assumptions

- Users have a reliable internet connection for interacting with the web application.
- The Mem0 SaaS API credentials and environment variables are properly configured.
- LangGraph's event system can reliably trigger background extraction tasks upon node completion or interruption.
