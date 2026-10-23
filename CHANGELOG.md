# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

---

## [Unreleased]

## [1.2.0] - 2026-10-23

### Added
- **Shift-Left Application Simulator (AGY-231, AGY-234, AGY-237)**:
  - Pre-persistence screening pipeline executing before Firestore persistence during discovery runs, ensuring 100% of newly farmed listings carry calibrated verdicts (`direct_match`, `adjacent_match`, `stretch`, `mismatch`) and substantive 0–100 scores.
  - Sub-150ms TypeSafe AI Jev (System 1) evaluation evaluating hiring manager defensibility (0–50 pts) and functional depth level (0–50 pts) across 4 universal screening rubrics.
  - Concurrently bounded Gemini 3.8 Flash (System 2, `maxConcurrency = 5`) evaluating qualifying roles (`direct_match`, `adjacent_match`, `stretch`) to synthesize empathetic board placement rationales and actionable tailoring punchlists.
  - Instant-open (`<100ms`) `ApplicationSimulatorDrawer.tsx` featuring a 4-step progress stepper (`1. Hygiene & Dealbreakers`, `2. Role & Depth Scoring`, `3. ATS Keyword Screen`, `4. Tailoring Punchlist`), verdict banner with empathy popover, and interactive application tracking tabs (`Simulation & Fit`, `Application Tracker`, `Job Posting`).
  - On-demand CV re-simulation endpoint (`POST /api/jobs/:identityHash/resimulate`) with live stepper animation and automatic punchlist progress reset.
  - Seamless "✨ Discuss with Atlas" LangGraph chat handoff propagating typed `jobContext` (including `simulation`, `evaluationMode`, and `needsResimulation`).
- **Autonomous Top-of-Funnel Job Farming & Hygiene Gate (AGY-233)**:
  - Direct employer ATS adapters (`greenhouseAdapter`, `leverAdapter`, `ashbyAdapter`) harvesting requisitions at zero API cost, with automatic fallback to PII-stripped Google Search Grounding and Exa discovery (`DEFAULT_MAX_QUERIES = 20`).
  - Pre-scoring link reachability and soft-404 guard (`<3000ms` per-link timeout via `checkLinkDisposition`), discarding HTTP 404/410 endpoints and generic career portal redirects before simulator invocation.
  - 30-day freshness enforcement (`isListingFresh`) and cross-lifecycle canonical deduplication (`normalizeReqOrUrl`, `computeCanonicalIdentityHash`) across `PENDING_PRESENTATION`, `PRESENTED`, `DISMISSED`, and `APPLIED` states.
  - Deterministic zero-LLM dealbreaker pre-filtering (`dealbreakerFilter.ts`) validating location, work arrangement, annualized minimum compensation floors (`$15,000/yr` sanity threshold), and company blacklists against `SearchBriefSchema` v2.
- **ATS Keyword Screen & Vulnerability Diagnosis (AGY-235)**:
  - Quantitative screening risk assessment using Jev's `ats_keyword_vulnerability` (`noul`), extracting exact `missingKeywords` and candidate-grounded `analogousBridges`.
  - Verbatim ATS Truth Guardrail notice rendered across all UI and agent paths: *"Each is on the CV only if it is true of your work; where it is, name it on the line that shows it, because a screen searches the exact word."*
- **Interactive Tailoring Punchlist & Atomic Persistence (AGY-236)**:
  - Generates $\ge 2$ actionable punchlist cards with pre-drafted headline/summary rewrites grounded strictly in verified candidate facts (`verifiedSkills`, `verifiedExperience`).
  - Partial Firestore persistence via atomic transaction (`PATCH /api/jobs/:identityHash/punchlist`), mutating `simulationProgress.completedPunchlistIds` without mutating immutable `simulation` payloads.
  - Read-time normalization (`normalizeJobListing`) returning `simulation: undefined` and `needsResimulation: true` for legacy unsimulated records.
