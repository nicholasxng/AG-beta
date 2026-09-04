# Implementation Plan: Pheme — Autonomous Market Intelligence & Research Analyst Agent

**Branch**: `010-pheme-market-intel` | **Date**: 2026-09-03 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `specs/010-pheme-market-intel/spec.md`

---

## Summary

Implement **Pheme**, an autonomous market intelligence and research analyst specialist agent for AI-AG. Pheme monitors macro hiring momentum, company reorganizations, and verified employer developments for the candidate's target companies (weekly) and curated topics (monthly), while executing on-demand deep-dive research missions and distilling user-submitted article URLs and text snippets in chat.

Architecture Highlights:
1. **Agent-as-Tool Integration**: Pheme operates as a back-office specialist. Atlas consumes Pheme lazily via state annotations (`market_context`) and pre-turn briefing blocks (`<ACTIVE_MARKET_PULSE>`), completely insulating conversational latency and context budgets from web search queries (ADR-01).
2. **Search Infrastructure Reuse**: Consumes the decoupled `src/server/lib/search/` infrastructure (`exaClient.ts`, `googleSearchClient.ts`, `circuitBreaker.ts`, `piiGuard.ts`) without building duplicate search logic (ADR-04).
3. **Full-Doc Ingest-Time Distillation**: Bypasses heavy vector database chunking RAG in favor of Gemini 1M+ full-document distillation into 2–5 structured takeaways, saving <1KB JSON to Firestore (ADR-02).
4. **Asynchronous Research Missions**: Background 4-state machine (`queued` → `in_progress` → `completed` | `failed`) allowing multi-query investigations without blocking chat turns (ADR-03).
5. **Curation Lifecycle & Gate Precision**: Full dismiss/mute (with telemetry), save-to-prep, cross-sweep deduplication, and sweep provenance display (`SC-007` precision gate).

---

## Technical Context

**Language/Version**: TypeScript 5.x, Node.js 20+  
**Primary Dependencies**: React 19, Vite 6, Tailwind CSS v4, Express 4, LangGraph, Firebase Admin SDK, Google GenAI SDK (`@google/genai`, `@langchain/google-genai`), Zod, Framer Motion (Motion 12), Lucide React  
**Storage**: Cloud Firestore (`user_profiles/{uid}/` subcollections for `market_signals`, `research_missions`, `intelligence_dossiers`, `custom_insights`, `market_telemetry`)  
**Testing**: Vitest (`npx vitest run src/server/agents/market-pulse`)  
**Target Platform**: Node.js 20+ localhost Express server + Modern Web Browser  
**Project Type**: Full-stack web application (Express backend + React SPA frontend)  
**Performance Goals**:
- Conversational chat acknowledgement: < 2 seconds (SC-003)
- Asynchronous research dossier compilation: p90 < 60 seconds with visible progress state (SC-003)
- In-chat URL/text snippet distillation: < 15 seconds (SC-004)
- Dashboard briefing card cognitive scan: ≤5 items readable in < 60 seconds (SC-001)
**Constraints**:
- Single-user localhost-first architecture (no enterprise multi-tenant or heavy microservice bloat)
- Zero candidate PII transmitted in outbound search queries (SC-005)
- No vector database or chunked RAG pipeline (ADR-02)
- No push notifications or email alerts (passive in-app delivery only)
- No binary PDF file upload widget in v1 (URLs and plaintext in chat only)
**Scale/Scope**: Single candidate search workflow; 1-5 articles/week, 1 weekly company sweep, 1 monthly topic sweep, 3-5 on-demand dossiers/month.

---

## Constitution Check

_GATE: Evaluated against AG-beta Constitution (v1.4.0). All gates passed._

1. **Principle I: LangGraph Workflow Purity**  
   *Status*: **PASS**. Pheme integrates into Atlas's existing `StateGraph` via clean state annotation (`market_context`) and pre-turn prompt injection. No ad-hoc string parsing or out-of-band routing hacks.
2. **Principle II: LLM Engineering Rigor**  
   *Status*: **PASS**. Strict Zod schemas for `MarketSignal`, `ResearchMission`, `IntelligenceDossier`, and `CustomArticleInsight`. All LLM generations enforce typed structured schemas.
3. **Principle III: Graceful Degradation & Resilience**  
   *Status*: **PASS**. Uses `CircuitBreaker` across Exa and Gemini Grounding. Inaccessible/paywalled URLs trigger graceful text-paste fallbacks. Sparse candidate profiles cleanly halt ambient sweeps without errors.
4. **Principle IV: Continuous Refactoring & Decomposition**  
   *Status*: **PASS**. All logic is modularized into discrete services (`PhemeService`, `PhemeDistillationService`, `PhemeMissionWorker`, `MarketPulseRunner`) adhering to single responsibility principles.
