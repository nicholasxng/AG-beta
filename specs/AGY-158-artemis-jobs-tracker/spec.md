# Feature Specification: Artemis Job Application Tracker & Pipeline Integration

**Feature Branch**: `009-artemis-jobs-tracker`

**Created**: 2026-08-27 (Updated: 2026-08-27)

**Status**: Ready for Planning

**Input**: User description: "Wire the Artemis job tracker Kanban board (branch 009-artemis-jobs-tracker) from mock data to live Firestore persistence, connect Atlas chat co-pilot with job context injection, and implement archive feedback distillation into SearchBrief dealbreakers and Mem0 memory."

---

## User Scenarios & Testing _(mandatory)_

### User Story 1 - Visual Pipeline Management with Real-Time Persistence (Priority: P1)

As a candidate managing multiple high-priority opportunities, I want an interactive, drag-and-drop Kanban board that visualizes all Artemis-discovered job applications across five distinct stages (Inbox, Saved, Applied, Interviewing, Offer) and immediately persists stage transitions so that I never lose track of where an application stands.

**Why this priority**: Core value delivery of the feature. Without a functional, persistent pipeline, candidates cannot organize their job search and the board remains a static display.

**Independent Test**:
Can be fully tested by loading the Jobs view, dragging or selecting a stage change on a card (e.g. from "Inbox" to "Saved"), refreshing the browser, and verifying that the card remains in the "Saved" column with state intact in the backend database.

**Acceptance Scenarios**:

1. **Given** a job listing in the "Inbox" column, **When** the candidate moves the job to the "Saved" column via drag-and-drop or stage picker, **Then** the card moves immediately in the UI (optimistic update) and a background call updates the listing's stage to `saved` in Firestore. If the network fails, the card snaps back to its original column and an error toast displays.
2. **Given** an active pipeline of jobs, **When** the candidate refreshes the page or returns in a new session, **Then** all jobs appear in their last saved columns with zero data loss.
3. **Given** a newly discovered job from Artemis, **When** it enters the board, **Then** it surfaces at the **top** of the Inbox column with a visual "NEW" unread indicator and an aging indicator (e.g., "Discovered 2h ago").
4. **Given** a dense Kanban view, **When** the candidate clicks the Focus Mode toggle, **Then** the board expands to full screen across the main workspace, hiding the center chat panel until un-toggled.
5. **Given** a list of jobs across stages, **When** the candidate searches by company or role title or filters by "Remote" or "90%+ Match", **Then** the board reactively filters cards matching the criteria in real time.

---

### User Story 2 - Transparent AI Fit Inspection & Background Comparison (Priority: P1)

As a candidate evaluating a job opportunity, I want a slide-out detail sheet that displays the comprehensive 5-dimension Artemis fit breakdown (Role Alignment, Technical Stack, Location, Compensation, Culture) explicitly comparing my career background against the role requirements, alongside an interactive checklist, interview round scheduler, and private notes.

**Why this priority**: Explains the "why" behind Artemis's recommendations, grounds AI scoring directly in the candidate's actual resume/profile, and replaces fragmented external note-taking tools or spreadsheets.

**Independent Test**:
Can be tested by clicking on any job card to open the slide-out sheet, reviewing the 5 score gauges, candidate background comparison highlights, adding an interview date or note, and verifying that the updates save to the job record.

**Acceptance Scenarios**:

1. **Given** a selected job card, **When** clicked, **Then** a detail drawer slides out from the right displaying the composite match score, 5 individual dimension gauges with quotes/rationales, and a dedicated **Candidate Background vs. Role Fit** section highlighting specific overlaps and gaps between the candidate's career history and the job posting.
2. **Given** the "Application Tracker" tab in the detail drawer, **When** the candidate logs a new interview round (e.g. "Recruiter Screen" on 2026-08-30) or checks off an application task, **Then** the changes persist to the job document.
3. **Given** private notes entered into the candidate notes editor, **When** the candidate edits text and closes the drawer, **Then** the notes are saved without requiring an explicit manual save button.

---

### User Story 3 - Seamless Copilot Consultation with Atlas (Priority: P1)

