# Feature Specification: Agent Registry and Supervisor Router

**Feature Branch**: `003-AGY-113`

**Created**: 2026-07-29

**Status**: Draft

**Input**: User description: "Build a dynamic multi-agent orchestration platform. We need an 'Agent Registry' stored in the database where developers can define new specialized AI agents (their names, descriptions, and capabilities) without hardcoding them into the app. We also need a 'Supervisor Router' that acts as a traffic cop—it reads what the user is asking for, checks the registry for available agents, and routes the request to the right one. Additionally, we need a 'Human-in-the-Loop (HITL) Engine' so these agents can pause their work and ask the user for approval before taking important actions. Finally, build one simple proof-of-concept 'Researcher Agent' to prove that the registry, routing, and approval pauses all work end-to-end."

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Dynamically Registering a New Agent (Priority: P1)

As a platform developer, I want to define a new specialized AI agent in the database without modifying the core application code, so that I can easily expand the platform's capabilities.

**Why this priority**: Without the ability to define agents dynamically, the router has nothing to route to, making this the foundational capability of the entire epic.

**Independent Test**: Can be fully tested by inserting a new agent definition into the database and verifying that the platform correctly retrieves and recognizes the agent.

**Acceptance Scenarios**:

1. **Given** a running platform, **When** a developer adds a new agent configuration (name, description, capabilities) to the database, **Then** the platform makes this agent available for routing without requiring a restart or deployment.

---

### User Story 2 - Routing to the Correct Agent (Priority: P1)

As a user, I want the system to automatically understand my request and assign it to the most capable specialized AI agent available in the registry, so that I get the most accurate and efficient assistance.

**Why this priority**: Dynamic routing is the core value proposition of a multi-agent platform, acting as the traffic cop for all interactions.

**Independent Test**: Can be fully tested by submitting various requests and verifying that the system assigns the task to the correct agent based on their defined capabilities.

**Acceptance Scenarios**:

1. **Given** the user asks a research question, **When** the Supervisor Router processes the request, **Then** it routes the task to the Researcher Agent based on the registry definition.
2. **Given** the user asks a question with no matching agent, **When** the Supervisor Router processes the request, **Then** it handles the request gracefully (e.g., answering directly or notifying the user).

---

### User Story 3 - Human-in-the-Loop (HITL) Approval (Priority: P1)

As a user, I want the AI agents to pause and ask for my explicit approval before executing critical or irreversible actions, so that I maintain control over the process.

**Why this priority**: Safety and trust are paramount in an autonomous system; agents must not take high-stakes actions without human oversight.

**Independent Test**: Can be fully tested by triggering an agent action configured as a breakpoint and verifying the system suspends execution to await user input.

**Acceptance Scenarios**:

1. **Given** an agent reaches a configured breakpoint, **When** it attempts to proceed, **Then** the system pauses execution and prompts the user for approval.
2. **Given** the system is paused for approval, **When** the user grants permission, **Then** the agent resumes execution.
3. **Given** the system is paused for approval, **When** the user denies permission or provides feedback, **Then** the agent modifies its behavior or aborts the action accordingly.

---

### Edge Cases (Resolved in Requirements)