5. **Principle V: Continuous Validation (Test-Driven Discipline)**  
   *Status*: **PASS**. Every component backed by Vitest unit and integration suites. `piiGuard.ts` pre-flight tests ensure zero candidate PII leaks.
6. **Principle VI: State Management & Render Optimization**  
   *Status*: **PASS**. Ephemeral mission status and briefing card state isolated into focused custom hooks; zero global context churn.
7. **Principle VII: Surgical Feature Branching & Frequent Check-ins**  
   *Status*: **PASS**. Feature isolated on `010-pheme-market-intel`.
8. **Principle VIII: Design System Adherence**  
   *Status*: **PASS**. Briefing card and dossier drawer adhere strictly to Azure Minimalist design tokens (Epilogue typography, high-contrast white surfaces, `#2563eb` primary, Framer Motion).
9. **Principle IX: Phase Retrospective & Ticket Synchronization**  
   *Status*: **PASS**. Tasks include retrospective documentation and Jira ticket syncing.

---

## Project Structure

### Documentation (this feature)

```text
specs/010-pheme-market-intel/
├── plan.md              # This file
├── research.md          # Phase 0 ADRs (ADR-01 through ADR-05)
├── data-model.md        # Phase 1 Entities, Zod Schemas, and Firestore layout
├── quickstart.md        # Phase 1 Quickstart & Developer verification guide
├── contracts/           # Phase 1 Interface contracts
│   ├── atlas-handoff.ts # Atlas state annotation, intent detection & prompt formatting
│   └── api-routes.md    # REST API endpoints in routes.ts
└── checklists/
    └── requirements.md  # Validated specification quality checklist
```

### Source Code Architecture

```text
src/
├── client/
│   ├── components/
│   │   ├── market-intel/
│   │   │   ├── MarketBriefingCard.tsx   # Scannable ≤5 signal card mounted in JobsView.tsx (with sparse prompt state)
│   │   │   ├── DossierDrawer.tsx        # Collapsible 4-section playbook viewer with SC-006 rating footer
│   │   │   └── SignalCurationMenu.tsx   # Dismiss/mute and save-to-prep controls
│   │   └── views/
│   │       └── JobsView.tsx             # Mount point for MarketBriefingCard above Kanban board
│   └── hooks/
│       ├── useMarketBriefing.ts         # Hook for briefing card, curation & provenance data
│       └── useResearchMission.ts        # Hook for commissioning, polling & rating missions
└── server/
    ├── agents/
    │   ├── account-partner/
    │   │   └── AccountPartner.ts        # Extended with market_context state annotation & casualChatNode pulse block
    │   └── market-pulse/
    │       ├── types.ts                 # Domain interfaces and Zod schemas
    │       ├── phemeService.ts          # Central domain facade, intent detector & Atlas handoff helper
    │       ├── marketPulseRunner.ts     # Ambient sweep loop (_agent-kit runner)
    │       ├── missionWorker.ts         # Asynchronous research mission executor
    │       ├── distillationService.ts   # In-chat URL/text full-doc distillation
    │       ├── contextSource.ts         # Candidate target company/topic hydration & sparse check
    │       ├── prompts.ts               # "So What?" gate, dossier synthesis prompts
    │       ├── scheduler.ts             # In-process weekly/monthly interval chassis
    │       └── piiAssertion.ts          # Pre-flight search query PII assertor
    └── api/
        └── routes.ts                    # Appended /api/market-intel/* endpoints & chat intent pre-flight
```

---

## Implementation Phasing & Work Breakdown

### Phase 0: Research & Architecture Decisions (Completed)
- [x] Document ADR-01 (Atlas integration pattern, intent detection, and progressive disclosure)
- [x] Document ADR-02 (Full-doc distillation vs. Vector RAG)
- [x] Document ADR-03 (4-state asynchronous research mission state machine)
- [x] Document ADR-04 (Search provider routing: Exa vs. Google Grounding)
- [x] Document ADR-05 (Prompt injection defense & Zod output schemas)

### Phase 1: Data Models, Contracts, & Quickstart (Completed)
- [x] Define TypeScript interfaces and Zod schemas in `data-model.md`
- [x] Define Atlas handoff contract and intent detector in `contracts/atlas-handoff.ts`
- [x] Define REST API contracts in `contracts/api-routes.md`
- [x] Create developer verification guide in `quickstart.md`

### Phase 2: Domain Types, Security Rules, & PII Sanitization
- [ ] Implement `src/server/agents/market-pulse/types.ts` with Zod validation schemas.
- [ ] Update `firestore.rules` to allow owner read/write for the 5 new subcollections under `user_profiles/{userId}`: `market_signals`, `research_missions`, `intelligence_dossiers`, `custom_insights`, and `market_telemetry`.
- [ ] Add composite query indexes in `firestore.indexes.json` for active market signals and queued/in_progress research missions.
- [ ] Implement `src/server/agents/market-pulse/piiAssertion.ts` reusing `src/server/lib/search/piiGuard.ts`.
- [ ] Unit tests for schema validation and PII blocking (`piiAssertion.test.ts`).