- **Quota Exhaustion Fast-Fail & Silent Badge Sync (AGY-279, AGY-280, AGY-281)**:
  - Upstream 429 quota exhaustion fast-fail in `llm.ts`: immediately switches to configured fallback models or throws `Gemini API Quota Exhausted` on `retryDelay > 15s` without burning 5 redundant retries.
  - Silent background badge synchronization (`UpdateJobOptions { silent?: boolean }`) in `useJobPipeline.ts` and `JobsView.tsx`, suppressing disruptive error toasts during automatic unread badge clear (`{ isUnread: false }`) while preserving user-initiated note/stage alerts.
- **Playwright E2E Simulator Test Suite (AGY-238)**:
  - Comprehensive end-to-end suite (`e2e/artemisSimulator.spec.ts`) validating Kanban verdict pills, `<100ms` drawer expansion, stepper progress, punchlist checkbox persistence across page reload, and chat handoff.

### Changed
- **Kanban Board Presentation & Honesty Layer (AGY-237)**:
  - Redesigned `KanbanCard.tsx` using Azure Minimalist tokens, calibrated verdict pills (`Direct Match` emerald, `Adjacent` blue, `Stretch` amber, `Mismatch` slate), `Level · Location · Comp` triads, and one-line placement previews.
  - Honest presentation badges: provisional roles render `(Provisional)` with dashed borders and `pending-resimulation-banner` alerts when unsimulated or lacking a CV.
  - Gated candidate background fit cards in `JobDetailDrawer` and `CandidateBackgroundFitCard` to return `null` rather than displaying unearned "Moderate alignment (0%)" on unsimulated listings.
- **Express Test Harness Socket Stabilization**:
  - Bound persistent `http.Server` instances in `beforeAll` across all 7 route test suites to eliminate ephemeral OS port recycling in `TIME_WAIT` state, achieving 10/10 consecutive full suite runs with zero flakes.
- **E2E Test Determinism & Headless Execution**:
  - Configured `playwright.config.ts` with non-interactive HTML reporter to prevent CLI hangs waiting on `Ctrl+C`.
  - Added `E2E_MOCK_FIRESTORE` environment guards in `AccountPartner.ts` and `distillationService.ts` to prevent live Gemini LLM calls during E2E runs.
- Bumped project version to `1.2.0` in `package.json`.

### Removed
- **Complete Deprecation of Legacy `scoringDetails` (AGY-238, T039)**:
  - Purged deprecated `scoringDetails` across `src/shared/types.ts` and all 19 legacy callers (`feedbackDistiller.ts`, `jobTrackerService.ts`, `scoringEngine.ts`, `JobDetailDrawer.tsx`, `CandidateBackgroundFitCard.tsx`, and associated tests).

### Fixed
- **Yield Accounting on Mismatch Listings**:
  - Fixed discovery yield accounting so `mismatch` listings do not consume the candidate's `maxYield` quota, allowing high-quality matching roles to fill the board.
- **Tech Stack Gaps vs. Exclusion Provenance**:
  - Isolated missing ATS keywords from candidate exclusion writing in `feedbackDistiller.ts`, ensuring missing keywords on external JDs never overwrite candidate preferences with false `provenance: 'user'` exclusions.
- **Compensation Floor Parsing**:
  - Hardened compensation parser to reject non-salary units (`"2 years experience"`), annualize hourly/monthly rates, and apply a `$15,000/yr` plausible baseline.

---

## [1.1.0] - 2026-09-18

### Added
- **Automated Prompt Evaluation & Regression Suite (Promptfoo)**:
  - Integrated `promptfoo` local evaluation harness with zero prompt duplication (`evals/providers/recruiterProvider.ts` directly imports source prompt constants).
  - Production execution pipeline parity via `callLLM` with `responseMimeType: 'application/json'`, `RecruitingResponseSchema` (constrained decoding), 4096 auto-token capping, and Zod validation.
  - Added cross-functional test matrix (`evals/promptfooconfig.yaml`) evaluating Operations, Career Pivots, and Adversarial Prompt Injection Defense (100% passing).
  - Added synthetic candidate regression suite (`evals/candidate_eval.yaml`) testing profile data against Target Fit, Stretch Directorship, and Negative IT Coordinator filter.
  - Added npm scripts: `npm run eval:prompts`, `npm run eval:candidate`, and `npm run eval:view` (local browser viewer on `:15500`).
  - Added comprehensive developer guide in `evals/README.md`.
