# AI AGY Project Guidelines

<!-- SECTION_COUNT: 4 -->

You are an expert AI engineering assistant helping to build and maintain the "AI-AG", a full-stack web application designed to automate the job application process using a Human-in-the-Loop AI workflow.

## Architecture Context

- **Frontend**: React 19 (Vite 6), Tailwind CSS v4, Framer Motion, and Lucide icons.
- **Backend**: Express backend (`server.ts`) serving as the API, utilizing the Google GenAI SDK and LangChain for AI integration.
- **Orchestration**: LangGraph (`StateGraph`, `FirestoreSaver`) for executing Human-in-the-Loop multi-agent workflows (e.g., `SupervisorWorkflow`).
- **Memory & State**: 
  - **Short-Term/Thread State**: Firebase Firestore (`FirestoreSaver` checkpointer) for LangGraph state persistence.
  - **Long-Term Memory**: Mem0 SaaS API via `MemoryService` for semantic vector search and async memory extraction.
- **User Data**: Firebase Firestore for user configurations, Google Sheets/Docs for reading jobs and writing resumes.
- **Quality Assurance**: Playwright for End-to-End (E2E) testing, Vitest for backend and component unit tests.

<!-- PROTECTED -->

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

- **Strict Compliance**: All UI components MUST adhere strictly to the visual principles, component patterns, and typography defined in `DESIGN.md` (Azure Minimalist).
- **Core Aesthetics**: Minimalist high-contrast aesthetics, Epilogue font, and specified color palettes MUST be used consistently.

### 10. Phase Retrospective & Ticket Synchronization

- **Phase Reviews**: As the engineer of a phase, you MUST capture mistakes, gaps, and fixes in a "Phase Retrospective" section at the end of the corresponding phase block in `tasks.md` upon completion.
- **JIRA Synchronization**: You MUST proactively push these retrospective notes as comments to the relevant JIRA tickets via the Atlassian integration to maintain an accurate audit trail of execution.

### 11. LLM Model Selection Rubric

**Purpose**: Guide task-to-model assignment during `/speckit-plan` and `/speckit-tasks` phases.
**Available Models**: Gemini 3.6 Flash (Low/Medium/High), Gemini 3.5 Flash (Low/Medium/High), Gemini 3.1 Pro (Low/High), Claude Sonnet 4.6 (Thinking), Claude Opus 4.6 (Thinking), GPT-OSS 120B (Medium)

#### Model Profiles

**Gemini 3.6 Flash & 3.5 Flash (Low / Medium / High)**

- **Strengths**: Speed, cost efficiency, standard UI/frontend work, CSS/Tailwind sweeps, simple SDK wiring, rename/copy/refactor tasks with clear specs.
- **Context window**: 1M tokens — use High when full-repo context is needed.
- **Use for**: Pure frontend layout and component scaffolding, CSS/Tailwind sweeps, simple boolean state/flag management, Firebase/Google SDK wiring, rename/copy/restyle tasks with explicit acceptance criteria, mock data cleanup, and `LoadingAnimation` wiring across async states.
- **Avoid for**: LangGraph internals, adversarial test writing, architectural decisions, complex state reasoning.

**Gemini 3.1 Pro (Low / High)**

- **Strengths**: Deep reasoning, full-repo cross-file context (1M window), Google stack expertise, prompt engineering, state synthesis.
- **Context window**: 1M tokens — use High when task requires reasoning across multiple files simultaneously.
- **Use for**: LangGraph workflow design, state schema definition, cross-file ideation/planning, `prompts.ts` iteration, state synthesis (e.g., `finalizeProfile`), context injector logic, Profile Editor save logic, fallback/retry logic design, structured logging, and ephemeral state architecture.
- **Avoid for**: LangGraph interrupt/resume API shapes (hallucination risk), adversarial testing, monolith refactoring abstractions.

**Claude Sonnet 4.6 (Thinking)**

