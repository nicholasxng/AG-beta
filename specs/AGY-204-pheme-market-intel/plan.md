# Implementation Plan - AGY-204: Pheme Autonomous Market Intelligence & Research Analyst Agent

**Branch**: `010-pheme-market-intel` | **Date**: 2026-09-03 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `specs/AGY-204-pheme-market-intel/spec.md`

---

## Summary

Implement **Pheme**, an autonomous market intelligence and research analyst specialist agent for AI-AG. Pheme monitors macro hiring momentum, company reorganizations, and verified employer developments for the candidate's target companies (weekly) and curated topics (monthly), while executing on-demand deep-dive research missions and distilling user-submitted article URLs and text snippets in chat.

Architecture Highlights:
1. **Agent-as-Tool Integration**: Pheme operates as a back-office specialist. Atlas consumes Pheme lazily via state annotations (`market_context`) and pre-turn briefing blocks (`<ACTIVE_MARKET_PULSE>`), completely insulating conversational latency and context budgets from web search queries (ADR-01).
2. **Search Infrastructure Reuse**: Consumes the decoupled `src/server/lib/search/` infrastructure (`exaClient.ts`, `googleSearchClient.ts`, `circuitBreaker.ts`, `piiGuard.ts`) without building duplicate search logic (ADR-04).
3. **Full-Doc Ingest-Time Distillation**: Bypasses heavy vector database chunking RAG in favor of Gemini 1M+ full-document distillation into 2–5 structured takeaways, saving <1KB JSON to Firestore (ADR-02).
4. **Asynchronous Research Missions**: Background 4-state machine (`queued` → `in_progress` → `completed` | `failed`) allowing multi-query investigations without blocking chat turns (ADR-03).
5. **Curation Lifecycle & Gate Precision**: Full dismiss/mute (with telemetry), save-to-prep, cross-sweep deduplication, and sweep provenance display (`SC-007` precision gate).
6. **Passive Container Boots & Decoupled Scheduler (AGY-223)**: Container cold-starts on Cloud Run (e.g., triggered by web crawler bots, health checks, or idle spin-ups) strictly perform zero outbound search queries ($0 boot spend). In-process interval loops and on-boot sweeps are disabled by default (`ENABLE_IN_PROCESS_SCHEDULER=false`). Google Cloud Scheduler is the sole source of truth for recurring automated sweeps in production via authenticated HTTP POST (`x-scheduler-secret`), with dual-channel auth supporting authenticated candidate UI manual sweeps.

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
- Passive container lifecycle: Container boots perform zero automated external search queries; Cloud Scheduler is sole automated trigger (AGY-223)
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
specs/AGY-204-pheme-market-intel/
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
│   │   │   ├── PhemeFtueBanner.tsx      # Ambient dismissible 3-pillar onboarding guide with sample prompts & restore toggle (FR-016)
│   │   │   ├── MarketBriefingCard.tsx   # Scannable ≤5 signal card with layout="grid"|"list" (with sparse prompt state)
│   │   │   ├── DossierDrawer.tsx        # Collapsible 4-section playbook viewer with SC-006 rating footer
│   │   │   └── SignalCurationMenu.tsx   # Dismiss/mute and save-to-prep controls
│   │   └── views/
│   │       ├── MarketIntelView.tsx      # Dedicated top-level research & market intelligence view (Option 1 / ADR-07)
│   │       └── JobsView.tsx             # Clean full-height Kanban board with research playbook trigger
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
        ├── routes.ts                    # Appended /api/market-intel/* endpoints & chat intent pre-flight
        └── onboarding.ts                # Active Web SPA chat endpoint hydrating market_context