- **Infrastructure & Quality Gates (AGY-228)**:
  - Fortified GitHub Actions CI/CD with production build checks, health probe validation, Gitleaks secret scanning, and 80% test coverage enforcement.
  - Added Pheme weekly market intel sweep Cloud Scheduler resource and runbook documentation.
- **UI & UX Enhancements (AGY-229, AGY-230)**:
  - Re-ordered sidebar navigation flow to Option A and marked Partner as "Soon".
  - Added floating hover tooltips for navigation icons in collapsed sidebar mode.
  - Extracted modular components: `ProfileFitCalibration` from `ProfileView`, `PreInterviewPromptStation` and `DossierEmptyState` from `MarketIntelView`.

### Changed
- **Gemini Model Upgrades**:
  - Upgraded codebase-wide model defaults to `gemini-3.8-flash` for primary generation and grounding, and `gemini-3.7-flash` for fallback.
- **Agent Orchestration & Intent Routing**:
  - Migrated Atlas intent routing from controller regexes to native LangGraph tool calling (`bindTools`).
- **UI Harmonization & Performance Optimizations**:
  - Harmonized canvas background color to `bg-brand-surface-low` and locked single-line non-wrapping header layout across Jobs, Profile, and Market Intel views.
  - Memoized `JobsView` stage counts, search filters, `SearchBriefView`, and `KanbanCard` to prevent unnecessary re-renders.

### Fixed
- **Production LLM Failover Hardening (`src/server/lib/llm.ts`)**:
  - Enhanced `callLLMWithResponse` error classifier to immediately trigger fallback model switch on `503 UNAVAILABLE` (temporary upstream model demand spikes) in addition to 429 rate limits and timeouts, preventing infinite retry stalls.
- **Persistence & Checkpointing**:
  - Fixed thread state loss by enforcing `FirestoreSaver` checkpointer default in `workflow.ts`.
  - Implemented `pendingWrites` retrieval and parent-scoped purge in `FirestoreSaver`.

---

## [1.0.0] - 2026-09-06

### Added
- **Pheme Autonomous Market Intelligence Workspace (AGY-204, AGY-215)**:
  - Dedicated top-level navigation view (`MarketIntelView.tsx`) acting as an executive market war room, cleanly decoupled from the job pipeline (ADR-08).
  - **Three In-Place Autonomous Tiers (AGY-230)**:
    - *Section 1 (Ambient Signals)*: Displays verified employer and industry developments strictly anchored to target companies (weekly) and curated topics (monthly) in a responsive 3-column card grid (`≤5` items) with in-canvas pulsing sweep progress.
    - *Section 2 (Custom Deep-Dive Investigation)*: On-demand search input with archetype quick-launch pills, synthesizing structured 4-part interview playbooks rendered directly in-place (`section2-investigation-result`).
    - *Section 3 (Pre-Interview Tactical Cheat Sheets)*: Contextual dossier shelf featuring an inline prompt station ("Who is your next call with?") with company target quick-select pills.
  - **4-Part Structured Interview Playbooks**: Every compiled dossier structures findings into *Industry Standard*, *Modern Edge*, *Dated Habits / Traps*, and an actionable *Candidate Positioning Playbook* with source citations and SC-006 5-star rating telemetry.
  - **In-Chat Link & Article Distillation (AGY-208)**: Single-pass full-document ingestion via Gemini 1M+ context (`distillationService.ts`), stripping HTML noise and isolating content within `<UNTRUSTED_EXTERNAL_WEB_CONTENT>` tags to extract 2–5 candidate takeaways with 422 paywall fallbacks.
  - **Pheme FTUE Hero Banner (AGY-227)**: Ambient 3-pillar interactive guide (Signals, Missions, Playbooks) with sample prompts, persistent `localStorage` dismissal, and unobtrusive restore toggle.
  - **Focus Mode**: Executive header toggle (`Maximize2` / `Minimize2`) collapsing the chat sidebar for full-width deep reading across both `MarketIntelView` and `JobsView`.
  - **ADR 008**: Recorded architectural decision decoupling `MarketBriefingCard` from `JobsView` to eliminate cognitive load and restore 100% of vertical height to the Kanban board.

