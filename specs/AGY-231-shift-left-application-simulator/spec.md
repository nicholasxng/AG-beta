# Feature Specification: AGY-231 — Shift-Left Application Simulator & Top-of-Funnel Job Farming (Jev + Artemis)

**Feature Branch**: `AGY-232-jev-resume-matching`  
**JIRA Epic**: [`AGY-231`](https://nicholas-ng.atlassian.net/browse/AGY-231)  
**Created**: 2026-10-07  
**Updated**: 2026-10-16  
**Status**: Ready for Plan  

**Input**: User description: "refactor the job to resume matching system using jev to extract the most important elements of the job description that are discovered... run this simulator on every job search, almost kind of a shift left for the agent... inspired by Jack & Jill's ATS simulator with calibrated verdicts (Stretch/Match), board placement rationale, ATS keyword screen alerts, and actionable tailoring checklists... bring forward top-of-the-funnel job farming to harvest and ingest opportunities."

---

## 1. Executive Summary & Full-Funnel Architecture

This specification formalizes the complete end-to-end recruitment pipeline in Atlas, bringing together **Top-of-Funnel Job Farming & Harvesting** with an active **Shift-Left Application Simulator**.

Instead of a passive search scraper that dumps raw unverified links onto a board, Atlas executes an autonomous 4-stage pipeline:

```mermaid
flowchart TD
    subgraph Stage1["Stage 1: Top-of-Funnel Job Farming & Ingestion"]
        direction TB
        F1["Direct Employer ATS Harvesting
(Greenhouse, Lever, Ashby for Target Orgs)"]
        F2["Search-Grounded Discovery
(Google Search Grounding & Exa)"]
        F1 & F2 --> Ingest["Raw Candidate Ingestion Stream"]
    end

    subgraph Stage2["Stage 2: Deterministic Pre-Filtering & Hygiene Gate"]
        direction TB
        Ingest --> Gate1["30-Day Freshness Filter & Live Link Disposition Check"]
        Gate1 --> Gate2["Cross-Lifecycle Canonical Deduplication (Pending, Presented, Dismissed, Applied)"]
        Gate2 --> Gate3["Deterministic Zero-LLM Dealbreaker Filter (Location, Comp Floor, Blacklists)"]
    end

    subgraph Stage3["Stage 3: Shift-Left Application Simulator"]
        direction TB
        Gate3 --> Jev["TypeSafe AI Jev Fast Screening (<150ms p50 / <300ms p95)
- Calibrated Hiring Verdict (Direct, Adjacent, Stretch, Mismatch)
- Functional Depth Level (0-4) & Substantive 0-100 Score
- ATS Keyword Screen Vulnerability (Noul) & Gap Classification"]
        Jev -- "Direct / Adjacent / Stretch" --> Tailor["System 2 Generative Tailoring (gemini-3.8-flash)
- maxConcurrency = 5, <3000ms p95 batch
- Board Placement Rationale ('Why this is on your board')
- Specific ATS screen keyword alerts ('Searches for exact word')
- Interactive Tailoring Punchlist with pre-drafted rewrites (0/N Done)"]
        Jev -- "Mismatch (Skip System 2)" --> DB
    end

    subgraph Stage4["Stage 4: Artemis Presentation & HITL Action"]
        direction TB
        Tailor --> DB[("Firestore Persistence
user_profiles/{uid}/job_listings/{hash}")]
        DB --> Board["Artemis Kanban Cards (Verdict Pill, Level/Loc/Comp, Rationale)"]
        DB --> Drawer["Application Simulator Drawer (<100ms render, 0/N Punchlist)"]
        Drawer --> Chat["'✨ Discuss with Atlas' -> LangGraph HITL Workflow"]
    end
```

---

## 2. User Scenarios & Acceptance Criteria _(mandatory)_

### User Story 1 - Autonomous Top-of-Funnel Job Farming & Harvesting (Priority: P1)

As a candidate utilizing Atlas as my autonomous career agent, I want the system to continuously farm and harvest fresh job opportunities across direct employer ATS portals and search-grounded discovery using my Search Brief, target companies, and career memories, so that a rich, verified top-of-the-funnel pipeline is established without requiring manual job board searches.

**Why this priority**: Top of the funnel is the fuel for the entire engine. Without robust, multi-channel farming and hygiene filtering, downstream matching has nothing high-signal to evaluate.

**Independent Test**: Can be tested by triggering an autonomous discovery run for a candidate profile; verifies that Direct ATS adapters (Greenhouse, Lever, Ashby) and Search Grounding query the web within query budgets, harvest raw listings, enforce 30-day freshness, discard dead links (404/410), deduplicate against historical records, and filter out dealbreaker violations.

**Acceptance Scenarios**:
1. **Given** an active candidate profile with target organizations specified in their Search Brief, **When** the farming cycle initiates, **Then** the agent harvests direct open requisitions from employer ATS portals (Greenhouse, Lever, Ashby) with zero API costs.
2. **Given** candidate role criteria (target titles, technical disciplines, locations, remote arrangements), **When** broad market discovery runs, **Then** the agent queries search-grounded providers (Google Search Grounding, Exa) using PII-stripped queries within bounded budgets (`DEFAULT_MAX_QUERIES = 20`).
3. **Given** harvested job postings, **When** passed through the hygiene gate, **Then** postings older than 30 days are rejected, dead URLs (404/410) are discarded, and canonical identity hashing rejects previously returned, applied, or dismissed jobs.
4. **Given** farmed postings meeting hygiene standards, **When** evaluated against candidate dealbreakers, **Then** deterministic zero-LLM rules filter out hard disqualifiers (e.g. location mismatch, minimum compensation floor) before passing the surviving candidates into the Application Simulator.

---

### User Story 2 - Shift-Left Application Simulation During Discovery (Priority: P1)

As a job seeker using Atlas, when autonomous discovery runs, I want the agent to simulate the recruiter screening and ATS evaluation pipeline on every surviving farmed job posting at search time using TypeSafe Jev and my verified profile memories, so that when I open Artemis every listing is pre-screened with an honest calibrated verdict and board placement rationale without waiting for slow loading spinners.

**Why this priority**: Core value of the shift-left architecture. Eliminates the 8–15s per-card loading friction seen in other tools and ensures every role on the board arrives pre-triaged with transparent recruiting context.

**Independent Test**: Can be tested by running `jobFinderRunner` against candidate listings; verifies that 100% of persisted jobs in Firestore contain a pre-computed `simulation` payload with a calibrated verdict (`Direct Match`, `Adjacent`, `Stretch`, `Mismatch`) and board placement rationale.

**Acceptance Scenarios**:
1. **Given** farmed listings that pass dealbreaker filters, **When** the pipeline reaches the evaluation stage, **Then** the agent screens each listing via TypeSafe Jev (<150ms p50 / <300ms p95, <1500ms hard timeout per role), determines the calibrated verdict tier, and persists the full simulation payload directly to Firestore.
2. **Given** a listing where the candidate's career preferences and profile match the employer but their current CV lacks explicit track record or keywords for that role, **When** simulated, **Then** the agent tags it as **`Stretch`**, generates the empathetic board placement rationale (*"Put on your board because your profile fits, but your current CV does not make a strong case for this role"*), and saves it to the board.
3. **Given** a listing in an unrelated discipline with an unbridgeable deficit, **When** simulated, **Then** the agent classifies it as **`High Risk / Mismatch`** (`indefensible_mismatch` or substantive score `< 45/100`), skips System 2 tailoring (`tailoringPunchlist: []`), and marks it for triage or low-match filtering.

---

### User Story 3 - ATS Keyword Screen Reality Check & Vulnerability Diagnosis (Priority: P2)

As a candidate preparing my application, I want the simulator to diagnose ATS keyword screen vulnerabilities, identifying the exact tools, credentials, or methodologies the recruiter screen will search for that my current CV does not mention, so that I can add them to my resume where true and avoid getting screened out by automated parsers.

**Why this priority**: Traditional ATS filters and initial recruiters search for explicit words. Highlighting the exact missing terms protects strong candidates from automated rejection.

**Independent Test**: Can be tested with a candidate experienced in a domain whose resume omits specific keywords required by a job (e.g. GPU/firmware architecture, Epic EHR, or 480V switchgear); verifies that Jev's ATS vulnerability primitive (`noul`) flags the screening risk and outputs the exact missing keyword list with placement guidance.

**Acceptance Scenarios**:
1. **Given** a job description demanding specific technical or operational skills not explicitly mentioned in the candidate's CV, **When** the simulation evaluates the listing, **Then** the simulator flags high ATS keyword vulnerability and lists the exact missing screening terms.
2. **Given** an ATS keyword diagnosis card, **When** displayed to the user, **Then** it includes the strict guardrail notice: *"Each is on the CV only if it is true of your work; where it is, name it on the line that shows it, because a screen searches the exact word."*
3. **Given** a candidate with analogous competencies (e.g. Go/Kafka applying to Java/Flink), **When** diagnosed, **Then** the simulator marks the transfer as an analogous bridge and explicitly advises highlighting the equivalent distributed streaming experience.

---

### User Story 4 - Interactive Tailored Application Punchlist (`0/N marked done`) (Priority: P3)

As an applicant preparing to apply for a discovered role, I want an interactive tailoring punchlist with checkable action cards and pre-drafted headline/summary rewrites grounded in my real verified career history, so that I can systematically tune my application materials and track my progress (`0/N marked done`) before submission.

**Why this priority**: Bridges the gap between critique and action. Instead of passive feedback, provides concrete, pre-drafted text and an interactive checklist the candidate can complete.

**Independent Test**: Can be tested by opening the simulator drawer for a role with detected gaps; verifies that 2 or more checkable action cards are rendered, pre-drafted rewrite snippets only cite real facts from the candidate's profile/memories, and checking off items updates the `0/N marked done` counter and persists the progress to Firestore.

**Acceptance Scenarios**:
1. **Given** a simulated job in the Artemis simulator drawer, **When** viewed, **Then** the candidate sees an actionable checklist of tailoring cards with interactive checkboxes and an aggregate progress indicator (`0/N marked done`).
2. **Given** a card recommending a tailored headline or executive summary, **When** expanded, **Then** it displays pre-drafted copy synthesizing the candidate's actual verified companies, scale metrics, and achievements (e.g. "Oversaw 160-cabinet hardware deployment... saving $2M while doubling compute...") with a 1-click copy button.
3. **Given** an applicant checking off tailoring items, **When** clicked, **Then** the completed state is toggled reactively and persisted to Firestore under `simulationProgress` for that job listing.

---

### User Story 5 - Redesigned Artemis Kanban Cards & Application Simulator Drawer (Priority: P4)

As a candidate reviewing jobs in Artemis, I want redesigned Kanban cards displaying the calibrated verdict pill (`Direct Match`, `Adjacent`, `Stretch`), company branding, and one-line rationale at a glance, and clicking into a card to open an interactive slide-out **Application Simulator Drawer** with the 4-step progress stepper, verdict empathy popover, ATS warnings, punchlist, and 1-click handoff to Atlas chat or ATS application.

**Why this priority**: The primary UI interface. Brings the simulator to life while honoring the Azure Minimalist design system (`DESIGN.md`) and re-using existing Kanban components.

**Independent Test**: Can be tested by loading the Artemis Kanban board in Vite/Playwright; verifies that cards render with clean verdict pills, clicking any card slides out the Application Simulator Drawer in <100ms without loading spinners, and the "✨ Discuss with Atlas in Chat" CTA routes cleanly to the LangGraph chat interface.

**Acceptance Scenarios**:
1. **Given** the Artemis Kanban board, **When** loaded, **Then** cards render clean company avatars, titles, location/comp triads, and the calibrated verdict pill (`Stretch` in amber/peach, `Adjacent` in blue, `Direct Match` in emerald, `Mismatch` in neutral slate) with zero visual clutter.
2. **Given** a candidate clicking any job card, **When** clicked, **Then** the slide-out **Application Simulator Drawer** opens immediately, displaying the 4-step simulation progress (1. Hygiene & Dealbreakers $\rightarrow$ 2. Role & Depth Scoring $\rightarrow$ 3. ATS Keyword Screen $\rightarrow$ 4. Tailoring Punchlist), the verdict banner with empathy tooltip, the ATS keyword warning card, and the interactive punchlist.
3. **Given** a candidate who updated their resume, **When** clicking "Re-simulate with updated CV", **Then** the drawer triggers an on-demand simulation run with live step animations (1. Hygiene & Dealbreakers $\rightarrow$ 2. Role & Depth Scoring $\rightarrow$ 3. ATS Keyword Screen $\rightarrow$ 4. Tailoring Punchlist), overwrites `simulation`, updates `cvVersionHash`, and resets `simulationProgress.completedPunchlistIds` to `[]` so stale checkmarks do not carry over to newly generated cards.
4. **Given** a candidate reviewing a role in the simulator drawer, **When** clicking "✨ Discuss with Atlas in Chat", **Then** Atlas opens the LangGraph chat conversation with the job listing and simulation context pre-loaded.

---

## 3. Edge Cases

- **Discovery Ingestion with Thin Job Postings**: When a farmed job ad contains minimal text (<200 words), Jev evaluates based on title, company, and seniority level, flagging the simulation confidence as `partial` without failing the pipeline.
- **Exhausted Direct ATS Feeds**: When target company ATS endpoints return zero active requisitions for a candidate's discipline, the runner gracefully falls back to search-grounded discovery without breaking the run.
- **Candidate Profile Lacking Uploaded Resume**: When a new user has set search preferences but not uploaded a resume PDF, the simulator marks the state as `Resume Needed`, uses search profile memories for provisional verdict tiering, and surfaces an "Upload CV to Simulate" CTA in the drawer.
- **Omitted Salary or Compensation**: When an employer omits published compensation, the simulator marks compensation as an unverified informational field ("Unlisted") and does not penalize or distort the substantive competency verdict.
- **Concurrent Search Runs & Lease Locks**: Discovery runs respect existing lease locks (`acquireLeaseLock`), ensuring two simultaneous runs cannot overwrite or duplicate simulation states for the same candidate.
- **Network / Jev Timeout During Discovery**: If TypeSafe AI Jev times out (>1500ms), the runner falls back to heuristic keyword evaluation, logs the diagnostic error, and flags the listing for on-demand re-simulation when opened.

---

## 4. Requirements _(mandatory)_

### Functional Requirements

- **FR-001**: System MUST farm job opportunities through multi-channel ingestion, querying direct employer ATS portals (Greenhouse, Lever, Ashby) for target organizations and search-grounded discovery (Google Search Grounding, Exa) bounded by candidate Search Brief parameters.
- **FR-002**: System MUST enforce a 30-day freshness window and reachability link verification on farmed candidates enforcing a <3000ms per-link timeout, rejecting expired posts, hard HTTP errors (404/410), and soft-404 redirects where a job requisition URL redirects (301/302) to a generic root careers landing page.
- **FR-003**: System MUST perform cross-lifecycle deduplication against historical candidate records across all lifecycle states (`PENDING`, `PRESENTED`, `DISMISSED`, `APPLIED`) using canonical identity hashing.
- **FR-004**: System MUST execute zero-LLM deterministic dealbreaker filtering (location, work arrangement, minimum comp floor, blacklists) on farmed listings prior to passing them into the Jev System 1 screening stage. Under `SearchBriefSchema` v2 (`src/shared/types.ts`), work arrangement requirements are represented via typed `SearchBriefSignal[]` arrays rather than separate boolean schema fields (specifically: `location.mustHave` and `location.exclusions`); minimum compensation floors (`compensation.minimum.value`) and published listing salaries (`year`, `month`, `hour`) MUST be normalized to annualized amounts (`>= $15,000/yr`, `2080 hrs/yr`) while ignoring non-compensation numeric phrases (e.g., `"2 years experience"`). Visa sponsorship filtering is intentionally deferred: it is out of scope for the current candidate profile, is not implemented, and MUST be designed before the product supports candidates who require sponsorship.
- **FR-005**: System MUST execute the Application Simulator on every farmed job listing surviving dealbreaker filtering during the search discovery pipeline (`jobFinderRunner`) prior to persisting the listing to Firestore (Shift-Left architecture).
- **FR-006**: System MUST evaluate discovered listings using TypeSafe AI Jev System 1 Decision Rubrics within a standardized latency of <150ms p50 / <300ms p95 (<1500ms hard timeout) per listing. System 2 generative tailoring (gemini-3.8-flash) MUST execute with bounded parallel execution (maxConcurrency = 5 via Promise.allSettled) and finish within <3000ms p95 per batch.
- **FR-007**: System MUST classify each job into one of four calibrated hiring committee verdict tiers (`direct_match`, `adjacent_match`, `stretch`, or `mismatch`) derived from Jev's `hiring_manager_defensibility` and substantive composite score (`direct_match`: `exceptional_direct_hire` with score $\ge 75$; `adjacent_match`: `defensible_adjacent_hire` with score $\ge 60$ or `exceptional_direct_hire` with score $60–74$; `stretch`: `moderate_stretch_hire` with functional depth $\ge 2$ / score $\ge 45$, or `defensible_adjacent_hire` with score $45–59$; `mismatch`: `indefensible_mismatch` or score $< 45$).
- **FR-008**: System MUST calculate an underlying substantive composite match score on a normalized 0 to 100 point scale, synthesized strictly from Role Alignment Defensibility (`exceptional_direct_hire` = 50, `defensible_adjacent_hire` = 35, `moderate_stretch_hire` = 20, `indefensible_mismatch` = 0) and Functional Competency Depth ($\text{round}((\text{level} / 4.0) \times 50)$, max 50 pts).
- **FR-009**: System MUST evaluate ATS keyword screen vulnerability using Jev's `ats_keyword_vulnerability` noul primitive, identifying specific terms and tools required by the job that the CV omits.
- **FR-010**: System MUST generate an empathetic board placement rationale for every persisted listing explaining why the role was added to the board (e.g. profile preferences fit vs. current CV alignment).
- **FR-011**: System MUST generate an actionable tailoring punchlist containing at least 2 checkable action cards (ATS keyword screen warnings and pre-drafted summary/headline copy) for qualifying listings (`direct_match`, `adjacent_match`, `stretch`). `mismatch` listings MUST skip System 2 punchlist generation and persist `tailoringPunchlist: []`.
- **FR-012**: Pre-drafted resume rewrites and summaries MUST only cite verified achievements, companies, metrics, and technologies from the candidate's actual profile and long-term career memories; hallucinating credentials or experiences is strictly prohibited.
- **FR-013**: System MUST persist the candidate's punchlist completion state in Firestore under `user_profiles/{uid}/job_listings/{hash}.simulationProgress.completedPunchlistIds` so progress persists across sessions. The UI completion state (`0/N marked done`) MUST be derived exclusively by joining `tailoringPunchlist[].id` against `simulationProgress.completedPunchlistIds` to keep the simulation payload immutable.
- **FR-014**: System MUST persist both qualifying listings (`direct_match`, `adjacent_match`, `stretch`) and non-matches (`mismatch`) to Firestore, allowing candidate visibility with transparent simulation explanations. Listings with a `mismatch` verdict are persisted with their System 1 Jev verdict, score, and rationale (`tailoringPunchlist: []`) so candidates have full transparency without incurring System 2 tailoring overhead.
- **FR-015**: System MUST redesign Artemis Kanban cards to display clean company avatars, titles, unified metadata triads (Level · Location · Comp), and calibrated verdict pills (`Direct Match`, `Adjacent`, `Stretch`) following Azure Minimalist standards.
- **FR-016**: System MUST implement the slide-out **Application Simulator Drawer** in Artemis, rendering pre-computed simulations with zero loading lag (<100ms render) and providing an on-demand "Re-simulate with updated CV" capability. The simulator UI MUST explicitly display the 4 stepper stages: (1) Hygiene & Dealbreakers, (2) Role & Depth Scoring, (3) ATS Keyword Screen, and (4) Tailoring Punchlist. On re-simulation, the drawer MUST overwrite `simulation`, update `cvVersionHash`, and reset `simulationProgress.completedPunchlistIds` to `[]`.
- **FR-017**: System MUST provide a seamless 1-click transition from the Application Simulator Drawer into the Atlas LangGraph human-in-the-loop chat workflow ("✨ Discuss with Atlas in Chat").
- **FR-018**: System MUST adhere to all design tokens and accessibility guidelines in `DESIGN.md` (Epilogue typography, high-contrast white surfaces, semantic status colors).

### Architectural Invariants (Review-Derived)

- **INV-001 (Heuristic Fallback Honesty)**: Listings evaluated through heuristic paths (`scoringEngine.ts`) MUST emit `evaluationMode: 'heuristic_fallback'`, `needsResimulation: true`, and an explicit heuristic ATS advisory. Unscreened or batch-scored listings MUST NOT present unearned `full_jev` verification or false `isVulnerable: false` claims.
- **INV-002 (Tech Stack Gap Isolation)**: Missing ATS keywords (`atsScreenDiagnosis.missingKeywords`) represent CV omissions for a specific job ad, NOT candidate preferences. Archive feedback distillation MUST NOT persist external ATS gaps as permanent user exclusions (`provenance: 'user'`). Exclusions are drawn exclusively from verified candidate statements or explicit candidate feedback (`job.backgroundFit?.gaps`).
- **INV-003 (Unsimulated Presentation Honesty)**: Job cards or detail drawers lacking both `backgroundFit` and `simulation` data MUST NOT render zero-percent or placeholder alignment badges ("Moderate alignment (0%)"). The component MUST render `null` or an explicit unsimulated state.
- **INV-004 (Heuristic Functional Depth Omission)**: In heuristic evaluation mode, `functionalDepthLevel` MUST remain `undefined` rather than fabricating an arbitrary depth level (e.g. Level 2). The UI renders points (`{pts} / 50 pts`) and omits the functional depth level badge.
- **INV-005 (Dealbreaker Provenance & Diagnostics)**: Dealbreaker evaluation is an upfront zero-LLM pre-filter gate that drops violating listings before ranking and simulation. Discovery diagnostics and execution records MUST record `dealbreakerCountApplied` for full audit traceability.
- **INV-006 (Rate-Limit Backoff Cap & Quota Fast-Fail)**: Standard LLM rate limits (`delaySec <= 15s`) MUST buffer by 1s and cap backoff at 10s max. When upstream requests `retryDelay > 15s` and no untried fallback model remains, the system MUST immediately fast-fail with `Gemini API Quota Exhausted` on attempt 1 without sleeping or retrying.

---

### Key Entities & Data Schema

```typescript
export type PresentationStatus =
  | 'PENDING_PRESENTATION'
  | 'PRESENTED'
  | 'DISMISSED'
  | 'APPLIED';

export type LifecycleState = PresentationStatus;

export type SimulationEvaluationMode =
  | 'full_jev'
  | 'partial_thin_jd'
  | 'provisional_no_resume'
  | 'heuristic_fallback';

export interface ApplicationSimulation {
  jobId: string;
  verdict: 'direct_match' | 'adjacent_match' | 'stretch' | 'mismatch';
  evaluationMode: SimulationEvaluationMode;
  needsResimulation: boolean;
  substantiveScore: number; // 0–100 composite
  functionalDepthLevel: 0 | 1 | 2 | 3 | 4;
  verdictRationale: string;
  boardPlacementReason: string;
  dimensionalBreakdown: {
    roleAlignmentPoints: number; // Max 50
    functionalDepthPoints: number; // Max 50
    locationStatus: 'pass' | 'fail' | 'neutral';
    compensationStatus: 'pass' | 'fail' | 'neutral';
  };
  atsScreenDiagnosis: {
    isVulnerable: boolean;
    missingKeywords: string[];
    analogousBridges?: string[];
    guidance: string;
  };
  tailoringPunchlist: Array<{
    id: string;
    stepNumber: number;
    title: string;
    description: string;
    suggestedContent?: string;
  }>;
  cvVersionHash?: string; // Tracks which resume version was simulated
  simulatedAt: string;
  simulationVersion: string;
}

export interface DiscoveredJobListing {
  identityHash: string;
  candidateId: string;
  presentationStatus: PresentationStatus;
  company: string;
  title: string;
  normalizedTitle: string;
  level: string;
  applicationUrl: string;
  canonicalUrl?: string;
  reqId?: string;
  source: {
    type: 'DIRECT_ATS' | 'SEARCH_GROUNDED' | 'EXA';
    atsProvider?: 'greenhouse' | 'lever' | 'ashby';
    sourcePlatform?: string;
  };
  location: {
    city?: string;
    state?: string;
    country?: string;
    isRemote: boolean;
    arrangement?: 'remote' | 'hybrid' | 'onsite';
  };
  publishedSalary?: {
    raw?: string;
    min?: number;
    max?: number;
    currency?: string;
    period?: 'year' | 'month' | 'hour';
  };
  publishedAt?: string | null;
  sourceModifiedAt?: string | null;
  retrievedAt: string;
  verifiedAt: string;
  descriptionText: string;

  // Pre-computed shift-left simulation
  simulation: ApplicationSimulation;
  simulationProgress?: {
    completedPunchlistIds: string[];
    updatedAt: string;
  };
}
```

---

## 5. Success Criteria _(mandatory)_

### Measurable Outcomes

- **SC-001**: Autonomous multi-channel job farming successfully harvests candidate opportunities across direct employer ATS portals and search-grounded providers within bounded query caps (max 20 queries).
- **SC-002**: 100% of persisted job listings pass reachability verification with a <3000ms per-link timeout and 30-day freshness gates, rejecting hard HTTP errors (404/410) and soft-404 redirects to generic careers root pages.
- **SC-003**: TypeSafe AI Jev System 1 fast screening completes within <150ms p50 / <300ms p95 (<1500ms hard timeout) per listing, and System 2 generative tailoring completes within <3000ms p95 with maxConcurrency = 5 during search discovery.
- **SC-004**: 100% of discovered job listings stored on the Artemis board contain a pre-computed `ApplicationSimulation` payload at the conclusion of the discovery run.
- **SC-005**: Calibrated hiring committee verdicts accurately match golden test fixtures across diverse professions (Crusoe Staff TPM fixture $\rightarrow$ `stretch`, Nurse Manager fixture $\rightarrow$ `direct_match`, Industrial Trades fixture $\rightarrow$ `adjacent_match`).
- **SC-006**: The Artemis Application Simulator Drawer opens and renders pre-computed simulation data in <100ms with zero loading spinner when clicked from a Kanban card.
- **SC-007**: 100% of tailoring rewrite suggestions cite exclusively verified facts from candidate profile memories with zero hallucinated companies, degrees, or metrics.
- **SC-008**: Interactive punchlist check states persist reactively to Firestore and remain preserved across browser refreshes.
- **SC-009**: Redesigned Kanban cards and simulator drawer achieve 100% visual compliance with the Azure Minimalist design tokens and pass WCAG 2.1 AA accessibility contrast benchmarks.
