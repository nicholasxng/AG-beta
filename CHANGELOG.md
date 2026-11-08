# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

---

## [Unreleased]

### Fixed
- **Search Brief Shape**: company-stage preferences now live in a dedicated `targetCompanies.companyStage` scalar instead of being written into the company-name list. Legacy stage prose is migrated on read/write, `nextRole` floor and two-year titles are materialized into `exampleRoleTitles`, and JSON-shaped sector and compensation values are expanded into discrete signals. Repeated evidence and redundant sector summaries are deduplicated.
- **Company Discovery**: each scan can run one Exa company search built only from the candidate's brief, then feed those names into the existing Greenhouse/Lever/Ashby adapters. Qualifying listings are capped at two per company so one employer cannot fill the feed.
- **Profile Skills Framing**: the profile section is now titled "Skills & Tools" and its narrative prompt no longer assumes an engineering or program-management career.
- **Test Provider Isolation**: Vitest and Playwright clear `EXA_API_KEY` and `MEM0_ATLAS_API_KEY` and mock discovery/memory providers, so local test runs and E2E servers cannot spend Exa credit or hit the Mem0 SaaS API.
- **Onboarding Profile Handoff**: the completed profile (Search Brief and a sanitized, derived resume) is now persisted to `user_profiles` at finalize time and from the SSE/profile-sync paths. A transactional checkpoint fallback repairs missing fields without overwriting newer edits, and checkpoint-only candidates are included in scheduled sweeps, so Artemis no longer starts a scan with a blank brief.
- **Profile Save Preservation**: profile sync no longer downgrades a `COMPLETE` profile to `VERIFYING` or blanks omitted role fields, and the checkpoint self-heal now also advances the status and fills missing `nextRole`, `experience`, and `skills`. Legacy object-shaped `nextRole` values are coerced before reaching the profile editor.
- **Discovery Query Targets**: role and location prose is normalized into concrete search clauses instead of being sent verbatim, prose-like titles are rejected, and malformed checkpoint brief arrays are coerced before use.
- **Discovery Run Honesty**: runs with a missing Search Brief, a degraded zero-qualifying-yield result, an all-provider failure, or a caught stage failure now record `PARTIAL` instead of `SUCCESS`, so the 24-hour guard can retry them. A failed primary provider with a healthy fallback is not treated as an outage.
- **Link Verification States**: a transient link check keeps the listing and persists `needsVerification`; the job drawer now labels it "Link check inconclusive" instead of claiming the link was verified.
- **Provider and Model Runtime**: resolved the Exa CJS constructor interop failure, restored the Mem0 search endpoint trailing slash, and raised the tailoring output budget to 8,192 tokens.

---

## [1.3.0] - 2026-11-05

### Added
- **Conversational Daily News Digest**:
  - Dedicated read-only `Digest` sidebar view displaying an append-only feed of curated industry and career news sourced via Exa neural search.
  - Evolving interest inference engine (`interpretDigestBrief`) combining baseline candidate profiles with sanitized recent multi-turn chat history to infer primary target angles, adjacent angles, and ambiguous acronym readings.
  - Grounded Account Manager pick notes (`whyPicked` <= 320 chars) providing transparent curation provenance with attribution verification against verified chat turns.
  - Direct and adjacent blend balance enforcement with donor promotion.
  - Pure 72-hour rolling window above the fold with two-tier cursor pagination ("See more") through older archived and overflow articles.
  - 7-day rolling canonical URL deduplication across both primary and overflow items.
  - 1-click "Discuss with Atlas" split-screen dock initiating conversation turns with article context in under 2 seconds.
  - Conversational mid-day digest refresh tool (`refresh_daily_digest`) with a 5/day cap and silent background prepend revalidation.
  - Delimiter isolation wrapping all untrusted web titles, snippets, and excerpts in `<UNTRUSTED_EXTERNAL_WEB_CONTENT>` and `<untrusted_external_content>`.