### Changed
- **Pure Kanban Pipeline Restoration**: Completely excised `MarketBriefingCard` and `DossierDrawer` triggers from `JobsView.tsx`, ensuring zero extraneous cognitive load and uncompromised viewport space during daily application triage.
- **Atlas Handoff Prompt Purity**: Replaced synthetic dummy job entities on Market Intel card handoffs with pure strategic signal queries in `ChatStore.ts` and `AppShell.tsx`, preventing Atlas from hallucinating fictional job postings.
- **Synchronized Micro-Interactions**: Standardized CTA button loading states across all three intelligence tiers with Azure Minimalist spinning `RefreshCw` icons and present-participle action labels (`Sweeping Market...`, `Synthesizing Intel...`, `Synthesizing Cheat Sheet...`).
- Bumped project version to `1.0.0` in `package.json`.

### Fixed
- **Locality Routing Leak**: Replaced scalar `activeMissionOrigin` with `missionOriginsRef` Map tracking origin per `missionId` to prevent refreshed dossiers from jumping between Section 2 and Section 3.
- **Dead Atlas Button**: Fixed destructured `_onDiscussWithAtlas` prop in `MarketBriefingCard.tsx` by rendering an accessible flat-card footer action button.
- **Polling Race Condition**: Added `activeMissionIdRef` guard to `useResearchMission.ts` to prevent stale asynchronous polling responses from clobbering newly launched missions.
- **Mutual Launching Lock**: Installed mutual in-flight disabled locks across all Section 2/3 CTAs, pipeline prep chips, and suggested topic chips to prevent abandoning active polling intervals.
- **Dynamic Retry Origin**: Dynamically resolved failed mission origin on retry rather than hardcoding Section 3.
- **Dev Mock Auth Gating**: Enforced strict `process.env.NODE_ENV === 'development'` for server mock token acceptance and gated client mock token injection behind `import.meta.env.DEV`.
- **Telemetry Document Path**: Fixed Firestore 4-segment DocumentReference path for SC-006 feedback writes (`user_profiles/{uid}/market_telemetry/dossier_{dossierId}`).

### Security
- **Untrusted Web Content Sanitization**: Hardened web extraction via Readability/Cheerio with tag stripping, structural delimiter isolation, and strict Zod schema parsing.
- **Passive Container Boot Invariant ($0 Spend)**: Cloud Run container cold-starts strictly perform zero outbound search queries (`ENABLE_IN_PROCESS_SCHEDULER=false` by default).

---

## [0.9.0] - 2026-08-29

### Added
- **Visual Kanban Job Tracker (AGY-160)**: Interactive 5-stage career pipeline (`inbox`, `saved`, `applied`, `interviewing`, `offer`, `archived`) in `JobsView.tsx` with <50ms optimistic state updates and automatic rollback on network failure.
- **Multi-Candidate Autonomous Sweep (AGY-184)**: Nightly cloud scheduler sweep scanning across all active candidate accounts, executing bounded Gemini 2.5/3.7 discovery scans with cross-candidate deduplication.
- **Artemis Fit Inspection Drawer (AGY-161, AGY-182)**: Multi-tab slide-out drawer featuring circular overall match gauges, 5-dimension scoring breakdown with Gemini rationales, editable checklist items, interview round trackers, private notes, and ATS job description markdown formatting.
- **Atlas Copilot Consultation (AGY-162, AGY-181)**: Direct *"Discuss with Atlas"* action from cards or drawer, docking focus mode and priming a live chat consultation with typed `jobContext` (title, company, match score, rationales, salary, requirements).
- **Closed-Loop Dealbreaker Training (AGY-163)**: 7 preset reason chips and nuance notes on role dismissal/archival, writing negative constraints directly into the candidate's `SearchBrief` and syncing semantic memories with Mem0 SaaS.
- **Collapsible Navigation Sidebar (AGY-183)**: Accessible toggle to collapse the navigation sidebar from 260px to a 64px icon rail with hover tooltips and dot notification badges, reclaiming ~196px of horizontal real estate.
- **ADR 003**: Formal architectural decision record defining the route boundary between the Headless Supervisor (`POST /api/chat`) and the Interactive Web Client Streaming pipeline (`POST /api/onboarding/*`).
- **Disaster Recovery Infrastructure**: Terraform GCP blueprint and runbook documentation for production deployment.

