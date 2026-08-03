# Git Workflow & Phase Documentation

## Feature Branching

- Features MUST be broken out surgically into dedicated branches.
- Branches MUST be checked in multiple times a day — never let a feature branch drift more than a day from `main`.
- Branch naming follows the SpecKit convention: `NNN-AGY-XXX` (e.g., `004-agent-playground`).

## Phase Retrospective

At the end of every phase, the engineer MUST:

1. Write a `### Phase N Retrospective` section at the end of the phase block in the feature's `tasks.md`.
2. Capture: mistakes made, root cause, fix applied, and process improvement.
3. Push these notes as comments to the relevant JIRA tickets via the Atlassian MCP integration.

This is not optional. Retrospectives are the primary mechanism for improving AGENTS.md over time.

## ASCII Dependency Charts

When tracking remaining work across phases, output a `dependency_chart.md` artifact using this format:

```text
[ Phase X: Name ] (Status)
   AGY-XX: Task Description [Model]
      │
      └─► AGY-YY: Dependent Task [Model]
             │
             ├─► AGY-ZZ: Parallel Dependent Task
             └─► AGY-AA: Parallel Dependent Task
```

Use `[x]` to mark completed tasks and `[ ]` for pending tasks.
