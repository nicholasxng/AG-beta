# Implementation Plan: Auto Applier End-to-End Workflow

**Branch**: `001-auto-applier-workflow` | **Date**: 2026-06-16 | **Spec**: [spec.md](file:///d:/Oahu/AG-beta/specs/001-auto-applier-workflow/spec.md)

## Summary

This feature establishes the end-to-end user workflow: parsing an uploaded resume, orchestrating an AI account manager interview via LangGraph, generating a unified Profile Canvas, and utilizing that profile for periodic interval job matching and follow-ups.

## Technical Context

**Language/Version**: TypeScript, Node.js, React 18

**Primary Dependencies**: @langchain/langgraph, @langchain/google-genai, Vite, Express, Tailwind CSS

**Storage**: MemorySaver (LangGraph Checkpoints), Firebase Firestore (long-term data)

**Testing**: Vitest, React Testing Library, Supertest

**Target Platform**: Web application (Desktop primary)

**Project Type**: Full-stack web application with Orchestrated AI Agents

**Performance Goals**: <5s LLM generation time per job match evaluation

**Constraints**: Strict adherence to LangGraph purity, external URL pre-validation, no ad-hoc routing, isolated ephemeral state (ProgressStore).

**Scale/Scope**: Initial human-in-the-loop MVP supporting single-session job search processing.

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

- [x] Does this rely on native LangGraph schemas (No ad-hoc routing hacks)?
- [x] Are JSON schemas used for agent data exchange?
- [x] Are external dependencies pre-validated (Graceful degradation)?
- [x] Does this decompose large components and normalize state?
- [x] Are Vitest tests planned for all new features?
- [x] Are ephemeral states isolated outside of global React context?

## Project Structure

### Documentation (this feature)

```text
specs/001-auto-applier-workflow/
├── plan.md              # This file (/speckit-plan command output)
├── research.md          # Phase 0 output (/speckit-plan command)
├── data-model.md        # Phase 1 output (/speckit-plan command)
├── quickstart.md        # Phase 1 output (/speckit-plan command)
├── contracts/           # Phase 1 output (/speckit-plan command)
└── tasks.md             # Phase 2 output (/speckit-tasks command - NOT created by /speckit-plan)
```

### Source Code (repository root)

```text
backend/
├── src/
│   ├── api/
│   │   ├── upload_routes.ts
│   │   ├── jobs_routes.ts
│   │   └── graph/
│   │       ├── state.ts
│   │       ├── account_manager.ts
│   │       └── job_matcher.ts
└── server.ts

frontend/
├── src/
│   ├── components/
│   │   ├── SetupScreen.tsx
│   │   ├── Coach.tsx
│   │   └── JobDashboard.tsx
│   └── lib/
│       └── ProgressStore.ts
```

**Structure Decision**: A monolithic full-stack repository (Vite/React frontend, Express backend) to keep LangGraph orchestrations tightly coupled with the API endpoints that serve the frontend.