### Changed
- Bumped project version to `0.9.0` in `package.json`.
- Restored strict `print.error()` assertions in `vitest.setup.ts` for non-loopback network requests.
- Synchronized `presentationStatus` across optimistic client state and Firestore PATCH writes.

### Fixed
- **Rules of Hooks in Archive Modal**: Hoisted hook declarations unconditionally above early returns in `ArchiveJobModal.tsx` and resolved state retention across consecutive modal openings.
- **Archive Rollback Split-Brain**: Wrapped feedback distillation in fail-open error handling in `jobTrackerService.ts` to prevent rollbacks of committed database writes.
- **Drawer Keystroke Churn**: Memoized `handleClose` via ref so Escape key event listeners only bind upon drawer open/close rather than on every keystroke.
- **Type Safety**: Removed untyped `as any` casts across `JobDetailDrawer.tsx`, `feedbackDistiller.ts`, and `AppShell.tsx`.

### Security
- Enforced server-side `.max()` string constraints on `JobContextPayloadSchema` (`title`, `company`, `location`, `salaryBand`, `keyRequirements`, `descriptionSnippet`) to mitigate prompt injection risks from scraped third-party ATS content.
- Mounted `SCHEDULER_SECRET` in Cloud Run environment configuration to secure autonomous discovery endpoints.

---

## [0.8.0] - 2026-08-26

### Added
- **Autonomous Job Discovery Engine (Artemis / Feature 008)**: Daily scheduled background job finder agent and on-demand discovery endpoint (`POST /api/jobs/discover`).
- **Dual-Channel Discovery**: Unauthenticated ATS adapters (Greenhouse, Lever, Ashby) with Google Search Grounding fallback (`gemini-2.5-flash`).
- **Strict Link Verification**: Rejection of aggregators, generic landing pages, and dead endpoints (404/410).
- **Identity Hashing & Deduplication**: Canonical SHA-256 identity hashing with title normalization, abbreviation expansion, and location inversion parsing.
- **5-Dimensional Scoring Engine**: Multi-axis scoring (Role, Technical, Location, Compensation, Culture) with proportional renormalization.
- **Distributed Lease Locking**: 30-minute auto-expiring distributed lease locks in `_agent-kit/` and additive execution logs in Firestore.
- **Mem0 Career Memory Hydration**: Long-term semantic career memory with fail-open fallback.
- **Safety Assertions**: Zero-LLM deterministic dealbreaker pre-filtering and outbound search query PII pre-flight assertions.

---

## [0.3.0] - 2026-08-20

### Added
- **Production CI/CD**: Cloud Build pipeline and GCP Cloud Run deployment configuration.
- **Domain & DNS**: Custom subdomain mapping and Cloudflare DNS configuration guide in runbook.

---

## [0.2.0] - 2026-08-18

### Added
- **Search Brief 1:1 Narrative Refactor**: Human-grade prose generation with stored narratives and bounded single-section regeneration on chat deltas.
- **Fit Calibration Bullets**: Structured calibration rules with strict source-hash degradation guards.
- **Azure Minimalist UI**: System styling alignment and markdown serialization updates.
- **Streaming Recovery**: Auto-resume stream on unfinished turns and synthesis fallback handling.

---

## [0.1.0] - 2026-08-11

### Added
- **Account Partner Baseline**: Initial LangGraph workflow for candidate career intake and conversational profiling.
- **Component Foundation**: React 19, Vite, Tailwind CSS, Lucide icons, and ChatInterface foundation.
