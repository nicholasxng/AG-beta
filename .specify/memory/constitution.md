<!--
Sync Impact Report:
- Version change: 1.2.0 -> 1.3.0
- Modified principles:
  - Added: Phase Retrospective & Ticket Synchronization
- Added sections: N/A
- Removed sections: N/A
- Templates requiring updates:
  - ✅ .specify/templates/plan-template.md
  - ✅ AGENTS.md
-->

# AG-beta Constitution

<!-- Project Governance and Core Engineering Principles -->

## Core Principles

### I. LangGraph Workflow Purity

All orchestration MUST rely on LangGraph's native state schema and conditional edges. Ad-hoc routing hacks (like parsing log strings) are strictly prohibited. The Human-in-the-Loop paradigm MUST be enforced using checkpointers (`MemorySaver`) to pause/resume execution safely.

### II. LLM Engineering Rigor

Maintain structured JSON schemas for data exchange between agents. Upstream context MUST be explicitly passed downstream via targeted prompts to avoid AI confabulation or guessing from raw text blobs.

### III. Graceful Degradation & Resilience

External dependencies (such as Job URLs) MUST be pre-validated using active status checking (e.g., HTTP HEAD) before invoking LLM workflows. Failovers MUST be explicitly surfaced to the user.

### IV. Continuous Refactoring & Decomposition

Prevent Monoliths by actively identifying and decomposing excessively large components (like a 1000+ line `App.tsx`) into smaller, focused functional components and custom hooks. Formalize Services & APIs by extracting raw `fetch` calls, Firebase logic, and side-effects out of components. Normalize State to minimize duplicated logic and prop-drilling.

### V. Continuous Validation (Test-Driven Discipline)

Vitest is the mandatory standard test framework. Tests MUST be written and run for EVERY new feature and change. Treat tool executions like a CI pipeline: verify behavior locally (`npx vitest run ...`) immediately after modifying logic. Pre-Completion Linting & Type Checking (`lint_applet`, `npx tsc --noEmit`) MUST pass before a feature is considered complete. Full-Stack Execution (`npm run dev`) must be respected.

### VI. State Management & Render Optimization

Prevent Context Bottlenecks by avoiding injecting high-frequency changing state (progress ticks, streaming logs) into global React Contexts. Isolate Ephemeral State into isolated vanilla stores (e.g. `ProgressStore`) and consume strictly via focused hooks (`useProgressStore`) in relevant components.

### VII. Surgical Feature Branching & Frequent Check-ins

Features MUST be broken out surgically and branches checked in multiple times a day. Development MUST NOT stray too far from the `main` branch to ensure continuous integration and minimize merge conflicts.

### VIII. Design System Adherence

All UI components MUST adhere strictly to the visual principles, component patterns, and typography defined in the project's `DESIGN.md` (Azure Minimalist). Minimalist high-contrast aesthetics, Epilogue font, and specified color palettes MUST be used consistently.

### IX. Phase Retrospective & Ticket Synchronization

As the engineer of a phase, you MUST capture mistakes, gaps, and fixes in a "Phase Retrospective" section at the end of the corresponding phase block in `tasks.md` upon completion. Furthermore, you MUST proactively push these retrospective notes as comments to the relevant JIRA tickets via the Atlassian integration to maintain an accurate audit trail of execution.

## Constraints & Technology

The current technology stack serves as the foundational constraint, though it is subject to periodic human architecture review:

- React (Vite) frontend with Tailwind CSS
- Express backend for LangGraph orchestration
- Firebase Firestore & Storage for data persistence (user profiles, search briefs, resume PDFs)
- Automated SearchBrief & search aggregators for candidate profiling and job sourcing

## Governance

- **Human Commits**: All Git commits are managed exclusively by the human user. Agents MUST NOT autonomously merge or commit code.
- **Test Reports**: AI agents MUST present a clear test report to the user after each change, before prompting the user to commit.
- **Architecture Reviews**: Stack enforcement is not infinitely rigid; the architecture will be reviewed periodically by the human user and this constitution updated as necessary.

**Version**: 1.4.0 | **Ratified**: 2026-06-10 | **Last Amended**: 2026-08-17
