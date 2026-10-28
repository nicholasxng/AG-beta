# Atlas — Agent Guidelines



Atlas is a full-stack web application that automates the job application process using a Human-in-the-Loop AI workflow.

## Stack

| Layer | Technology |
|---|---|
| Frontend | React 19, Vite 6, Tailwind CSS v4, Framer Motion, Lucide icons |
| Backend | Express (`server.ts`), Google GenAI SDK, LangChain |
| Orchestration | LangGraph — `StateGraph` + `FirestoreSaver` — HITL via `interruptBefore` |
| Memory | Firestore (thread/short-term state) + Mem0 SaaS (long-term semantic memory) |
| User Data | Firestore (user profiles & search briefs), Firebase Storage (resume PDFs) |
| QA | Vitest (unit/integration) + Playwright (E2E) + Promptfoo (LLM prompt evals) |

## LLM Runtime Models & Prohibited Identifiers

Atlas uses **OpenCode Go as its sole completion runtime**:
- **Completion**: every conversational, structured-extraction, scoring, tailoring, simulator, and market-synthesis request runs on OpenCode Go (primary → fallback → surfaced error). Model identifiers resolve purely from `OPENCODE_PRIMARY_MODEL` / `OPENCODE_FALLBACK_MODEL` — never hardcoded in business logic.
- **Retained Google Gemini usage**: Google Search Grounding only, as the funded fallback behind Exa, using `GEMINI_GROUNDING_API_KEY` / `GEMINI_GROUNDING_MODEL`. `LLM_PROVIDER=gemini` is a test-harness/legacy mode only and logs a production deprecation warning.
- **Scanned PDFs**: extracted locally only; unreadable or below-threshold documents resolve to `PENDING` manual entry. There is no OCR fallback.
- **STRICT PROHIBITION**: NEVER cite, reference, propose, or write `gemini-2.5`, `Gemini 2.5`, or `2.5-flash`. This identifier does not exist and is a persistent hallucination. Any mention of `2.5` in code, specs, plans, or chat is an automatic rule violation.

> **Architecture Reference:** For full topology diagrams and the ecosystem mapping, see the [System Architecture](./docs/designs/system-architecture.md) design doc.

## Commands

| Task | Command |
|---|---|
| Dev server | `npm run dev` |
| Unit & integration tests | `npm test` |
| Type check (lint) | `npm run lint` |
| E2E tests | `npm run test:e2e` |
| Coverage report | `npm run test:coverage` |
| Prompt evaluation suite | `npm run eval:prompts` |
| Candidate benchmark eval | `npm run eval:candidate` |
| Prompt evaluation dashboard | `npm run eval:view` |

## Design System

All UI components MUST follow the **Azure Minimalist** system defined in [DESIGN.md](./DESIGN.md).
Epilogue font, high-contrast white surfaces, `#2563eb` primary, Framer Motion for all transitions.

## Skill Activation Map

Activate the relevant skill **before starting each phase**. This replaces the need to ask which skill applies.

