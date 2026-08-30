# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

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
