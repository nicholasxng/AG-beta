# Feature Specification: Shift-Left Application Simulator & ATS Underwriting (Jev + Artemis)

**Feature Branch**: `015-jev-resume-matching`  
**Created**: 2026-10-07  
**Updated**: 2026-10-07  
**Status**: Ready for Plan  

**Input**: User description: "refactor the job to resume matching system using jev to extract the most important elements of the job description that are discovered... run this simulator on every job search, almost kind of a shift left for the agent... inspired by Jack & Jill's ATS simulator with calibrated verdicts (Stretch/Match), board placement rationale, ATS keyword screen alerts, and actionable tailoring checklists."

---

## 1. Executive Summary & Paradigm Shift

This specification shifts Atlas's candidate evaluation **left** into the autonomous search pipeline. Rather than waiting for a candidate to open a job and click a button to evaluate their fit, the **Job Finder Agent simulates the entire application and recruiter screening process for every job at discovery time**.

By pairing **TypeSafe AI Jev (System 1)** for instantaneous (<150ms) role-agnostic underwriting and ATS vulnerability classification with **Atlas Agent (System 2)** for generative resume tailoring, every listing arriving on Artemis is pre-diagnosed:
1. **Calibrated Hiring Committee Verdicts**: Replaces raw percentages with authentic human verdicts: **`Direct Match`**, **`Adjacent Match`**, **`Stretch`**, or **`High Risk / Mismatch`**.
2. **Honest Board Placement Empathy**: Explicitly explains *why* a role was saved to the board even if the CV is a `Stretch` (*"Placed on your board because your preferences fit, but your current CV does not make a strong case without tailoring"*).
3. **ATS Keyword Screen Reality Check**: Highlights the exact missing keywords or credentials an automated screen searches for that the current CV omits.
4. **Actionable Tailoring Punchlist (`0/N marked done`)**: Provides an interactive, checkable set of actions with pre-drafted summary and bullet rewrites grounded strictly in the candidate's verified career history.

---

## 2. User Scenarios & Acceptance Criteria _(mandatory)_

### User Story 1 - Shift-Left Application Simulation During Job Discovery (Priority: P1)

As a job seeker using Atlas, when autonomous discovery runs, I want the agent to simulate the recruiter screening and ATS evaluation pipeline on every discovered job posting at search time using TypeSafe Jev and my verified profile memories, so that when I open Artemis every listing is pre-underwritten with an honest calibrated verdict and board placement rationale without waiting for slow loading spinners.

**Why this priority**: Core value of the shift-left architecture. Eliminates the 8–15s per-card loading friction seen in other tools and ensures every role on the board arrives pre-triaged with transparent recruiting context.

**Independent Test**: Can be tested by running `jobFinderRunner` against mock or live candidate listings; verifies that 100% of persisted jobs in Firestore contain a pre-computed `simulation` payload with a calibrated verdict (`Direct Match`, `Adjacent`, `Stretch`, `Mismatch`) and board placement rationale.

**Acceptance Scenarios**:
1. **Given** a discovery run identifying new candidate job listings, **When** the search pipeline reaches the evaluation stage, **Then** the agent evaluates each listing through Jev underwriting (<150ms per role), determines the calibrated verdict tier, and persists the full simulation payload directly to Firestore.
2. **Given** a listing where the candidate's career preferences and profile match the employer but their current CV lacks explicit track record or keywords for that role, **When** simulated, **Then** the agent tags it as **`Stretch`**, generates the empathetic board placement rationale (*"Put on your board because your profile fits, but your current CV does not make a strong case for this role"*), and saves it to the board.
3. **Given** a listing in an unrelated discipline with an unbridgeable deficit, **When** simulated, **Then** the agent classifies it as **`High Risk / Mismatch`** (<60/100) and marks it for triage or low-match filtering.

---

### User Story 2 - ATS Keyword Screen Reality Check & Vulnerability Diagnosis (Priority: P2)

As a candidate preparing my application, I want the simulator to diagnose ATS keyword screen vulnerabilities, identifying the exact tools, credentials, or methodologies the recruiter screen will search for that my current CV does not mention, so that I can add them to my resume where true and avoid getting screened out by automated parsers.

**Why this priority**: Traditional ATS filters and initial recruiters search for explicit words. Highlighting the exact missing terms protects strong candidates from automated rejection.

**Independent Test**: Can be tested with a candidate experienced in a domain whose resume omits specific keywords required by a job (e.g. GPU/firmware architecture, Epic EHR, or 480V switchgear); verifies that Jev's ATS vulnerability primitive (`noul`) flags the screening risk and outputs the exact missing keyword list with placement guidance.