```

---

## Implementation Phasing & Work Breakdown

### Phase 0: Research & Architecture Decisions (Completed)
- [x] Document ADR-01 (Atlas integration pattern, intent detection, and progressive disclosure)
- [x] Document ADR-02 (Full-doc distillation vs. Vector RAG)
- [x] Document ADR-03 (4-state asynchronous research mission state machine)
- [x] Document ADR-04 (Search provider routing: Exa vs. Google Grounding)
- [x] Document ADR-05 (Prompt injection defense & Zod output schemas)

### Phase 1: Setup (Shared Infrastructure) (Completed)
- [x] Define core domain types and Zod schemas in `src/server/agents/market-pulse/types.ts`
- [x] Implement outbound query PII assertion module in `src/server/agents/market-pulse/piiAssertion.ts`
- [x] Configure Vitest unit tests for PII assertion in `src/server/agents/market-pulse/piiAssertion.test.ts`
- [x] Register `ENABLE_PHEME_SCHEDULER` and operational settings in `src/server/config/env.ts`
- [x] Define client-side TypeScript domain types in `src/client/types/marketIntel.ts`

### Phase 2: Foundational (Blocking Prerequisites) (Completed)
- [x] Update `firestore.rules` for the 5 market intel subcollections under `user_profiles/{userId}`
- [x] Create `firestore.indexes.json` with composite indexes for active signals, cross-sweep deduplication, and pending missions
- [x] Implement candidate context hydration and sparse profile detection (FR-015) in `src/server/agents/market-pulse/contextSource.ts`
- [x] Implement unit tests for context hydration in `src/server/agents/market-pulse/contextSource.test.ts`
- [x] Implement domain prompt templates for "So What?" gate and dossier synthesis in `src/server/agents/market-pulse/prompts.ts`
- [x] Implement central `PhemeService` facade with lazy delegates in `src/server/agents/market-pulse/phemeService.ts`
- [x] Implement unit tests for `PhemeService` facade in `src/server/agents/market-pulse/phemeService.test.ts`

### Phase 3: User Story 1 - Ambient Company & Curated Topic Intelligence (MVP) (Completed)
- [x] Implement ambient sweep runner with lease locking in `src/server/agents/market-pulse/marketPulseRunner.ts`
- [x] Implement cross-sweep deduplication and contradictory signal confidence capping in `marketPulseRunner.ts`
- [x] Implement in-process interval scheduler in `src/server/agents/market-pulse/scheduler.ts`
- [x] Register ambient intelligence endpoints (`/briefing`, `/dismiss`, `/save-to-prep`, `/sweep`) in `src/server/api/routes.ts`
- [x] Extend `AccountPartner.ts` with `market_context` state annotation and `<ACTIVE_MARKET_PULSE>` prompt injection
- [x] Implement `useMarketBriefing` hook, `SignalCurationMenu`, and `MarketBriefingCard` mounted in `JobsView.tsx`

### Phase 3.5: User Story 1 Review Remediation & Cloud Scheduler Alignment Gate (Completed)
- [x] **Dual-Channel Auth on `/sweep`**: Implement dual auth in `POST /api/market-intel/sweep` supporting both Cloud Scheduler (`x-scheduler-secret`) and authenticated candidate UI manual sweeps (`Authorization: Bearer <token>`) (CR-HIGH-2)
- [x] **Provenance & Telemetry Synchronization**: Extend `CurationTelemetrySchema` with `evaluatedCount`, `passedGateCount`, and `lastSweepDate`; persist in `marketPulseRunner.ts` and serve in `GET /api/market-intel/briefing` (CR-HIGH-3)
- [x] **Atlas Interactive SPA Hydration**: Hydrate `market_context` in `src/server/api/onboarding.ts:471` alongside `job_context` so Atlas in the active web SPA receives `<ACTIVE_MARKET_PULSE>` (TRA-HIGH-1, TRA-HIGH-2, CR-MED-10)
- [x] **Runner Quality & Persistence Hardening**: Fix active-cap slice when `availableSlots <= 0` (CR-MED-4), pass `candidateName` into PII assertion context (CR-MED-5), enforce Zod validation `.safeParse()` on all signals before `.set()` and align field names (`dismissalFeedback`, `savedToPrepAt`, `dismissedAt`) across `marketPulseRunner.ts` and `routes.ts` (CR-MED-6), strictly scope monthly sweeps to curated topics without falling back to company queries (CR-MED-7 / FR-001), clamp community tier sources to `confidence = 'unverified'` (CR-MED-8 / FR-003), and enforce permanent deduplication for dismissed/saved signals (CR-MED-9 / FR-005)
- [x] **Circuit Breaker Failover**: Wire `ProviderCircuitBreaker` for Exa -> Google Grounding fallback with unit test verification (CR-LOW-11, TRA-HIGH-3)
- [x] **Test Coverage Gate**: Add gate-FAIL non-persistence unit test in `marketPulseRunner.test.ts` and dual-channel auth contract test in `routes.market-intel.test.ts` (TRA-HIGH-4). *Note: Minor test gaps (TRA-MED-6, TRA-MED-8, TRA-MED-10) deferred to Phase 6.*
- [x] **Rate-Limit & Latency Optimization Gate (T024G–T024I)**:
  - *Fast-Failover Zero-Sleep Backoff*: Reset `backoff = 200ms` when falling over to `fallbackModel` on 429/timeout in `llm.ts`, preventing secondary model from inheriting 60s quota sleep.
  - *Thinking Budget Zeroing*: Configure `thinkingBudget: 0` for `gemini-2.5*` and `gemini-3.7*` model families in `llm.ts`, reducing gate latency from 9.3s to ~1.2s.
  - *Pre-Gate Cross-Status Deduplication*: Fetch `existingSignals` before search loop and filter candidate URLs across `dismissed`, `saved_to_prep`, and 60-day `active` sets before invoking relevance gate.
  - *Search Volume Governance & Early Exit*: Clamp Exa `numResults: 2` per target entity and terminate sweep loop when `rawCandidateSignals.length >= MAX_ACTIVE_SIGNALS`.

### Phase 4: User Story 2 - On-Demand Commissioned Research Missions (Completed)
- [x] Implement 4-state asynchronous research mission worker (`queued` → `in_progress` → `completed` | `failed`) with `progressState` updates in `src/server/agents/market-pulse/missionWorker.ts`
- [x] Multi-angle query generator routing to Exa and Google Search Grounding with circuit breaker
- [x] 4-section structured playbook compiler (*Standard*, *Modern Edge*, *Traps*, *Positioning*) and 30-day expiration stale flag
- [x] Conversational intent classification and pre-turn chat dispatch
- [x] Progressive disclosure (FR-012) via lazy dossier lookup and stale-dossier refresh prompt in `AccountPartner.ts`
- [x] Register mission endpoints (`POST /missions`, `GET /missions/:id`, `POST /missions/:id/feedback`)
- [x] Build `useResearchMission` hook and `DossierDrawer.tsx` with SC-006 rating footer

### Phase 5: User Story 3 - In-Chat Link & Article Distillation (Completed)
- [x] Implement `distillationService.ts` using Gemini 1M+ single-pass full-doc distillation
- [x] Web extraction sanitization, HTML stripping, and `<UNTRUSTED_EXTERNAL_WEB_CONTENT>` delimiter isolation
- [x] Paywall and unreachable URL error detection returning 422 `PAYWALLED_OR_INACCESSIBLE` with text-paste fallback (FR-011)
- [x] Register `POST /api/market-intel/distill` and wire chat pre-flight dispatcher

### Phase 6: Polish & Cross-Cutting Concerns (Completed)
- [x] Implement rolling 4-week gate precision telemetry calculation (`CurationTelemetry` / SC-007)
- [x] Implement end-to-end integration test covering ambient sweep, signal curation, mission lifecycle, and distillation (`phemeLifecycle.test.ts`)
- [x] Execute full Vitest test suite and `npm run lint`
- [x] Update `quickstart.md` with verified execution logs and verification recipes

### Phase 7: UAT Remediation (Option 1: Dedicated Market Intel View) (Completed)
- [x] Record ADR-07 in `research.md` documenting cognitive overload findings and decoupling rationale (T047)
- [x] Add `layout?: 'list' | 'grid'` prop to `MarketBriefingCard.tsx` with 3-column responsive card grid (T048)
- [x] Implement dedicated `MarketIntelView.tsx` with executive header, briefing card, and commissioned dossiers shelf (T049)
### Phase 8: Pheme FTUE Inline Hero Banner (Completed)
- [x] Document FTUE requirements in `spec.md` (FR-016 & User Story 4) and update `plan.md`
- [x] Implement `PhemeFtueBanner.tsx` with 3 interactive pillars, sample prompt chips, dismissal with `localStorage` persistence, and restore toggle
- [x] Mount in `MarketIntelView.tsx` and create `PhemeFtueBanner.test.tsx`

### Phase 9: Unified Panel Architecture & Focus Mode (`AGY-228`) (Completed)
- [x] Generalize right-panel focus mode in `AppShell.tsx` (`isPanelMaximized` or `isIntelMaximized`) and pass `isMaximized` / `onToggleMaximize` to `MarketIntelView.tsx`
- [x] Add "Focus Mode" / "Dock Panel" toggle in `MarketIntelView.tsx` executive header (matching `JobsView.tsx`)
- [x] Remove orphan "Research Playbooks" header button from `MarketIntelView.tsx`
- [x] Unpack `MarketBriefingCard.tsx` container or support flat-canvas presentation so ambient signals render directly on the canvas without nested card-in-a-card framing
- [x] Harmonize empty states across Ambient Signals and Commissioned Playbooks using unified Azure Minimalist tokens
- [x] Align card design tokens (corner radius, borders, background, hover lift, typography) between signal cards and dossier cards
- [x] Update unit test suites in `MarketIntelView.test.tsx`, `AppShell.test.tsx`, and `MarketBriefingCard.test.tsx`
- [x] Verify test suite passing (`npm test`) and type check clean (`npm run lint`)

### Phase 10: In-Place Sectional Locality & Unified Progress Parity (`AGY-230`) (Completed)
- [x] Implement in-place investigation findings card within Section 2 (`MarketIntelView.tsx`), displaying the completed dossier card directly below the search bar and archetypes without jumping to Section 3.
- [x] Unify progress animations across all 3 primary CTA buttons (identical spinning `RefreshCw` icon geometry, present-participle action labels, immediate button disable locks).
- [x] Add matching in-canvas progress containers to Section 1 (during active ambient sweep) and Section 2 (during investigation synthesis).
- [x] Implement inline prompt station in Section 3 for "Commission a Cheat Sheet for My Next Call" asking "Who is your next call with?" with company target pills before triggering synthesis.
- [x] Verify unit tests in `MarketIntelView.test.tsx` and `MarketBriefingCard.test.tsx` reflecting in-place locality and unified animations.
- [x] Run full test suite (`npm test`) and lint check (`npm run lint`) to guarantee 100% pass rate.

---

## Complexity Tracking

_No Constitution violations detected. Passive container boot architecture (AGY-223) eliminates cold-start API spend. Shared search infrastructure and LangGraph purity preserved without introducing unnecessary microservices or vector databases._