- **OpenCode Go Completion Runtime**:
  - All conversational, structured-extraction, job-scoring, tailoring, Application Simulator, and Market Pulse synthesis requests now execute through the subscription-backed OpenCode Go OpenAI-compatible gateway, eliminating Google free-tier daily quota exhaustion during multi-turn interviews and batch sweeps.
  - Two-tier automatic failover (`OPENCODE_PRIMARY_MODEL` → `OPENCODE_FALLBACK_MODEL`) with 200ms reset backoff; when both tiers fail, the user receives a clear completion-runtime error instead of a silent provider switch.
  - Session correlation via `x-opencode-session` (`ses_<threadId>` / `ses_bg_<candidateId>`) and a custom `User-Agent`, preserving multi-turn prompt-cache affinity; streaming and structured JSON output are both supported, with markdown fences stripped before parsing.
  - `[LLM Telemetry]` allowance-usage logging (provider, model, session, latency, cached vs. uncached tokens, rate-limit headers) with secret keys never logged.
  - Resilient structured-output factory for LangGraph nodes using function-calling schema binding with a content-JSON fallback parser.
- **Local-First PDF Resume Extraction**:
  - Deterministic in-memory PDF text extraction (`pdf-parse`) completing in under 1 second with zero AI calls.
  - Scanned, image-only, empty, or below-threshold PDFs resolve to a `PENDING` manual-entry profile with an actionable warning; uploads never fail with a 5xx.
- **Funded Google Search Grounding**:
  - Google Search Grounding remains the fallback behind Exa, funded by a dedicated `GEMINI_GROUNDING_API_KEY` on a separate account. A revisit note documents the conditions for retiring it when Exa earns full trust.

### Changed
- **Thread-Scoped Workflow State**: the workflow provider now carries only the thread id and its reset; job-feed, drag/drop, assessment, resume-generation, and application-prep state were removed from the context.
- **Environment-Driven Model Configuration**:
  - Provider credentials, OpenCode endpoints/models, the grounding model, and the readable-text threshold resolve from environment variables (`LLM_PROVIDER`, `OPENCODE_*`, `GEMINI_GROUNDING_*`, `RESUME_MIN_TEXT_CHARS`); swapping models requires zero code changes.
  - `RESUME_OCR_MIN_CHARS` is now a one-release alias for `RESUME_MIN_TEXT_CHARS`.
  - The model catalog exposed by `GET /api/models` is derived from server configuration instead of a live Google model-list call.
  - Cloud Build deploys set the completion provider and model defaults via `--update-env-vars`; permanent model changes require updating the deploy manifests.
- **PDF-Only Resume Uploads**: `.docx` support removed across server validation and client file pickers; plain-text fixtures retained for tests.
- **Governance Alignment**: `AGENTS.md` now states that OpenCode Go is the sole completion runtime, Gemini is retained exclusively for Google Search Grounding as Exa's fallback, and scanned PDFs resolve to `PENDING`.
- Bumped project version to `1.3.0` in `package.json` and `package-lock.json`.

### Removed
- **Legacy Market Intelligence Dashboard**: removed the dedicated `Market Intel` view and its signals curation surface — briefing card, dismiss / save-to-prep, FTUE banner, custom-investigation composer, pre-interview prompt station, the ambient market-signal sweep and telemetry that fed them, and the Cloud Scheduler job that triggered it. Market research is once again a back-office task behind Atlas chat, with the read-only raw-source feed to follow ([ADR 009](./docs/adr/009-restore-account-manager-model.md)).
- **In-Chat Link Distillation**: removed `distill_article_or_url` and its takeaway synthesis ("tactical advice for interview positioning"). Retrieving a source's raw content returns in the market radar feature without a synthesis step.
- **Orphaned LLM Job Scorer**: removed `scoringEngine.ts` and its batched prompt, which had no production caller. Job scoring and assessment remain on Jev.
- **Dead Code and the Legacy Workflow Pipeline**: removed roughly 7,300 lines with no runtime consumer — the recruiter→writer→applier graph, `WorkflowService`, `/api/workflow/*`, `/api/chat/resume`, `/api/market-intel/distill`, an in-process market-pulse scheduler that production never started, an unused agent-runner factory, 22 unreachable components (including the dossier drawer superseded by the dedicated market-intel view), and five workflow hooks that fed a 45-field context read in three places.
- **Gemini Completion Fallbacks**: the cross-provider Gemini backup tiers, the `geminiBackup*` provider configuration, and the multimodal inline-data forced route.
- **Scanned-PDF OCR**: the Gemini multimodal OCR path (`extractResumeWithGemini`) and the `gemini-ocr` extraction method.
- **`GEMINI_API_KEY`**: removed from runtime validation, deployment manifests, and the secret inventory. `GEMINI_PRIMARY_MODEL` / `GEMINI_FALLBACK_MODEL` are optional legacy/test-harness settings.

