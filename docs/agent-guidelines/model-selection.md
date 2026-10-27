# Model Selection Rubric

**Purpose**: Guide task-to-model assignment during `/speckit-plan` and `/speckit-tasks` phases.

**Available Models**: Gemini 3.8 Flash (Primary), Gemini 3.7 Flash (Fallback), Gemini 3.6 Flash, Gemini 3.1 Pro, Claude Sonnet 4.6 (Thinking), Claude Opus 4.6 (Thinking), GPT-OSS 120B (Medium)

> [!CAUTION]
> **PROHIBITED MODEL IDENTIFIERS**: NEVER cite, reference, or use `gemini-2.5`, `Gemini 2.5`, or `2.5-flash`. It is a non-existent hallucinated identifier. Atlas uses a **hybrid provider architecture**: OpenCode Go is the primary provider (model IDs resolved from `OPENCODE_PRIMARY_MODEL` / `OPENCODE_FALLBACK_MODEL` environment variables), while Gemini remains for Google Search Grounding, scanned-PDF OCR fallback, and backup failover (`gemini-3.8-flash` primary / `gemini-3.7-flash` fallback defaults).

## Model Profiles

### Gemini 3.6 Flash & 3.5 Flash (Low / Medium / High)

- **Strengths**: Speed, cost efficiency, standard UI/frontend work, CSS/Tailwind sweeps, simple SDK wiring, rename/copy/refactor tasks with clear specs.
- **Context window**: 1M tokens — use High when full-repo context is needed.
- **Use for**: Pure frontend layout and component scaffolding, CSS/Tailwind sweeps, simple boolean state/flag management, Firebase/Google SDK wiring, rename/copy/restyle tasks with explicit acceptance criteria, mock data cleanup, and `LoadingAnimation` wiring across async states.
- **Avoid for**: AI orchestration internals, adversarial test writing, architectural decisions, complex state reasoning.

### Gemini 3.1 Pro (Low / High)

- **Strengths**: Deep reasoning, full-repo cross-file context (1M window), Google stack expertise, prompt engineering, state synthesis.
- **Context window**: 1M tokens — use High when task requires reasoning across multiple files simultaneously.
- **Use for**: Orchestration workflow design, state schema definition, cross-file ideation/planning, `prompts.ts` iteration, state synthesis, context injector logic, Profile Editor save logic, fallback/retry logic design, structured logging, and ephemeral state architecture.
- **Avoid for**: Interrupt/resume API shapes (hallucination risk on LangGraph specifics), adversarial testing, monolith refactoring abstractions.

### Claude Sonnet 4.6 (Thinking)

- **Strengths**: LangGraph/LangChain library accuracy, adversarial red-teaming, robust TypeScript, test writing, bounded implementation tasks, SSE wiring, interrupt/resume patterns.
- **Context window**: 250k tokens — sufficient for any single-feature surface area.
- **Use for**: Orchestration node implementation (interrupts, state injection), SSE stream wiring, JSON parsing hardening, adversarial/edge-case unit tests (Vitest), Playwright E2E test writing, LLM model fallback routing, loop detection logic, ephemeral state isolation, API contract boundary hardening, and bounded single-file refactors.
- **Avoid for**: Tasks requiring full-repo cross-file context simultaneously, CSS/design sweeps, pure Firebase SDK wiring.

### Claude Opus 4.6 (Thinking)

- **Strengths**: Big-picture architectural reasoning, identifying clean abstractions across large/messy codebases, irreversible structural decisions.
- **Context window**: 250k tokens.
- **Use for**: Monolith decomposition, architectural review passes, cases where Sonnet has failed or produced mediocre output, and decisions that are expensive or disruptive to redo.
- **Avoid for**: Routine implementation, test writing, CSS work, anything Sonnet can handle. Reserve Opus for tasks where judgment about _what to build_ is the hard part.

### GPT-OSS 120B (Medium)

- **Strengths**: Open-source, general-purpose, no API cost against commercial quotas.
- **Use for**: Utility functions with no orchestration or Google stack dependencies, standalone TypeScript helpers, formatters, validators, tasks where output will be heavily reviewed, and experimentation/spike work.
- **Avoid for**: Production orchestration logic, adversarial testing, architectural decisions, deep library-specific accuracy.

## Decision Flowchart

- **Orchestration interrupt/resume, SSE wiring, or adversarial testing?** → Claude Sonnet 4.6 (Thinking)
- **Monolith refactor or irreversible architectural abstraction?** → Claude Opus 4.6 (Thinking)
- **Cross-file reasoning, prompt engineering, or Google/Firebase stack?** → Gemini 3.1 Pro (High)
- **Frontend layout, CSS/Tailwind, simple SDK wiring, or rename/copy?** → Gemini 3.6 Flash or 3.5 Flash (High for context, Medium/Low for isolated files)
- **Standalone utility or spike with no production dependencies?** → GPT-OSS 120B (Medium)

## Escalation Rule

Start with the recommended model. If output quality is poor after one attempt, escalate one tier:

- Flash → Pro (High)
- Pro → Sonnet Thinking
- Sonnet Thinking → Opus Thinking

Do not start at Opus for tasks Sonnet can handle — reserve it for architectural judgment calls.