> **Note:** The `agency-*` and `*-driven-development` skills live in **two places**:
> 1. **Antigravity**: deployed from `~/.gemini/config/skills` and `~/.gemini/config/plugins/agent-skills/skills` — available only to Gemini CLI / Antigravity.
> 2. **OpenCode (this repo)**: installed project-scoped in [`.opencode/agents/`](./.opencode/agents/) via `agency-agents/scripts/install.sh --tool opencode` (see [agency-agents opencode integration](https://github.com/msitarzewski/agency-agents/tree/main/integrations/opencode)) — invoke on-demand as subagents with `@agent-name` (e.g., `@backend-architect`, `@reality-checker`).
>
> Keep both installs in sync when upstream regenerates.
> **Fallback:** When a required skill is unavailable to your environment, do not treat the requirement as waived. Read the corresponding guide under [Required Guide Loading](#required-guide-loading) and execute the equivalent procedure manually.

| Phase / Activity | Activate Skill(s) |
|---|---|
| Starting any new feature | `/speckit-specify` → `/speckit-plan` → `/speckit-tasks` → `/speckit-implement` |
| Architectural critique during plan | `agency-software-architect` + `agency-multi-agent-systems-architect` |
| AI/orchestration workflow design | `agency-ai-engineer` + `agency-prompt-engineer` |
| Prompt tuning & regression evaluation | `agency-prompt-engineer` + Promptfoo (`npm run eval:prompts`) |
| Realtime/SSE streaming implementation | `agency-realtime-collaboration-engineer` |
| Frontend layout & component work | `agency-frontend-developer` |
| Backend API & service layer | `agency-backend-architect` |
| Implementing any new logic, node, or route | `test-driven-development` |
| High-stakes routing, state design, or irreversible decisions | `doubt-driven-development` |
| Writing adversarial or E2E tests | `agency-test-automation-engineer` |
| Scoped bug fix (minimal diff required) | `agency-minimal-change-engineer` |
| Bug triage & resolution pipeline | `/speckit-bug-assess` → `/speckit-bug-fix` → `/speckit-bug-test` |
| Pre-PR QA gate (mandatory) | `agency-reality-checker` + `agency-evidence-collector` |
| Security review | `agency-privacy-engineer` |
| UX critique during plan phase | `agency-ux-researcher` |
| Post-phase code review | `agency-code-reviewer` |
| Convergence check against spec | `/speckit-converge` |
| Committing after a SpecKit phase | `/speckit-git-commit` |

> **Pre-PR QA Gate Rule:** Any feature touching UI views, navigation, or server routes MUST run `npm run test:e2e` in addition to `npm test` before declaring a phase complete or opening a PR. Any feature modifying prompts (`src/server/agents/prompts.ts`) or foundational LLM model selection config MUST run `npm run eval:prompts` locally with 100% passing assertions before opening a PR. (When external provider rate limits / daily quotas block live evaluation runs or changes touch domain-specific prompts like `src/server/agents/job-finder/prompts.ts`, document the gap and track execution under dedicated follow-up evals like FU-4/FU-5).

## Required Guide Loading

Before starting work, any agent MUST read the relevant guide(s):
- [Engineering Principles](./docs/agent-guidelines/engineering-principles.md) & [Testing Strategy](./docs/agent-guidelines/testing-strategy.md) — mandatory for writing or modifying any code. *(Jules Coverage agent: read `testing-strategy.md` before writing tests — you sweep unit/component tests only and must NOT mock core AI workflows).*
- [Multi-Agent Delegation Protocol](./docs/agent-guidelines/multi-agent-protocol.md) — mandatory before planning or delegating work.
- [Git Workflow & Phase Documentation](./docs/agent-guidelines/git-workflow.md) — mandatory before branching, committing, or opening a PR.
- [SpecKit Self-Maintenance](./docs/agent-guidelines/speckit-maintenance.md) — mandatory before any `/speckit-*` command.

## Releases & Changelog Invariant

- `CHANGELOG.md` at the project root is the **SOLE canonical location** for version releases, strictly following [Keep a Changelog](https://keepachangelog.com/) format (`Added`, `Changed`, `Deprecated`, `Removed`, `Fixed`, `Security`).
- **NEVER** create individual release files in `docs/releases/` or elsewhere.
- **Inspect Preceding Releases**: Before adding any release or changelog entry, agents MUST inspect the preceding 2 releases in `CHANGELOG.md` to match formatting, category headers, and tone.
- **No Ticket Noise**: Keep entries user- and developer-focused; do not pollute entries with internal JIRA keys (`AGY-*`) or task codes.

## Project Scale & Deployment Model

Personal tool for a single user, built and continuously deployed to GCP per commit to `main`.
**Optimize for developer velocity, cloud-native stability, and hosted application practices.**
- Build and maintain as a real cloud-hosted application on GCP (Cloud Run, Firestore, GCP infrastructure).
- Do not over-engineer for multi-tenancy or enterprise compliance, but ensure all logic, container entrypoints, and environment configs are cloud-ready and production-deployable.

<!-- PROTECTED -->
<!-- /PROTECTED -->

<!-- SPECKIT START -->
For additional context about technologies to be used, project structure,
shell commands, and other important information, read the current plan
at specs/AGY-342-remove-gemini-fallbacks/plan.md
<!-- SPECKIT END -->