### Phase 3: Ambient Intelligence Runner & "So What?" Gate
- [ ] Implement `contextSource.ts` hydrating candidate target companies & curated topics from `SearchBrief`.
- [ ] Implement sparse profile detection (FR-015: halting sweep + returning prompt if companies/topics unconfigured).
- [ ] Implement `prompts.ts` with source-quality hierarchy (primary > industry press > community) and "So What?" relevance gate.
- [ ] Implement `marketPulseRunner.ts` conforming to `_agent-kit/agentFactory.ts` with lease locking and `recordExecutionAttempt`.
- [ ] Implement contradictory-signal confidence capping (`medium`/`unverified`) and tension presentation.
- [ ] Implement deduplication against previously dismissed or saved signals.
- [ ] Extend in-process `scheduler.ts` with weekly (companies) and monthly (topics) interval triggers.

### Phase 4: In-Chat Link & Text Distillation Service
- [ ] Implement `distillationService.ts` using Gemini 1M+ context.
- [ ] Implement web extraction sanitization (stripping scripts/styles, delimiter tag isolation).
- [ ] Implement paywall/unreachable URL detection with text-paste fallback (FR-011).
- [ ] Unit tests for distillation with mock HTML fixtures.

### Phase 5: Asynchronous Research Mission Worker & Dossier Compiler
- [ ] Implement `missionWorker.ts` with 4-state transitions (`queued` → `in_progress` → `completed` | `failed`).
- [ ] Multi-angle query generator routing to Exa (`company`, `research paper`) and Google Search Grounding.
- [ ] 4-section structured playbook compiler (*Standard*, *Modern Edge*, *Traps*, *Positioning*).
- [ ] Expiration date calculator (30 days) and stale-flag logic (FR-013).

### Phase 6: Atlas AccountPartner Integration & Intent Detection
- [ ] Implement `detectChatIntelligenceIntent` in `phemeService.ts` to detect URL drops (US3) or research mission commissions (US2-A1) in incoming user turns.
- [ ] In `src/server/api/routes.ts` (`POST /api/chat`), dispatch detected intelligence intents before/alongside turn processing.
- [ ] Update `OnboardingStateAnnotation` in `AccountPartner.ts` with `market_context`.
- [ ] Inject `<ACTIVE_MARKET_PULSE>` instruction block in `casualChatNode`.
- [ ] Implement progressive disclosure (FR-012): lazy lookup via `PhemeService.getDossierForTopicOrEntity` when user asks follow-up questions on specific companies or topics.

### Phase 7: REST API Endpoints & Telemetry
- [ ] Add `/api/market-intel/*` endpoints to `src/server/api/routes.ts`.
- [ ] Implement signal dismissal and save-to-prep persistence (FR-005).
- [ ] Implement `CurationTelemetry` calculation for SC-007 gate precision (≥70% retained, <20% dismissed).
- [ ] Implement `POST /api/market-intel/missions/:missionId/feedback` to record SC-006 usefulness ratings (≥4/5) and downstream actions (resume edits, talking points).

### Phase 8: Client UI Briefing Card, Drawer, & Rating Surface
- [ ] Build `MarketBriefingCard.tsx` (Azure Minimalist style, ≤5 items, provenance counter).
- [ ] Mount `MarketBriefingCard` in `src/client/components/views/JobsView.tsx` (top section above Kanban board).
- [ ] Implement sparse profile state in `MarketBriefingCard`: display callout banner prompting candidate to define target companies when `isSparseProfile === true`.
- [ ] Build `SignalCurationMenu.tsx` for dismiss and save-to-prep actions.
- [ ] Build `DossierDrawer.tsx` displaying the 4-section playbook, citation links, and SC-006 rating footer (1–5 stars + action tags).
- [ ] Wire custom hooks (`useMarketBriefing`, `useResearchMission`) to backend endpoints.

### Phase 9: Verification & Quality Gate
- [ ] Execute Vitest test suite (`npx vitest run src/server/agents/market-pulse`).
- [ ] Verify 0 candidate PII in outbound queries (`piiAssertion.test.ts` / SC-005).
- [ ] Verify linting and compilation (`npm run lint`).
- [ ] Document Phase Retrospective in `tasks.md`.

---

## Complexity Tracking

_No Constitution violations detected. Architecture strictly adheres to single-user local Express/Firestore patterns, leverages existing shared search infrastructure, and preserves LangGraph purity without introducing unnecessary microservices or vector databases._
