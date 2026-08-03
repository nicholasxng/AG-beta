# AI AGY — Agent Guidelines



AI-AG is a full-stack web application that automates the job application process using a Human-in-the-Loop AI workflow.

## Stack

| Layer | Technology |
|---|---|
| Frontend | React 19, Vite 6, Tailwind CSS v4, Framer Motion, Lucide icons |
| Backend | Express (`server.ts`), Google GenAI SDK, LangChain |
| Orchestration | LangGraph — `StateGraph` + `FirestoreSaver` — HITL via `interruptBefore` |
| Memory | Firestore (thread/short-term state) + Mem0 SaaS (long-term semantic memory) |
| User Data | Firestore (user configs), Google Sheets (jobs), Google Docs (resumes) |
| QA | Vitest (unit/integration) + Playwright (E2E) |

## Commands

| Task | Command |
|---|---|
| Dev server | `npm run dev` |
| Unit & integration tests | `npm test` |
| Type check (lint) | `npm run lint` |
| E2E tests | `npm run test:e2e` |
| Coverage report | `npm run test:coverage` |

## Design System

All UI components MUST follow the **Azure Minimalist** system defined in [DESIGN.md](./DESIGN.md).
Epilogue font, high-contrast white surfaces, `#2563eb` primary, Framer Motion for all transitions.

## Skill Activation Map

Activate the relevant skill **before starting each phase**. This replaces the need to ask which skill applies.

> **Note:** All `agency-*` and `*-driven-development` skills are Antigravity-deployed from `~/.gemini/config/skills` and `~/.gemini/config/plugins/agent-skills/skills`. They are not available to other tools (e.g., opencode, Jules) — do not attempt to resolve them outside of Antigravity.

| Phase / Activity | Activate Skill(s) |
|---|---|
| Starting any new feature | `/speckit-specify` → `/speckit-plan` → `/speckit-tasks` → `/speckit-implement` |
| Architectural critique during plan | `agency-software-architect` + `agency-multi-agent-systems-architect` |
| AI/orchestration workflow design | `agency-ai-engineer` + `agency-prompt-engineer` |
| Realtime/SSE streaming implementation | `agency-realtime-collaboration-engineer` |
| Frontend layout & component work | `agency-frontend-developer` |
| Backend API & service layer | `agency-backend-architect` |
| Implementing any new logic, node, or route | `test-driven-development` |
| High-stakes routing, state design, or irreversible decisions | `doubt-driven-development` |
| Writing adversarial or E2E tests | `agency-test-automation-engineer` |
| Scoped bug fix (minimal diff required) | `agency-minimal-change-engineer` |
| Pre-PR QA gate (mandatory) | `agency-reality-checker` + `agency-evidence-collector` |
| Security review | `agency-privacy-engineer` |
| UX critique during plan phase | `agency-ux-researcher` |
| Post-phase code review | `agency-code-reviewer` |
| Convergence check against spec | `/speckit-converge` |
| Committing after a SpecKit phase | `/speckit-git-commit` |

## Engineering Guides

- [Engineering Principles](./docs/agent-guidelines/engineering-principles.md) — workflow purity, LLM data exchange, resilience, decomposition, state management, pragmatism
- [Testing Strategy](./docs/agent-guidelines/testing-strategy.md) — CI/CD quality gates, test ownership, QA Division brief design
- [Model Selection Rubric](./docs/agent-guidelines/model-selection.md) — model profiles, decision flowchart, escalation rules
- [Multi-Agent Delegation Protocol](./docs/agent-guidelines/multi-agent-protocol.md) — MoE in plan phases, bounded QA Division, subagent guardrails
- [Git Workflow & Phase Documentation](./docs/agent-guidelines/git-workflow.md) — branching, retrospectives, JIRA sync, ASCII charts
- [SpecKit Self-Maintenance](./docs/agent-guidelines/speckit-maintenance.md) — automated write rules, guarded regions, SPECKIT block management

## Project Scale

Personal tool. Single user. Localhost-first. **Optimize for developer velocity and simplicity.**
Do not over-engineer for enterprise compliance, multi-tenancy, or horizontal scalability.

<!-- PROTECTED: human-edits-only zone. No rules currently live here; reserve for future constitution-level constraints. -->

<!-- SPECKIT START -->
<!-- SPECKIT END -->
