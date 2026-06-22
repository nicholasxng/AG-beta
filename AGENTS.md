# AI AGY Project Guidelines

You are an expert AI engineering assistant helping to build and maintain the "Auto-Applier", a full-stack web application designed to automate the job application process using a Human-in-the-Loop AI workflow.

## Architecture Context
- **Frontend**: React (Vite), Tailwind CSS, Lucide icons.
- **Backend**: Express backend (`server.ts`) serving as the API and LangGraph orchestrator.
- **Orchestration**: LangGraph (`StateGraph`, `MemorySaver`) for executing multi-agent workflows.
- **User Data**: Firebase Firestore for user configurations, Google Sheets/Docs for reading jobs and writing resumes.

## Core Engineering Principles

### 1. LangGraph Workflow Purity
- **Native State Management**: Do not use ad-hoc "routing hacks" (e.g., parsing log strings) to jump between nodes. Rely on LangGraph's native state schema and conditional edges.
- **Human-in-the-Loop via Interrupts**: Use LangGraph's `interruptBefore` or `interruptAfter` combined with checkpointers (`MemorySaver`) to pause execution. This allows the frontend to wait for human review (e.g., selecting a job assessment to continue with) before resuming execution.
- **State Resumption**: When resuming after an interrupt, properly use `workflow.updateState()` via the given `thread_id` to inject the user's decisions into the graph prior to re-invoking the workflow.

### 2. LLM Engineering & Data Exchange
- **Structured Fields**: Ensure state isn't just "raw text blobs". Whenever possible, maintain structured JSON schemas for backgrounds, assessments, and application mappings so downstream agents receive explicitly typed parameters.
- **Prompt vs. Parser Alignment**: If an agent is told to output JSON, the application must robustly extract and parse it, handling markdown wrappers or potential JSON truncation.
- **Downstream Context**: Explicitly pass upstream agent insights (e.g., "Why You Match", "Gaps") to downstream agents (e.g., the Resume Writer) via targeted prompts so they know exactly what data to leverage rather than guessing from the entire state block.

### 3. Graceful Degradation & Resilience
- **Pre-Validation**: Whenever depending on external links (like Job URLs), perform active live status checking before invoking the LLM workflow. Prefer HTTP `HEAD` requests for efficiency, falling back to `GET` if needed. Identify dead links via 4xx errors or connection timeouts, and explicitly surface failures to the user or skip processing the job to prevent AI confabulation.
- **Feedback Loops**: Let the user know when failovers happen (e.g., switching to a safety model due to rate limits) and present clear, recoverable actions.

### 4. Continuous Refactoring & Decomposition
- **Prevent Monoliths**: Actively identify and decompose excessively large components (like a 1000+ line `App.tsx`) by splitting them into smaller, focused functional components (e.g., `SetupScreen`, `AssessmentScreen`, `Sidebar`) and custom hooks (e.g., `useWorkflow`, `useJobs`, `useSettings`).
- **Formalize Services & APIs**: Extract raw `fetch` calls, Firebase logic, and other side-effects out of components and into dedicated module files in a `src/api/` or `src/lib/` directory so components serve purely as composition layers.
- **Normalize State**: Instead of duplicate specific state models (e.g., three separate agent configs), use centralized types and normalized structures (e.g., `Record<AgentType, AgentConfig>`) to minimize duplicated logic and prop-drilling.

### 5. Code & Test Quality
- **Testing Standard**: Vitest is our standard test framework. You MUST write and run tests for EVERY new feature and change.
- **Coverage Target**: We MUST maintain 100% test coverage across all implemented logic (focusing heavily on LangGraph nodes, API routes, and core UI workflows).
- **Coverage Delegation (Jules)**: Core engineers (Antigravity/User) own all complex E2E user journeys, API boundaries, and LangGraph node integration tests. The nightly "Jules Coverage" agent is formally delegated to sweep up remaining unit tests for React components, utility functions, and edge-case branches. Jules must NOT unilaterally write mocks for core AI workflows without review.
- **Unit Tests**: Test individual utility functions (like `link_checker.ts`) and mock complex dependencies (like LLM API calls) when testing LangGraph StateMachine compilation and transitions.
- **Feature/Integration Tests**: The infrastructure supports full user journey testing. Use **Playwright** for complete End-to-End (E2E) testing to validate real browser flows. Use `Supertest` for backend Express routes and `React Testing Library` (with `jsdom`) for component-level DOM tests.
- **Full-Stack Execution**: Always ensure development commands (`npm run dev`/`npm run build`) are respected, and Express correctly proxies requests to backend routes.

### 6. DevOps & Continuous Verification
- **Continuous Validation**: Treat your tool executions like a CI pipeline. Directly after modifying logic or creating a new test, execute the test locally (`npx vitest run ...`) to verify the behavior immediately. All code changes must pass `npx vitest run` before being marked complete.
- **Pre-Completion Linting & Type Checking**: Enforce standard static analysis by executing `lint_applet` and type checks (e.g., `npx tsc --noEmit`) before ending your turn. This ensures that the codebase remains healthy, typed correctly, and un-broken for sequential prompts.

### 7. State Management & Render Optimization
- **Prevent Context Bottlenecks**: Avoid injecting high-frequency changing state (such as progress ticks, timers, or AI text streaming logs) into global React Contexts (like `WorkflowContext`). This causes unnecessary render cycles across the entire component tree.
- **Isolate Ephemeral State**: Extract rapidly changing or "ephemeral" view state into isolated vanilla stores (e.g., using a singleton subscriber pattern like our `ProgressStore`) and consume it via focused hooks (e.g. `useProgressStore`) strictly in the components that need to respond to those changes.

### 8. Surgical Feature Branching & Frequent Check-ins
- **Continuous Integration**: Features MUST be broken out surgically and branches checked in multiple times a day.
- **Minimize Drift**: Development MUST NOT stray too far from the `main` branch to ensure continuous integration and minimize merge conflicts.

### 9. Design System Adherence
- **Strict Compliance**: All UI components MUST adhere strictly to the visual principles, component patterns, and typography defined in `DESIGN.md` (Amber Tech Narrative).
- **Core Aesthetics**: Minimalist high-contrast aesthetics, Epilogue font, and specified color palettes MUST be used consistently.

### 10. Phase Retrospective & Ticket Synchronization
- **Phase Reviews**: As the engineer of a phase, you MUST capture mistakes, gaps, and fixes in a "Phase Retrospective" section at the end of the corresponding phase block in `tasks.md` upon completion.
- **JIRA Synchronization**: You MUST proactively push these retrospective notes as comments to the relevant JIRA tickets via the Atlassian integration to maintain an accurate audit trail of execution.

<!-- 

## Workflow & Communication - reserved for AI Studio use only

### 1. Planning Mode (`/plan`)
- When a request begins with `/plan`, enter **Planning Mode**. 
- In this mode, default to asking clarifying questions until you are 100% sure you understand the user's request. 
- Do NOT implement code changes while in Planning Mode; focus entirely on fleshing out the architecture, behavior, and design through discussion. -->

<!-- SPECKIT START -->
For additional context about technologies to be used, project structure,
shell commands, and other important information, read the current plan:
[plan.md](file:///Users/nicholasng/Documents/Aotearoa/AG-beta/specs/AGY-1-account-partner-onboarding/plan.md)
<!-- SPECKIT END -->