- **Multiple agents equally capable**: Addressed by FR-013 (deterministic priority score).
- **Invalid schema/missing fields**: Addressed by FR-014 (schema validation boundary to prevent server crashes).
- **Database temporarily unreachable**: Addressed by FR-015 (graceful degradation and user notification).
- **Timeout SLA**: Addressed by FR-009.
- **Agent fails/loops**: Addressed by FR-011 and FR-016 (surface failover to user).
- **Double-clicks on HITL resumption**: Addressed by FR-012 (idempotency).

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: The system MUST read agent definitions (Agent Registry) dynamically from the database. Note: "Dynamic" applies to agent identity, prompts, and capability *assignment*; the executable tool functions themselves MUST map to physically deployed code to prevent arbitrary code execution vulnerabilities.
- **FR-002**: Agent definitions MUST include fields for name, description, capabilities/tools, and HITL breakpoints.
- **FR-003**: The Supervisor Router MUST analyze incoming user requests and select the appropriate agent from the registry based on capability descriptions. To prevent context window exhaustion, this selection MUST be bounded (e.g., passing a maximum of the top 20 active agent descriptions to the router LLM).
- **FR-004**: The system MUST implement a Human-in-the-Loop (HITL) engine that pauses agent execution at predefined breakpoints.
- **FR-005**: The HITL engine MUST surface a prompt to the user and wait for explicit approval or rejection before allowing the agent to proceed. The frontend MUST determine this paused state via an explicit transport layer (e.g., SSE streaming or active polling of the `thread_id` status).
- **FR-006**: The system MUST include a proof-of-concept "Researcher Agent" registered in the database to validate the end-to-end flow.
- **FR-007**: The Supervisor Router MUST use an in-memory cache synchronized via Firestore `onSnapshot` listeners to avoid database queries on every routing decision.
- **FR-008**: The Agent Registry schema MUST enforce explicit versioning (e.g., `schemaVersion`) and structured tool capability contracts (e.g., JSON schema) for each agent.
- **FR-009**: The HITL engine MUST implement a timeout policy that defaults to rejection or escalation if user approval is not received within a defined SLA.
- **FR-010**: The HITL prompt MUST present the user with the agent's reasoning trace and expected consequences, not just the action name.
- **FR-011**: The system MUST define a fallback routing chain (e.g., retry, degraded mode, human escalation) for agent execution failures.
- **FR-012**: HITL resumption endpoints MUST be idempotent to safely handle duplicate approval requests (e.g., double-clicks or network retries). Resumption MUST explicitly use `workflow.updateState()` tied to the active `thread_id`.
- **FR-013**: If multiple agents are equally capable of handling a request, the router MUST use a deterministic tie-breaker (e.g., a configurable priority score or default fallback agent).
- **FR-014**: The `onSnapshot` listener updating the in-memory cache MUST implement strict schema validation (e.g., using Zod) and a `try/catch` boundary to ensure invalid database configurations log an error but DO NOT crash the main server process.
- **FR-015**: If the database is unreachable, the system MUST fallback to a stale cache or a degraded rule-based mode, explicitly notifying the user of the degraded state.
- **FR-016**: If the Supervisor Router triggers a failover/fallback chain (per FR-011), the UI MUST explicitly notify the user that a fallback agent has taken over.
- **FR-017**: To maintain LangGraph Workflow Purity, dynamic agent execution MUST be handled by a single generic `DynamicAgentNode` that reads the configuration at runtime, rather than attempting to dynamically recompile the `StateGraph` geometry on the fly.

### Key Entities

- **Agent Configuration**: A database record representing a specialized agent, including its identity (name, description), capabilities (tools), and configured HITL breakpoints.
- **Routing Decision**: The outcome of the Supervisor Router determining which Agent Configuration best matches a user request.
- **HITL Breakpoint**: A defined point in an agent's execution where it must pause and request user approval.
- **Context State Schema**: A strictly budgeted and structured state object passed between the Supervisor Router and sub-agents to prevent context exhaustion and silent truncation.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: A new agent can be added to the registry and successfully routed to without any modifications to application code.
- **SC-002**: The Supervisor Router correctly routes 100% of explicit requests to the Researcher Agent.
- **SC-003**: The HITL engine successfully pauses execution and waits for human input 100% of the time when a configured breakpoint is reached.
- **SC-004**: The proof-of-concept Researcher Agent successfully completes an end-to-end workflow (receive request, execute, pause for approval, resume, finish).

## Assumptions

- The existing Firebase Firestore database will be used to store the Agent Registry.
- The proof-of-concept "Researcher Agent" will have basic, simulated, or pre-existing tools (like a basic search capability) sufficient only for validation.
- The UI for the HITL approval prompt is minimal and functional for this phase, prioritizing the underlying orchestration mechanics over complex design.
