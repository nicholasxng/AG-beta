# Implementation Plan: AGY-132 — Atlas Background Job Finder Agent

**Branch**: `008-job-search-agent` | **JIRA Epic**: [AGY-132](https://nicholas-ng.atlassian.net/browse/AGY-132) | **Date**: 2026-08-22 | **Spec**: [spec.md](./spec.md)

---

## 1. Summary

This feature introduces an autonomous, non-interactive **Background Job Finder Agent** (persona codename **Artemis**, implemented under module [`src/server/agents/job-finder/`](file:///Users/nicholasng/.gemini/antigravity/worktrees/AG-beta/atlas_background_job_finder/src/server/agents/job-finder)) supervised by Atlas. The agent executes on a daily schedule (and via on-demand HTTP triggers), hydrating the candidate's Search Brief, Mem0 career memories, and latest resume to discover up to 5 fresh, high-relevance job listings.

Artemis is invoked headlessly via triggers only (standalone in-process scheduler gated by `ENABLE_IN_PROCESS_SCHEDULER`, and an authenticated `POST /api/jobs/discover` route for Cloud Scheduler). It is compiled as a standalone subgraph with its own `State` schema (supervisor-composable but NOT wired into Atlas's graph this feature). Atlas reads Artemis's persisted `PENDING_PRESENTATION` listings through the shared Firestore store for presentation — not through a graph edge.

The discovery pipeline implements a multi-channel architecture and a multi-stage deterministic processing flow:
1. **Multi-Channel Discovery**:
   - **Direct ATS Endpoints (JSON APIs, zero scraping)**: Greenhouse, Lever, and Ashby boards for target companies (`greenhouseAdapter.ts`, `leverAdapter.ts`, `ashbyAdapter.ts`).
   - **Neural ATS Search Grounding (Exa.ai)**: High-precision semantic neural search across all major ATS domains (`exaAdapter.ts`), retrieving direct application requisitions with 30-day strict publish-date gating, capped at 10 results and restricted to iteration 1 for cost efficiency (~$0.017 per run).
   - **Google Search-Grounded Discovery (`@google/genai`)**: Fallback search grounding across open company websites, protected by strict PII pre-flight assertions.
2. **Deterministic Processing & Intelligence Pipeline**:
   - **Ingestion & Normalization**: Ingest raw payloads into `ListingCandidate` with lexical title/seniority level extraction.
   - **Market Intelligence Extraction**: Structured extraction of company funding stage, market category, and specific hiring signals (`companyMarketContext`) alongside 3 personalized synthesis bullets (`advisorTake`).
   - **Freshness Gate**: Enforce 30-day freshness window (`publishedAt <= 30d`); undated postings (e.g. Greenhouse `updated_at`, undated search results) accepted as provisionally fresh if discovered in active run and verified reachable.
   - **Link Verification**: Pre-validate reachability using extended [`src/server/lib/link_checker.ts`](file:///Users/nicholasng/.gemini/antigravity/worktrees/AG-beta/atlas_background_job_finder/src/server/lib/link_checker.ts) taxonomy, filtering `DEAD_ENDPOINT` (404/410) and `REDIRECTED_OR_STALE` (generic careers landing pages or missing title/company).
   - **Canonical Deduplication**: O(1) Firestore doc key existence check on `identityHash` across all historical states (`PENDING_PRESENTATION`, `PRESENTED`, `DISMISSED`, `APPLIED`).
   - **Deterministic Dealbreaker Gate (Zero LLM)**: Drop listings violating Search Brief exclusions, location constraints, or negative memory dealbreakers.
   - **Batched LLM Scoring**: Batched structured-output calls in sub-chunks of 5 candidates ($\lceil n / 5 \rceil$, `temperature: 0`) evaluating surviving candidates across 5 equal-weight dimensions (Role, Technical, Location, Compensation, Culture) with proportional normalization for missing context ($\ge 70/100$ threshold).
   - **Persistence**: Save top 5 qualifying listings as `PENDING_PRESENTATION` with market context and record an additive execution attempt in Firestore.

As part of this feature, we establish `src/server/agents/_agent-kit/` as a reusable authoring foundation for future specialist agents (Resume Writer, Interview Coach).

---

## 2. Technical Context

- **Language / Runtime**: TypeScript 5.x / Node.js 20+ (ESM)
- **Frameworks & Orchestration**: Express (`server.ts`), `@google/genai` (Gemini SDK), LangGraph (`StateGraph`)
- **Persistence & Storage**: Firebase Firestore Admin SDK (`user_profiles/{uid}/job_listings/{identityHash}`, `user_profiles/{uid}/executions/{date}`, `user_profiles/{uid}/runs/lock`)
- **Testing Framework**: Vitest (unit, integration, MSW golden fixtures, and drift pins)
- **Target Platform**: Node.js backend (Localhost-first + Cloud Run deployment-agnostic)
- **Performance Budget**: < 60s per discovery run, max 30 outbound link checks per run, exactly 1 batched LLM evaluation call per run
- **Security & Privacy**: PII pre-flight assertion prevents candidate names, emails, phones, or past employers from leaking into outbound search queries

---

## 3. Constitution Check (v1.4.0)

_GATE: Evaluated before Phase 0 research and re-verified for Phase 1 design._

- [x] **I. LangGraph Workflow Purity**: Structured as an autonomous unit with a typed State schema, composable as a supervisor subgraph. *(See Justified Scope Clarifications below regarding checkpointer exemption for headless background execution).*
- [x] **II. LLM Engineering Rigor**: Strict Zod schemas used across all adapter boundaries, dealbreaker filters, and batched scoring outputs.
- [x] **III. Graceful Degradation & Resilience**: Pre-validates links using extended `link_checker.ts` taxonomy; degrades gracefully with proportional scoring when resume or memories are absent.
- [x] **IV. Continuous Refactoring & Decomposition**: Modular directory structure under `src/server/agents/job-finder/` and `src/server/agents/_agent-kit/`; all files <= ~300 lines.
- [x] **V. Continuous Validation (TDD)**: Test-first discipline with colocated `*.test.ts` files, MSW golden fixtures, and 7 explicit drift pins.
- [x] **VI. State Management & Render Optimization**: Non-interactive background agent; 0% high-frequency state in client React context; results stored as `PENDING_PRESENTATION` for future presentation features.
- [x] **VII. Surgical Feature Branching**: Scoped cleanly to discovery, scoring, and persistence without speculative multi-tenancy.
- [x] **VIII. Design System Adherence**: Backend feature; UI presentation deferred to separate Atlas presentation feature.
- [x] **IX. Phase Retrospective & Ticket Synchronization**: Phase completion notes and gap analysis will be recorded in `tasks.md` and synced to Jira tickets via Atlassian MCP integration.

### Justified Scope Clarifications
- **Principle I (Checkpointer Exemption)**: Constitution Principle I mandates checkpointers (`MemorySaver`) for Human-in-the-Loop (HITL) pause/resume flows. Artemis is a non-interactive background discovery agent with zero user interaction, zero graph interrupts, and headless run lifecycle. Checkpointer storage is therefore intentionally omitted for this background subgraph; persistence is handled at domain boundaries via Firestore execution records and lease locks.
- **Principle III (Deferred Failover Surfacing)**: Constitution Principle III mandates that external dependency and LLM failovers MUST be explicitly surfaced to the user. Because Artemis is a silent background agent with zero direct user messaging (FR-002), failovers and degraded states (e.g. model fallback, dropped scoring dimensions, or failed sources) are recorded in the Firestore `ExecutionRecord.diagnostics` and `ExecutionAttempt.stageFailureReasons`. These telemetry records are subsequently read and surfaced to the user by Atlas (the interactive chat supervisor) during the candidate's next interactive session.

---

## 4. Project Structure & Deliverables

### 4.1. Documentation Artifacts
```text
specs/AGY-132-job-search-agent/
├── spec.md              # Feature specification
├── plan.md              # This implementation plan
├── research.md          # Pre-resolved decisions A1-A10 & K1-K3
├── data-model.md        # Firestore paths, schemas, and state machine
├── contracts/
│   ├── api.md           # Interface contracts, endpoints, and adapters
│   └── job-source-adapter.schema.json
├── quickstart.md        # Runnable validation scenarios & commands
├── dependency_chart.md  # Complete ASCII & ticket dependency chart
└── checklists/
    └── requirements.md  # Quality validation checklist
```

### 4.2. Source Code Layout
```text
src/
├── shared/
│   └── types.ts                             # [MODIFY] Add DiscoveredJobListing & Zod schema
│
└── server/
    ├── config/
    │   └── env.ts                           # [MODIFY] Add ATS, discovery & SCHEDULER_SECRET config knobs
    │
    ├── lib/
    │   ├── link_checker.ts                  # [MODIFY] Extend with closed taxonomy & challenge handling
    │   └── link_checker.test.ts             # [MODIFY] Test extended link dispositions
    │
    ├── api/
    │   ├── routes.ts                        # [MODIFY] Register POST /api/jobs/discover
    │   └── routes.test.ts                   # [MODIFY] Test discover endpoint contract
    │
    └── agents/
        ├── _agent-kit/                      # [NEW] Reusable specialist agent kit
        │   ├── types.ts                     # ContextSource, AgentRunner, KnowledgeReturn interfaces
        │   ├── agentFactory.ts              # Base runner creator
        │   ├── leaseLock.ts                 # Distributed 30min TTL lease lock manager
        │   ├── leaseLock.test.ts            # Lock acquisition, conflict, and TTL recovery tests
        │   ├── executionRecordWriter.ts     # Standardized execution record logger
        │   └── executionRecordWriter.test.ts
        │
        └── job-finder/                      # [NEW] Background Job Finder Agent
            ├── types.ts                     # Server-only types (ListingCandidate, Snapshot, etc.)
            ├── contextSource.ts             # Candidate context hydration (SearchBrief, Mem0, Resume)
            ├── prompts.ts                   # Batched scoring prompt templates
            ├── canonicalIdentity.ts         # Lexical normalization & SHA-256 identity hash
            ├── canonicalIdentity.test.ts    # Normalization & abbreviation expansion tests
            ├── deduplication.ts             # Firestore cross-lifecycle existence check
            ├── deduplication.test.ts        # Historical deduplication tests
            ├── dealbreakerFilter.ts         # Deterministic dealbreaker gate (Zero LLM)
            ├── dealbreakerFilter.test.ts    # Dealbreaker rejection tests
            ├── freshnessFilter.ts           # 30-day freshness & provenance filter
            ├── freshnessFilter.test.ts      # Freshness filter unit tests
            ├── piiAssertion.ts              # Outbound search query PII pre-flight assertion
            ├── piiAssertion.test.ts         # PII detection & assertion tests
            ├── scoringEngine.ts             # Batched LLM scoring & proportional renormalization
            ├── scoringEngine.test.ts        # Renormalization & scoring tests
            ├── jobFinderRunner.ts           # Core discovery agentic loop runner
            ├── jobFinderRunner.test.ts      # Multi-step loop, budgeting, and yield tests
            │
            ├── adapters/                    # Job source connectors
            │   ├── greenhouseAdapter.ts     # Greenhouse JSON API connector
            │   ├── greenhouseAdapter.test.ts
            │   ├── leverAdapter.ts          # Lever JSON API connector
            │   ├── leverAdapter.test.ts
            │   ├── ashbyAdapter.ts          # Ashby JSON API connector
            │   ├── ashbyAdapter.test.ts
            │   ├── exaAdapter.ts            # Exa neural ATS search connector (Channel 2 primary)
            │   ├── googleSearchProvider.ts  # @google/genai search-grounded connector (fallback)
            │   └── googleSearchProvider.test.ts
            │
            └── fixtures/                    # Golden JSON fixtures for MSW integration tests
                ├── greenhouse.json
                ├── lever.json
                ├── ashby.json
                └── search-grounding.json

scripts/
├── smoke-job-finder.ts                      # Standalone tsx smoke verification script
└── smoke-exa-artemis.ts                     # Standalone Exa neural discovery smoke script

server.ts                                    # [MODIFY] Register local daily interval & on-boot catchup
```

### 4.2. Multi-Candidate Account Sweep Architecture (AGY-184 / T072)
To support multi-account environments and eliminate the need for hardcoded personal `ADMIN_UID` in production:
- **Omitted Candidate ID Behavior**: When `POST /api/jobs/discover` is called without a `candidateId` (e.g. from Cloud Scheduler daily cron triggers authenticated via `X-Scheduler-Secret`), the endpoint automatically initiates a candidate sweep.
- **Active Profile Discovery**: `findActiveCandidatesWithBriefs()` queries Firestore for candidate profiles in `user_profiles` with a populated `searchBrief`.
- **Sequential Execution & Error Isolation**: Candidates are processed sequentially. Each candidate discovery run maintains its own 30-minute lease lock, context snapshot hydration, and execution attempt telemetry. If an individual candidate discovery encounters an error, the failure is recorded in that candidate's execution record, and the sweep continues uninterrupted for remaining candidates.
- **Aggregated Response**: Returns an aggregated report: `{ status: 'SUCCESS' | 'PARTIAL_SUCCESS' | 'FAILED', mode: 'SWEEP', candidatesSwept: number, totalJobsPersisted: number, results: [...] }`.

---

## 5. Testing Strategy & Drift Pins

### 5.1. Integration & Contract Testing (T1, T3)
- Adapters accept an injected `fetchClient`; tests use `msw` with committed golden JSON fixtures (`greenhouse.json`, `lever.json`, `ashby.json`, `search-grounding.json`).
- Contract tests assert all golden fixtures parse cleanly into `ListingCandidate`.

### 5.2. Explicit Drift Pins (T2)
Every architectural constraint is pinned by a dedicated automated test:
1. **Dealbreaker Zero-LLM Pin**: Assert `dealbreakerFilter` executes with zero model API calls.
2. **Batched Sub-Chunk Eval Pin**: Assert `scoringEngine` executes $\lceil n / 5 \rceil$ batched model invocations (chunks of 5) for surviving candidates to respect output token budgets.
3. **Rationale Evidence Reference Pin**: Assert every rationale statement links to valid `evidenceFieldRefs`.
4. **Renormalization Persistence Pin**: Assert a degraded-context run (missing resume/memories) persists non-empty `renormalizationLog[]` with composite scores normalized against available weights.
5. **Lock Crash Self-Healing & Additive Audit Pin**: Assert a mid-run error/crash releases the lock or allows TTL recovery while recording a `FAILED` attempt, and assert subsequent same-day retries append to `attempts[]` without erasing prior failure diagnostics.
6. **Read-Path Deduplication Pin**: Assert that writing a batch of listings and performing a second discovery run results in 0 duplicates.
7. **Stale Search-Grounded Link Pin**: Assert that a search-grounded (Channel 2) listing whose resolved URL redirects to a generic careers page (e.g. `/careers`, `/jobs`) or whose HTML lacks the candidate title/company is classified as `REDIRECTED_OR_STALE` and discarded before scoring.

### 5.3. Verification Gates (T4)
- `npm run lint` — Zero TypeScript / ESLint errors.
- `npm test` — 100% passing Vitest suite.
- `npx tsx scripts/smoke-job-finder.ts --mock` — End-to-end smoke verification.

---

## 6. Known Deviations

- **Branch / Spec Naming**: Canonically renamed to `specs/AGY-132-job-search-agent/` following Epic AGY-132 conventions.