As a candidate preparing for an application or interview, I want to click "Discuss with Atlas in Chat" from any job card or detail sheet so that the chat opens with the job's title, company, requirements, and match score automatically primed in Atlas's working context without any manual copy-pasting.

**Why this priority**: Unifies the job tracker with the AI career partner. Without this, the tracker is an isolated silo rather than an integrated companion for active candidate execution.

**Independent Test**:
Can be tested by clicking "Discuss with Atlas" on a specific card, verifying the app docks into the chat view, and confirming Atlas acknowledges the company, role, requirements, and candidate fit in its opening response.

**Acceptance Scenarios**:

1. **Given** any job card or open detail drawer, **When** the candidate clicks "Discuss with Atlas", **Then** Focus Mode docks back into split-view, the center chat panel gains focus, and the input/context is populated with the job's reference.
2. **Given** the chat invocation, **When** Atlas receives the turn, **Then** its system prompt receives structured metadata (`jobContext`) containing the role title, company, salary band, fit dimensions, and background match points to provide targeted advice.

---

### User Story 4 - Closed-Loop Dealbreaker Training & Archiving (Priority: P1)

As a candidate reviewing recommendations, I want to archive or dismiss bad-fit jobs with structured reason chips (Location, Comp, Tech Stack, Company, Level, Closed, Culture) and optional freeform nuance so that my feedback directly updates my Search Brief exclusions and long-term memory, ensuring Artemis stops recommending similar roles in future scans.

**Why this priority**: Fundamental search hygiene. Turning dismissals into training data makes the autonomous search agent continuously smarter and eliminates search fatigue.

**Independent Test**:
Can be tested by opening the Archive modal on a job, selecting "Location / In-Office Requirement", confirming with "Archive & Train Agent", and verifying that the job moves to archived status and the reason is recorded in the candidate's Search Brief exclusions.

**Acceptance Scenarios**:

1. **Given** an unwanted job listing, **When** the candidate clicks the Archive button on a card or drawer, **Then** a modal opens displaying 7 preset reason chips and an optional note field.
2. **Given** selected reason chips with "Update Memory" toggled on, **When** the candidate confirms the archive, **Then** the job's stage changes to `archived` (`presentationStatus: 'DISMISSED'`), the board removes the card, and the feedback is appended to the user's `SearchBrief` exclusions and Mem0 memory.
3. **Given** an accidental dismissal or wrong import, **When** the candidate selects "Delete forever instead", **Then** the record is permanently removed from Firestore without biasing recommendation exclusions.

---

### Edge Cases

- **Network Interruption during Drag & Drop (Optimistic Rollback)**: If a stage update fails due to a network drop or server error, the UI immediately reverts the card to its previous column and displays an error toast.
- **Missing / Unspecified Salary in Job Post**: When an ATS posting does not provide explicit compensation, the composite score gracefully renormalizes weights without breaking UI gauges, displaying "Competitive / Not Published".
- **Empty or Duplicate Dismissal Nuance**: If a candidate archives a job with only preset chips and no custom text note, the system processes the structured chips into exclusions without throwing a validation error.
- **Expired External ATS Links**: When an ATS posting link is 404 or closed, clicking "Apply on ATS" opens the URL safely in a new tab without crashing the application.

---

## Validated Mock UI Inventory (All Components & CTAs Preserved)

Every button, CTA, and interaction element built and validated in the prototype on branch `009-artemis-jobs-tracker` is a mandatory requirement:

### 1. Board Header & Filter Controls ([`JobsView.tsx`](file:///Users/nicholasng/Documents/Aotearoa/AG-beta/src/client/components/views/JobsView.tsx))
- **`Run Artemis Scan` Action Button**: Includes radar spinner animation during discovery simulation, triggering ingestion and displaying a notification toast.
- **`Focus Mode` Toggle Button**: Switches between split-panel mode and full-screen pipeline view (`Maximize2` / `Minimize2`).
- **`Search Input Field`**: Live instant filtering by role title or company name.
- **`Filter Chips`**:
  - `All` (resets filters)
  - `Remote` (filters for `location.isRemote === true`)
  - `✨ 90%+ Match` (filters for `scoringDetails.compositeScore >= 90`)
  - `Staff / Lead` (filters for staff/lead/principal seniority)

