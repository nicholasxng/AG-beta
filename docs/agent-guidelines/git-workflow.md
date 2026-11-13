# Git Workflow & Phase Documentation

## Feature Branching

- Features MUST be broken out surgically into dedicated branches.
- Branches MUST be checked in multiple times a day — never let a feature branch drift more than a day from `main`.
- **Atlas branch naming**: SpecKit feature branches use `NNN-AGY-slug` and should have a matching `specs/<prefix>-*` directory (e.g., `012-AGY-184-job-discovery-profile-fixes`). Pass `GIT_BRANCH_NAME` to `/speckit-git-feature` to preserve the `AGY` key; otherwise SpecKit's validator (`speckit-git-validate`) requires the numeric prefix (`^[0-9]{3,}-`) or timestamp pattern and matching `specs/<prefix>-*` directory. Routine maintenance branches use `<type>/<slug>` (`fix/`, `chore/`, `refactor/`, `docs/`, `coverage/`) and are not subject to that validator.

## Phase Retrospective

At the end of every phase, the engineer MUST:

1. Write a `### Phase N Retrospective` section at the end of the phase block in the feature's `tasks.md`.
2. Capture: mistakes made, root cause, fix applied, and process improvement.
3. *(Optional)* Push these notes as comments to any linked JIRA tickets via the Atlassian MCP integration.

Writing the `tasks.md` retrospective is mandatory; it is the primary mechanism for improving AGENTS.md over time.

## ASCII Dependency Charts

When tracking remaining work across phases, output a `dependency_chart.md` artifact using this format:

```text
[ Phase X: Name ] (Status)
   AGY-XX: Task Description
      │
      └─► AGY-YY: Dependent Task
             │
             ├─► AGY-ZZ: Parallel Dependent Task
             └─► AGY-AA: Parallel Dependent Task
```

Use `[x]` to mark completed tasks and `[ ]` for pending tasks.