### Fixed
- **Onboarding Dead End**: the onboarding modal offered no exit on its first two steps. A "Skip for now" affordance now appears on `welcome` and `intent`, initialising an empty thread before closing so chat stays usable.
- **Repeated Turns Dropped from Long-Term Memory**: the onboarding message id was derived from `md5(message text)`, which doubles as the `extracted_messages` dedupe key. Two separate turns with identical text ("yes", "$180k") collided and the second was silently dropped from Mem0. The id is now per-turn, while `/stream` retries still dedupe because the id is persisted on the message.
- **Transient LLM Failure Failover**: transient errors (`500`/`502`/`504`) fail over to the next OpenCode tier within 200ms; tool-execution errors still retry the same tier.
- **Provider-Neutral Quota Errors**: quota exhaustion now names the completion runtime and model instead of reporting a Gemini-specific error on an OpenCode tier.
- **Defensive Schema Parsing & Null Turn Tolerance**: handled `null` and undefined `chatTurnIndex` safely in digest curation and parsed LLM picks element-by-element so individual malformed items do not discard valid curated articles.
- **Server-Side Digest Article Verification**: resolved `articleContext` directly from candidate persisted editions on chat turns, rejecting forged or non-existent articles and overwriting client payloads with canonical server fields.
- **Turn-Scoped Article Context Consumption**: cleared active article context from agent state after discussion to prevent sticky instructions from leaking into subsequent turns.
- **Distributed Digest Generation Lock**: extended lease lock TTL to 180s to prevent concurrent duplicate generation during multi-tier retrieval.
- **Realtime Digest Refresh Notification**: gated digest feed refresh on a verified per-turn `digest_refreshed` state flag emitted via SSE when mid-day refresh tool execution finishes.

### Security
- **Fail-Loud Grounding Credentials**: grounding resolves only `GEMINI_GROUNDING_API_KEY`; missing keys raise a clear configuration error, and test-mode mocks are the only placeholders.
- **Telemetry Secret Hygiene**: LLM telemetry and resume-extraction logs record only model names, session identifiers, token counts, and filtered rate-limit headers — never API keys.
- **Client Override Allowlist**: workflow requests can no longer inject provider, credential, tool, or schema fields through `llmConfig`.
- **Delimiter Breakout Hardening**: widened untrusted delimiter regex to strip arbitrary whitespace variants, attributes, and sibling fences (`SANITIZED_CHAT_TURNS`, `GROUNDING_RULES`, `DIGEST_BRIEF`).
- **Calendar Rollover Date Validation**: enforced strict round-trip checks on client-supplied local dates to reject non-existent calendar days (e.g. `2026-02-31`).

---

## [1.2.0] - 2026-10-23

### Added
- **Shift-Left Application Simulator**:
  - Pre-persistence screening pipeline executing before Firestore persistence during discovery runs, ensuring 100% of newly farmed listings carry calibrated verdicts (`direct_match`, `adjacent_match`, `stretch`, `mismatch`) and substantive 0–100 scores.
  - Sub-150ms TypeSafe AI Jev (System 1) evaluation evaluating hiring manager defensibility (0–50 pts) and functional depth level (0–50 pts) across 4 universal screening rubrics.
  - Concurrently bounded Gemini 3.8 Flash (System 2, `maxConcurrency = 5`) evaluating qualifying roles (`direct_match`, `adjacent_match`, `stretch`) to synthesize empathetic board placement rationales and actionable tailoring punchlists.
  - Instant-open (`<100ms`) `ApplicationSimulatorDrawer.tsx` featuring a 4-step progress stepper (`1. Hygiene & Dealbreakers`, `2. Role & Depth Scoring`, `3. ATS Keyword Screen`, `4. Tailoring Punchlist`), verdict banner with empathy popover, and interactive application tracking tabs (`Simulation & Fit`, `Application Tracker`, `Job Posting`).
  - On-demand CV re-simulation endpoint (`POST /api/jobs/:identityHash/resimulate`) with live stepper animation and automatic punchlist progress reset.
  - Seamless "✨ Discuss with Atlas" LangGraph chat handoff propagating typed `jobContext` (including `simulation`, `evaluationMode`, and `needsResimulation`).