### 2. Kanban Column ([`KanbanColumn.tsx`](file:///Users/nicholasng/Documents/Aotearoa/AG-beta/src/client/components/jobs/KanbanColumn.tsx))
- **Header**: Stage icon (`📥`, `⭐`, `📤`, `💬`, `🎉`), stage name, and badge counter pill.
- **Card Container**: Vertical scrollable stack for cards with empty state fallback.

### 3. Kanban Card ([`KanbanCard.tsx`](file:///Users/nicholasng/Documents/Aotearoa/AG-beta/src/client/components/jobs/KanbanCard.tsx))
- **Monogram Avatar**: Dynamically color-coded avatar based on company name.
- **Title & Company**: High-contrast typography with truncated layout protection.
- **Badges**:
  - Location & Remote badge
  - Seniority Level badge (e.g. `Staff`)
  - ATS Source badge (e.g. `GREENHOUSE`, `LEVER`, `ASHBY`, `SEARCH`)
  - Match Score badge with dynamic color threshold ($\ge 90\%$ emerald, $\ge 80\%$ blue, neutral gray)
  - Unread indicator (subtle visual indicator for unreviewed jobs in Inbox)
  - Aging indicator (e.g. "2h ago" or "3d in stage" to support search momentum)
- **Interactive Card Actions**:
  - `Card Click`: Opens the slide-out `JobDetailDrawer`.
  - `✨ Atlas` Button: Quick CTA to launch chat consultation for this job.
  - `Archive` Icon Button: Opens the `ArchiveJobModal`.
  - `Stage Picker` Dropdown: Direct dropdown to transition to any stage (`→ Saved`, `→ Applied`, etc.).

### 4. Job Detail Drawer ([`JobDetailDrawer.tsx`](file:///Users/nicholasng/Documents/Aotearoa/AG-beta/src/client/components/jobs/JobDetailDrawer.tsx))
- **Header**: Title, company, location, salary range, and close button (`X`).
- **Action Bar**:
  - `✨ Discuss with Atlas in Chat` (primary blue CTA button)
  - `Apply on ATS ↗` (external link button)
  - `Archive` Button (triggers dismissal modal)
- **Stage Switcher Bar**: 5 interactive pill buttons to switch stages directly.
- **Tab 1: Artemis Fit**:
  - Circular overall match score gauge.
  - Candidate Background vs Role Fit comparison summary.
  - 5 Progress Bars with score numbers, weights, and Gemini rationales for:
    - *Role Alignment*
    - *Technical Competencies*
    - *Location & Arrangement*
    - *Compensation Fit*
    - *Cultural Fit*
  - Dealbreaker vector check status.
- **Tab 2: Application Tracker**:
  - Target Salary editable input field.
  - Interactive Application Checklist (checkboxes, task deletion, and "Add task" input).
  - Interview Loop Timeline:
    - `+ Add Round` button
    - Round name, date picker, interviewer name input, status toggle (`scheduled` / `completed`), and delete button.
  - Candidate Private Notes textarea (auto-saving on blur).
- **Tab 3: Job Posting**:
  - Sanitized full posting description text with direct apply link.

### 5. Archive & Dismiss Modal ([`ArchiveJobModal.tsx`](file:///Users/nicholasng/Documents/Aotearoa/AG-beta/src/client/components/jobs/ArchiveJobModal.tsx))
- **Header**: Role title, company, and close button (`X`).
- **7 Reason Preset Chips**:
  - `📍 Location / In-Office Requirement`
  - `💰 Compensation Below Floor`
  - `🛠️ Tech Stack Mismatch`
  - `🏢 Company / Industry Exclusion`
  - `📉 Role Level / Wrong Scope`
  - `⏳ Expired / Closed Role`
  - `🤷 Not Interested / Culture`
- **Nuance Textarea**: Optional freeform text for custom feedback.
- **Memory Update Toggle**: "Update Artemis & Atlas Long-Term Memory" checkbox (default: checked).
- **Mode Switcher**: "Need to permanently delete instead?" toggle.
- **Action Buttons**: `Cancel` and `Archive & Train Agent` (or `Delete Forever`).

---

## Requirements _(mandatory)_

### Functional Requirements