**Acceptance Scenarios**:
1. **Given** a job description demanding specific technical or operational skills not explicitly mentioned in the candidate's CV, **When** the simulation evaluates the listing, **Then** the simulator flags high ATS keyword vulnerability and lists the exact missing screening terms.
2. **Given** an ATS keyword diagnosis card, **When** displayed to the user, **Then** it includes the strict guardrail notice: *"Each is on the CV only if it is true of your work; where it is, name it on the line that shows it, because a screen searches the exact word."*
3. **Given** a candidate with analogous competencies (e.g. Go/Kafka applying to Java/Flink), **When** diagnosed, **Then** the simulator marks the transfer as an analogous bridge and explicitly advises highlighting the equivalent distributed streaming experience.

---

### User Story 3 - Interactive Tailored Application Punchlist (`0/N marked done`) (Priority: P3)

As an applicant preparing to apply for a discovered role, I want an interactive tailoring punchlist with checkable action cards and pre-drafted headline/summary rewrites grounded in my real verified career history, so that I can systematically tune my application materials and track my progress (`0/N marked done`) before submission.

**Why this priority**: Bridges the gap between critique and action. Instead of passive feedback, provides concrete, pre-drafted text and an interactive checklist the candidate can complete.

**Independent Test**: Can be tested by opening the simulator drawer for a role with detected gaps; verifies that 2 or more checkable action cards are rendered, pre-drafted rewrite snippets only cite real facts from the candidate's profile/memories, and checking off items updates the `0/N marked done` counter and persists the progress to Firestore.

**Acceptance Scenarios**:
1. **Given** a simulated job in the Artemis simulator drawer, **When** viewed, **Then** the candidate sees an actionable checklist of tailoring cards with interactive checkboxes and an aggregate progress indicator (`0/N marked done`).
2. **Given** a card recommending a tailored headline or executive summary, **When** expanded, **Then** it displays pre-drafted copy synthesizing the candidate's actual verified companies, scale metrics, and achievements (e.g. "Oversaw 160-cabinet hardware deployment... saving $2M while doubling compute...") with a 1-click copy button.
3. **Given** an applicant checking off tailoring items, **When** clicked, **Then** the completed state is toggled reactively and persisted to Firestore under `simulationProgress` for that job listing.

---

### User Story 4 - Redesigned Artemis Kanban Cards & Application Simulator Drawer (Priority: P4)

As a candidate reviewing jobs in Artemis, I want redesigned Kanban cards displaying the calibrated verdict pill (`Direct Match`, `Adjacent`, `Stretch`), company branding, and one-line rationale at a glance, and clicking into a card to open an interactive slide-out **Application Simulator Drawer** with the 4-step progress stepper, verdict empathy popover, ATS warnings, punchlist, and 1-click handoff to Atlas chat or ATS application.

**Why this priority**: The primary UI interface. Brings the simulator to life while honoring the Azure Minimalist design system (`DESIGN.md`) and re-using existing Kanban components.

**Independent Test**: Can be tested by loading the Artemis Kanban board in Vite/Playwright; verifies that cards render with clean verdict pills, clicking any card slides out the Application Simulator Drawer in <100ms without loading spinners, and the "✨ Discuss with Atlas in Chat" CTA routes cleanly to the LangGraph chat interface.

**Acceptance Scenarios**:
1. **Given** the Artemis Kanban board, **When** loaded, **Then** cards render clean company avatars, titles, location/comp triads, and the calibrated verdict pill (`Stretch` in amber/peach, `Adjacent` in indigo, `Direct Match` in emerald) with zero visual clutter.
2. **Given** a candidate clicking any job card, **When** clicked, **Then** the slide-out **Application Simulator Drawer** opens immediately, displaying the 4-step simulation status, the verdict banner with empathy tooltip, the ATS keyword warning card, and the interactive punchlist.
3. **Given** a candidate who updated their resume, **When** clicking "Re-simulate with updated CV", **Then** the drawer triggers an on-demand simulation run with live step animations (1 $\rightarrow$ 2 $\rightarrow$ 3 $\rightarrow$ 4).
4. **Given** a candidate reviewing a role in the simulator drawer, **When** clicking "✨ Discuss with Atlas in Chat", **Then** Atlas opens the LangGraph chat conversation with the job listing and simulation context pre-loaded.

---

## 3. Edge Cases

- **Discovery Ingestion with Thin Job Postings**: When a discovered job ad contains minimal text (<200 words), Jev evaluates based on title, company, and seniority level, flagging the simulation confidence as `partial` without failing the pipeline.
- **Candidate Profile Lacking Uploaded Resume**: When a new user has set search preferences but not uploaded a resume PDF, the simulator marks the state as `Resume Needed`, uses search profile memories for provisional verdict tiering, and surfaces an "Upload CV to Simulate" CTA in the drawer.
- **Omitted Salary or Compensation**: When an employer omits published compensation, the simulator marks compensation as an unverified informational field ("Unlisted") and does not penalize or distort the substantive competency verdict.
- **Concurrent Search Runs & Lease Locks**: Discovery runs respect existing lease locks (`acquireLeaseLock`), ensuring two simultaneous runs cannot overwrite or duplicate simulation states for the same candidate.
- **Network / Jev Timeout During Discovery**: If TypeSafe AI Jev times out (>1500ms), the runner falls back to heuristic keyword evaluation, logs the diagnostic error, and flags the listing for on-demand re-simulation when opened.