- **Autonomous Top-of-Funnel Job Farming & Hygiene Gate**:
  - Direct employer ATS adapters (`greenhouseAdapter`, `leverAdapter`, `ashbyAdapter`) harvesting requisitions at zero API cost, with automatic fallback to PII-stripped Google Search Grounding and Exa discovery (`DEFAULT_MAX_QUERIES = 20`).
  - Pre-scoring link reachability and soft-404 guard (`<3000ms` per-link timeout via `checkLinkDisposition`), discarding HTTP 404/410 endpoints and generic career portal redirects before simulator invocation.
  - 30-day freshness enforcement (`isListingFresh`) and cross-lifecycle canonical deduplication (`normalizeReqOrUrl`, `computeCanonicalIdentityHash`) across `PENDING_PRESENTATION`, `PRESENTED`, `DISMISSED`, and `APPLIED` states.
  - Deterministic zero-LLM dealbreaker pre-filtering (`dealbreakerFilter.ts`) validating location, work arrangement, annualized minimum compensation floors (`$15,000/yr` sanity threshold), and company blacklists against `SearchBriefSchema` v2.
- **ATS Keyword Screen & Vulnerability Diagnosis**:
  - Quantitative screening risk assessment using Jev's `ats_keyword_vulnerability` (`noul`), extracting exact `missingKeywords` and candidate-grounded `analogousBridges`.
  - Verbatim ATS Truth Guardrail notice rendered across all UI and agent paths: *"Each is on the CV only if it is true of your work; where it is, name it on the line that shows it, because a screen searches the exact word."*
- **Interactive Tailoring Punchlist & Atomic Persistence**:
  - Generates $\ge 2$ actionable punchlist cards with pre-drafted headline/summary rewrites grounded strictly in verified candidate facts (`verifiedSkills`, `verifiedExperience`).
  - Partial Firestore persistence via atomic transaction (`PATCH /api/jobs/:identityHash/punchlist`), mutating `simulationProgress.completedPunchlistIds` without mutating immutable `simulation` payloads.
  - Read-time normalization (`normalizeJobListing`) returning `simulation: undefined` and `needsResimulation: true` for legacy unsimulated records.
- **Quota Exhaustion Fast-Fail & Silent Badge Sync**:
  - Upstream 429 quota exhaustion fast-fail in `llm.ts`: immediately switches to configured fallback models or throws `Gemini API Quota Exhausted` on `retryDelay > 15s` without burning 5 redundant retries.
  - Silent background badge synchronization (`UpdateJobOptions { silent?: boolean }`) in `useJobPipeline.ts` and `JobsView.tsx`, suppressing disruptive error toasts during automatic unread badge clear (`{ isUnread: false }`) while preserving user-initiated note/stage alerts.
- **Playwright E2E Simulator Test Suite**:
  - Comprehensive end-to-end suite (`e2e/artemisSimulator.spec.ts`) validating Kanban verdict pills, `<100ms` drawer expansion, stepper progress, punchlist checkbox persistence across page reload, and chat handoff.

### Changed
- **Kanban Board Presentation & Honesty Layer**:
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
- **Complete Deprecation of Legacy `scoringDetails`**:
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
- **Infrastructure & Quality Gates**:
  - Fortified GitHub Actions CI/CD with production build checks, health probe validation, Gitleaks secret scanning, and 80% test coverage enforcement.
  - Added weekly market intelligence sweep Cloud Scheduler resource and runbook documentation.