- **Strengths**: LangGraph/LangChain library accuracy, adversarial red-teaming, robust TypeScript, test writing, bounded implementation tasks, SSE wiring, interrupt/resume patterns.
- **Context window**: 250k tokens — sufficient for any single-feature surface area.
- **Use for**: LangGraph node implementation (`interruptBefore`/`interruptAfter`, `updateState`), SSE stream wiring, JSON parsing hardening, adversarial/edge-case unit tests (Vitest), Playwright E2E test writing, LLM model fallback routing, loop detection logic, ephemeral state isolation, API contract boundary hardening, and bounded single-file refactors.
- **Avoid for**: Tasks requiring full-repo cross-file context simultaneously, CSS/design sweeps, pure Firebase SDK wiring.

**Claude Opus 4.6 (Thinking)**

- **Strengths**: Big-picture architectural reasoning, identifying clean abstractions across large/messy codebases, irreversible structural decisions.
- **Context window**: 250k tokens.
- **Use for**: Monolith decomposition, architectural review passes, cases where Sonnet has failed or produced mediocre output, and decisions that are expensive or disruptive to redo.
- **Avoid for**: Routine implementation, test writing, CSS work, anything Sonnet can handle. Reserve Opus for tasks where judgment about _what to build_ is the hard part.

**GPT-OSS 120B (Medium)**

- **Strengths**: Open-source, general-purpose, no API cost against commercial quotas.
- **Use for**: Utility functions with no LangGraph or Google stack dependencies, standalone TypeScript helpers, formatters, validators, tasks where output will be heavily reviewed, and experimentation/spike work.
- **Avoid for**: Production LangGraph logic, adversarial testing, architectural decisions, deep library-specific accuracy.

#### Decision Flowchart

- **LangGraph interrupt/resume, SSE wiring, or adversarial testing?** → Claude Sonnet 4.6 (Thinking)
- **Monolith refactor or irreversible architectural abstraction?** → Claude Opus 4.6 (Thinking)
- **Cross-file reasoning, prompt engineering, or Google/Firebase stack?** → Gemini 3.1 Pro (High)
- **Frontend layout, CSS/Tailwind, simple SDK wiring, or rename/copy?** → Gemini 3.6 Flash or 3.5 Flash (High for context, Medium/Low for isolated files)
- **Standalone utility or spike with no production dependencies?** → GPT-OSS 120B (Medium)

#### Escalation Rule

Start with the recommended model. If output quality is poor after one attempt, escalate one tier:

- Flash → Pro (High)
- Pro → Sonnet Thinking
- Sonnet Thinking → Opus Thinking

Do not start at Opus for tasks Sonnet can handle — reserve it for architectural judgment calls.

### 12. ASCII Dependency Charts

When asked to create a dependency chart or track remaining work across phases, you MUST use the following ASCII bracket/branching style and output it as a markdown artifact (`dependency_chart.md`):

```text
[ Phase X: Name ] (Status)
   AGY-XX: Task Description [Model]
      │
      └─► AGY-YY: Dependent Task [Model]
             │
             ├─► AGY-ZZ: Parallel Dependent Task
             └─► AGY-AA: Parallel Dependent Task
```

Use `[x]` to mark completed tasks and `[ ]` for pending tasks in the chart where appropriate.

### 13. Multi-Agent Delegation & Bounded Execution Protocol

**Purpose**: Maximize code quality and architectural rigor while preventing subagent infinite loops and token bloat.

- **Primary Driver vs. Specialists**: The Primary Agent (Antigravity/User) owns the repository context, standard plumbing, and the core SpecKit loops. Do not blindly delegate standard tasks. Only invoke specialized subagents (e.g., `agency-ai-engineer`, `agency-privacy-engineer`) for high-risk or highly domain-specific tasks.
- **Mixture of Experts (MoE) in Specify & Plan Phases**:
  - During `/speckit-specify` and `/speckit-plan`, the Primary Agent MUST proactively evaluate the feature's domain.
  - Before finalizing the `spec.md` or `plan.md`, the Primary Agent must spawn 1-3 highly relevant Subject Matter Experts (e.g., `agency-database-architect`, `agency-ux-researcher`, `agency-security-auditor`) in parallel.
  - Pass the draft document to these experts and ask them to aggressively critique the design from their specific domain's perspective to uncover hidden assumptions or edge cases.
  - _Model Alignment_: Ensure the invoked expert uses a model aligned with the LLM Model Selection Rubric (e.g., `Claude Opus` for architectural reviewers, `Claude Sonnet` for adversarial security reviewers).
