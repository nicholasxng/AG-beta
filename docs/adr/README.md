# Architecture Decision Records (ADRs)

> Immutable logs of significant architectural and technical decisions made in this repository.

## Why This Exists

In an AI-assisted and multi-agent development environment, code moves fast. ADRs prevent us (and future autonomous coding agents) from re-litigating old decisions, reverting intentional constraints, or losing the context of *why* something was built a certain way.

## How to Write an ADR

When making a significant change to infrastructure, tech stack, or system boundaries, write an ADR **before** or **alongside** the pull request.

1. Create a new markdown file in this directory.
2. Follow the naming convention: `NNN-short-kebab-case-title.md` (e.g., `005-migrate-to-postgres.md`).
3. Use the template below.

### ADR Template

```markdown
# ADR NNN: [Title]

**Status:** [Proposed | Accepted | Deprecated | Superseded]  
**Date:** YYYY-MM-DD  

## Context and Problem Statement
What is the specific issue we are solving? Why is it a problem now?

## Decision Drivers
- Factor 1
- Factor 2

## Decision Outcome
What did we decide to do? 

## Consequences
### Positive
- Benefit 1
### Negative / Trade-offs
- Downside 1
```

## ADR Index

| ADR | Title | Status | Date |
| :--- | :--- | :--- | :--- |
| [001](./001-search-brief-extraction.md) | Search Brief Extraction Schema & Storage | Accepted | 2026-08-16 |
| [002](./002-deprecate-google-sheets-and-docs.md) | Deprecate Google Sheets and Docs | Accepted | 2026-08-18 |
| [003](./003-chat-route-dichotomy-and-headless-multiagent-boundary.md) | Chat Route Dichotomy & Headless Multiagent Boundary | Accepted | 2026-08-20 |
| [004](./004-standardize-extensionless-imports-and-agent-kit-boundaries.md) | Standardize Extensionless Imports & Agent Kit Boundaries | Accepted | 2026-08-22 |
| [005](./005-reactive-profile-state-and-scoring.md) | Reactive Profile State and Scoring | Accepted | 2026-08-24 |
| [006](./006-exa-neural-search-and-cost-governed-discovery.md) | Exa Neural ATS Search, Market Intelligence & Financial Guardrails | Accepted | 2026-09-02 |
| [007](./007-decouple-shared-search-pipeline.md) | Decouple Shared Search Pipeline into Agent-Agnostic Infrastructure | Accepted | 2026-09-03 |
| [008](./008-relocate-market-intel-to-dedicated-view.md) | Relocate Market Intelligence to Dedicated Navigation View & Decouple from Job Pipeline | Superseded by [009](./009-restore-account-manager-model.md) | 2026-09-05 |
| [009](./009-restore-account-manager-model.md) | Restore the Account-Manager Model & Make the Market Feed a Back-Office Output | Accepted | 2026-10-30 |