- **UI & UX Enhancements**:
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
- **Autonomous Market Intelligence Workspace**:
  - Dedicated top-level navigation view (`MarketIntelView.tsx`) acting as an executive market war room, cleanly decoupled from the job pipeline (ADR-008).
  - **Three In-Place Autonomous Tiers**:
    - *Section 1 (Ambient Signals)*: Displays verified employer and industry developments strictly anchored to target companies (weekly) and curated topics (monthly) in a responsive 3-column card grid (`≤5` items) with in-canvas pulsing sweep progress.
    - *Section 2 (Custom Deep-Dive Investigation)*: On-demand search input with archetype quick-launch pills, synthesizing structured 4-part interview playbooks rendered directly in-place (`section2-investigation-result`).
    - *Section 3 (Pre-Interview Tactical Cheat Sheets)*: Contextual dossier shelf featuring an inline prompt station ("Who is your next call with?") with company target quick-select pills.
  - **4-Part Structured Interview Playbooks**: Every compiled dossier structures findings into *Industry Standard*, *Modern Edge*, *Dated Habits / Traps*, and an actionable *Candidate Positioning Playbook* with source citations and 5-star rating telemetry.
  - **In-Chat Link & Article Distillation**: Single-pass full-document ingestion via Gemini 1M+ context (`distillationService.ts`), stripping HTML noise and isolating content within `<UNTRUSTED_EXTERNAL_WEB_CONTENT>` tags to extract 2–5 candidate takeaways with 422 paywall fallbacks.
  - **Market Intelligence First-Time Hero Banner**: Ambient 3-pillar interactive guide (Signals, Missions, Playbooks) with sample prompts, persistent `localStorage` dismissal, and unobtrusive restore toggle.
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
- **Telemetry Document Path**: Fixed Firestore 4-segment DocumentReference path for telemetry feedback writes (`user_profiles/{uid}/market_telemetry/dossier_{dossierId}`).

### Security
- **Untrusted Web Content Sanitization**: Hardened web extraction via Readability/Cheerio with tag stripping, structural delimiter isolation, and strict Zod schema parsing.
- **Passive Container Boot Invariant ($0 Spend)**: Cloud Run container cold-starts strictly perform zero outbound search queries (`ENABLE_IN_PROCESS_SCHEDULER=false` by default).

---

## [0.9.0] - 2026-08-29

### Added
- **Visual Kanban Job Tracker**: Interactive 5-stage career pipeline (`inbox`, `saved`, `applied`, `interviewing`, `offer`, `archived`) in `JobsView.tsx` with <50ms optimistic state updates and automatic rollback on network failure.
- **Multi-Candidate Autonomous Sweep**: Nightly cloud scheduler sweep scanning across all active candidate accounts, executing bounded Gemini 3.8/3.7 discovery scans with cross-candidate deduplication.
- **Job Fit Inspection Drawer**: Multi-tab slide-out drawer featuring circular overall match gauges, 5-dimension scoring breakdown with Gemini rationales, editable checklist items, interview round trackers, private notes, and ATS job description markdown formatting.
- **Chat Copilot Consultation**: Direct *"Discuss with Atlas"* action from cards or drawer, docking focus mode and priming a live chat consultation with typed `jobContext` (title, company, match score, rationales, salary, requirements).
- **Closed-Loop Dealbreaker Training**: 7 preset reason chips and nuance notes on role dismissal/archival, writing negative constraints directly into the candidate's `SearchBrief` and syncing semantic memories with Mem0 SaaS.
- **Collapsible Navigation Sidebar**: Accessible toggle to collapse the navigation sidebar from 260px to a 64px icon rail with hover tooltips and dot notification badges, reclaiming ~196px of horizontal real estate.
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
- **Autonomous Job Discovery Engine**: Daily scheduled background job finder agent and on-demand discovery endpoint (`POST /api/jobs/discover`).
- **Dual-Channel Discovery**: Unauthenticated ATS adapters (Greenhouse, Lever, Ashby) with Google Search Grounding fallback.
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
- **Search Brief 1:1 Narrative Engine**: Human-grade prose generation with stored narratives and bounded single-section regeneration on chat deltas.
- **Fit Calibration Bullets**: Structured calibration rules with strict source-hash degradation guards.
- **Azure Minimalist UI**: System styling alignment and markdown serialization updates.
- **Streaming Recovery**: Auto-resume stream on unfinished turns and synthesis fallback handling.

---

## [0.1.0] - 2026-08-11

### Added
- **Account Partner Baseline**: Initial LangGraph workflow for candidate career intake and conversational profiling.
- **Component Foundation**: React 19, Vite, Tailwind CSS, Lucide icons, and ChatInterface foundation.