- **FR-001**: System MUST persist and retrieve candidate job applications in Firestore under `user_profiles/{uid}/job_listings/{identityHash}`.
- **FR-002**: System MUST support five active pipeline stages (`inbox`, `saved`, `applied`, `interviewing`, `offer`) plus an `archived` state.
- **FR-003**: System MUST provide REST API endpoints for job pipeline management:
  - `GET /api/jobs`: Retrieves all tracked applications for the authenticated candidate.
  - `PATCH /api/jobs/:identityHash`: Updates stage, notes, checklist items, and interview rounds.
  - `POST /api/jobs/:identityHash/archive`: Archives a job and processes exclusion feedback.
- **FR-004 (Optimistic UI & Card Placement)**:
  - System MUST optimistically update card positions in the Kanban UI during drag-and-drop or stage picker actions. "Optimistic update" means the card moves immediately in the UI (0ms perceived delay); if the backend update fails, the card automatically snaps back to its original column and an error toast notification displays.
  - New jobs discovered by Artemis MUST appear at the **top** of the `Inbox` column, sorted by discovery timestamp descending.
  - Cards MUST display an **unread indicator** until opened or moved, and an **aging indicator** (e.g. time elapsed in current stage) to track application momentum.
- **FR-005 (Fit & Candidate Background Scoring)**:
  - System MUST provide a slide-out detail sheet displaying the composite Artemis score and all 5 individual dimension scores (`roleAlignment`, `technicalCompetencies`, `locationArrangement`, `compensationFit`, `culturalFit`) with rationales and evidence quotes.
  - System MUST explicitly surface a **Candidate Background vs. Role Fit** comparison in the Artemis Fit tab, detailing how the candidate's career history and extracted skills match the role requirements.
- **FR-006**: System MUST allow candidates to log and update scheduled interview rounds with round name, target date, interviewer name, and completion status.
- **FR-007**: System MUST provide an interactive checklist within the job detail sheet for tracking custom application action items.
- **FR-008**: System MUST support auto-saving candidate personal notes on blur or debounce without losing keystrokes.
- **FR-009**: System MUST inject selected job metadata (`identityHash`, `title`, `company`, `location`, `salaryBand`, `compositeScore`, `keyRequirements`, `keyRationales`, `descriptionSnippet`) into the Atlas chat turn context when "Discuss with Atlas" is triggered.
- **FR-010**: System MUST render an Archive & Delete modal providing 7 standardized dismissal reason chips and an optional nuance note field.
- **FR-011**: System MUST distill archive feedback into candidate `SearchBrief` exclusions (`location.exclusions`, `targetCompanies.exclusions`, `skillsAndTools.exclusions`) and Mem0 semantic memory when the memory update toggle is enabled.
- **FR-012**: System MUST adhere to Azure Minimalist design tokens (Epilogue typography, high-contrast white/dark surfaces, `#2563eb` primary, Framer Motion transitions).

---

## Roadmap & Future Considerations

- **Archived Jobs Search & Restoration (Future Phase)**:
  - Add an "Archived" toggle / filter chip in the search controls (`Include Archived` or `View Archive`).
  - Allow candidates to search through previously archived or dismissed jobs, review past rejection reasons, and un-archive/restore a job back into the active pipeline if company circumstances or requirements change.

---

## Success Criteria _(mandatory)_

### Measurable Outcomes

- **SC-001 (Zero Data Loss)**: 100% of stage transitions, notes, and interview milestone updates persist across browser reloads.
- **SC-002 (UI Responsiveness)**: Drag-and-drop and stage switcher interactions respond immediately via synchronous optimistic state updates (<50ms) in the user interface prior to network resolution.
- **SC-003 (Co-pilot Turn Latency)**: Handoff from "Discuss with Atlas" to the chat interface initiates synchronously (<100ms UI dock and store priming) without requiring page refreshes or manual clipboard operations.
- **SC-004 (Agent Learning Efficacy)**: Submitting dismissal feedback appends exclusions to `SearchBrief` so that future discovery runs under `POST /api/jobs/discover` immediately exclude jobs matching those criteria at the Deterministic Dealbreaker Gate.
- **SC-005 (Design & Quality Gate)**: 100% of unit and integration tests pass with zero TypeScript lint errors (`npm run lint`, `npx vitest run src/client`, and `npx vitest run src/server`).