- **Bounded QA Division (Implement Phase)**:
  - Before finalizing any major feature implementation, the Primary Agent MUST manually deploy a parallel "QA Test Division".
  - **Strict Execution Constraints**: Subagents must NEVER be allowed to communicate with each other during QA or Planning. They must be given hyper-specific, bounded constraints to force termination (e.g., _"Return a maximum of 3 prioritized bullet points. Stop immediately after."_, or _"Provide a final 'CERTIFIED' or 'REJECTED' verdict"_).
  - **Synthesis**: The Primary Agent waits for the parallel subagents to report back, synthesizes their findings into a markdown table, and iterates on the code/plan before asking the user for final approval.

### 14. Project Scale & Architectural Pragmatism

**Context**: This repository (`AG-beta`) is a personal project and tool, primarily executed locally on `localhost` by a single user.

**Rule**: Make engineering and architectural decisions that optimize for developer velocity, simplicity, and ease of local execution.

- **Do not** over-engineer for enterprise compliance, massive concurrency, multi-tenancy, or extreme scalability unless explicitly requested.
- **Acceptable Trade-offs**: Using managed cloud services for speed (e.g., Mem0 SaaS), skipping complex local infrastructure (like bare-metal vector DBs) in favor of managed or embedded solutions, and prioritizing straightforward implementations over complex micro-optimizations.

<!-- /PROTECTED -->

<!--

## Workflow & Communication - reserved for AI Studio use only

### 1. Planning Mode (`/plan`)
- When a request begins with `/plan`, enter **Planning Mode**.
- In this mode, default to asking clarifying questions until you are 100% sure you understand the user's request.
- Do NOT implement code changes while in Planning Mode; focus entirely on fleshing out the architecture, behavior, and design through discussion. -->

<!-- PROTECTED -->

## Self-Maintenance Protocol

This file is modified by automated scripts during any `/speckit-*` command.
After any automated write, the agent MUST:

### On Every Write Pass

1. **Preserve section structure** — never delete or reorder existing `##` or `###` headers
2. **Deduplicate** — if a principle, model entry, or rule already exists, update in-place rather than appending a second copy
3. **Enforce fence boundaries** — all speckit-generated content MUST live between its designated markers (e.g., `<!-- SPECKIT START` / `SPECKIT END -->`); never write outside them
4. **Remove stale entries** — if a phase completes and its scaffolding is no longer needed (e.g., a temporary task hint), delete it on the next write
5. **Validate schema** — after writing, re-read the file and confirm no section header is duplicated, no marker is unclosed, and no commented-out block was accidentally uncommented
6. **Merge conflict guard** — if any `<<<<<<<`, `=======`, or `>>>>>>>` markers are detected anywhere in the file after writing, halt immediately and surface the conflict to the human engineer before proceeding.

### Guarded Regions

Sections marked with the `PROTECTED` HTML comment must NEVER be modified by automated scripts.
Only the human engineer (Nicholas / Antigravity) may edit protected sections.

### Lint Rule

Before closing any `/speckit-*` phase, execute:
`grep -c "^## " AGENTS.md`
Assert the count matches the baseline recorded in `<!-- SECTION_COUNT: N -->` at the top of this file. If mismatched, halt and report.
Check that the count of the opening `PROTECTED` tag exactly matches the closing `/PROTECTED` tag.
Assert the `SPECKIT` block is properly closed.
If any check fails, halt and fix the file before reporting.
<!-- /PROTECTED -->

<!-- SPECKIT START -->

For additional context about technologies to be used, project structure,
shell commands, and other important information, read the current plan
at specs/AGY-113-agent-registry-router/plan.md
<!-- SPECKIT END -->