---

## 4. Requirements _(mandatory)_

### Functional Requirements

- **FR-001**: System MUST execute the Application Simulator on every discovered job listing during the search discovery pipeline (`jobFinderRunner`) prior to persisting the listing to Firestore (Shift-Left architecture).
- **FR-002**: System MUST evaluate discovered listings using TypeSafe AI Jev System 1 Decision Rubrics within an average latency of <300ms p50 per listing.
- **FR-003**: System MUST classify each job into one of four calibrated hiring committee verdict tiers: `direct_match`, `adjacent_match`, `stretch`, or `mismatch`.
- **FR-004**: System MUST calculate an underlying substantive composite match score on a normalized 0 to 100 point scale, synthesized strictly from Role Alignment Defensibility (max 50 pts) and Functional Competency Depth (max 50 pts).
- **FR-005**: System MUST evaluate ATS keyword screen vulnerability using Jev's `ats_keyword_vulnerability` noul primitive, identifying specific terms and tools required by the job that the CV omits.
- **FR-006**: System MUST generate an empathetic board placement rationale for every persisted listing explaining why the role was added to the board (e.g. profile preferences fit vs. current CV alignment).
- **FR-007**: System MUST generate an actionable tailoring punchlist for each listing containing at least 2 checkable action cards (ATS keyword screen warnings and pre-drafted summary/headline copy).
- **FR-008**: Pre-drafted resume rewrites and summaries MUST only cite verified achievements, companies, metrics, and technologies from the candidate's actual profile and long-term career memories; hallucinating credentials or experiences is strictly prohibited.
- **FR-009**: System MUST persist the candidate's punchlist completion state (`0/N marked done`) in Firestore under `user_profiles/{uid}/job_listings/{hash}.simulationProgress` so progress persists across sessions.
- **FR-010**: System MUST persist both qualifying listings (`direct_match`, `adjacent_match`, `stretch`) and non-matches (`mismatch`) to Firestore, allowing candidate visibility with transparent simulation explanations.
- **FR-011**: System MUST redesign Artemis Kanban cards to display clean company avatars, titles, unified metadata triads (Level · Location · Comp), and calibrated verdict pills (`Direct Match`, `Adjacent`, `Stretch`) following Azure Minimalist standards.
- **FR-012**: System MUST implement the slide-out **Application Simulator Drawer** in Artemis, rendering pre-computed simulations with zero loading lag (<100ms render) and providing an on-demand "Re-simulate" capability.
- **FR-013**: System MUST provide a seamless 1-click transition from the Application Simulator Drawer into the Atlas LangGraph human-in-the-loop chat workflow ("✨ Discuss with Atlas in Chat").
- **FR-014**: System MUST adhere to all design tokens and accessibility guidelines in `DESIGN.md` (Epilogue typography, high-contrast white surfaces, semantic status colors).

---

### Key Entities & Data Schema

```typescript
export interface ApplicationSimulation {
  jobId: string;
  verdict: 'direct_match' | 'adjacent_match' | 'stretch' | 'mismatch';
  substantiveScore: number; // 0–100 composite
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
    guidance: string;
  };
  tailoringPunchlist: Array<{
    id: string;
    stepNumber: number;
    title: string;
    description: string;
    suggestedContent?: string;
    completed: boolean;
  }>;
  simulatedAt: string;
  simulationVersion: string;
}

export interface DiscoveredJobListing {
  // Existing metadata fields
  id: string;
  company: string;
  title: string;
  normalizedTitle: string;
  applicationUrl: string;
  location: { city?: string; state?: string; country?: string; isRemote: boolean };
  publishedSalary?: { raw?: string; min?: number; max?: number; currency?: string };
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

- **SC-001**: TypeSafe AI Jev System 1 underwriting completes within an average latency of <300ms p50 (<1500ms timeout) per listing during search discovery.
- **SC-002**: 100% of discovered job listings stored on the Artemis board contain a pre-computed `ApplicationSimulation` payload at the conclusion of the discovery run.
- **SC-003**: Calibrated hiring committee verdicts accurately match golden test fixtures across diverse professions (Crusoe Staff TPM fixture $\rightarrow$ `stretch`, Nurse Manager fixture $\rightarrow$ `direct_match`, Industrial Trades fixture $\rightarrow$ `adjacent_match`).
- **SC-004**: The Artemis Application Simulator Drawer opens and renders pre-computed simulation data in <100ms with zero loading spinner when clicked from a Kanban card.
- **SC-005**: 100% of tailoring rewrite suggestions cite exclusively verified facts from candidate profile memories with zero hallucinated companies, degrees, or metrics.
- **SC-006**: Interactive punchlist check states persist reactively to Firestore and remain preserved across browser refreshes.
- **SC-007**: Redesigned Kanban cards and simulator drawer achieve 100% visual compliance with the Azure Minimalist design tokens and pass WCAG 2.1 AA accessibility contrast benchmarks.
