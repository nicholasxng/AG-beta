# Feature Specification: Artemis Job Application Tracker & Pipeline Integration

**Feature Branch**: `009-artemis-jobs-tracker`

**Created**: 2026-08-27

**Status**: Draft

**Input**: User description: "Wire the Artemis job tracker Kanban board (branch 009-artemis-jobs-tracker) from mock data to live Firestore persistence, connect Atlas chat co-pilot with job context injection, and implement archive feedback distillation into SearchBrief dealbreakers and Mem0 memory."

## User Scenarios & Testing _(mandatory)_

### User Story 1 - Visual Pipeline Management with Real-Time Persistence (Priority: P1)

As a candidate managing multiple high-priority opportunities, I want an interactive, drag-and-drop Kanban board that visualizes all Artemis-discovered job applications across five distinct stages (Inbox, Saved, Applied, Interviewing, Offer) and immediately persists stage transitions so that I never lose track of where an application stands.

**Why this priority**: Core value delivery of the feature. Without a functional, persistent pipeline, candidates cannot organize their job search and the board remains a static display.

**Independent Test**:
Can be fully tested by loading the Jobs view, dragging or selecting a stage change on a card (e.g. from "Inbox" to "Saved"), refreshing the browser, and verifying that the card remains in the "Saved" column with state intact in the backend database.

**Acceptance Scenarios**:

1. **Given** a job listing in the "Inbox" column, **When** the candidate moves the job to the "Saved" column, **Then** the card updates immediately in the UI (optimistic update) and a background call updates the listing's stage to `saved` in Firestore.
2. **Given** an active pipeline of jobs, **When** the candidate refreshes the page or returns in a new session, **Then** all jobs appear in their last saved columns with zero data loss.
3. **Given** a dense Kanban view, **When** the candidate clicks the Focus Mode toggle, **Then** the board expands to full screen across the main workspace, hiding the center chat panel until un-toggled.
4. **Given** a list of jobs across stages, **When** the candidate searches by company or role title or filters by "Remote" or "90%+ Match", **Then** the board reactively filters cards matching the criteria in real time.

---

### User Story 2 - Transparent AI Fit Inspection & Application Tracking (Priority: P1)

As a candidate evaluating a job opportunity, I want a slide-out detail sheet that displays the comprehensive 5-dimension Artemis fit breakdown (Role Alignment, Technical Stack, Location, Compensation, Culture) alongside an interactive checklist, interview round scheduler, and private notes so that I can evaluate role viability and track interview progress in one place.

**Why this priority**: Explains the "why" behind Artemis's recommendations and replaces fragmented external note-taking tools or spreadsheets.

**Independent Test**:
Can be tested by clicking on any job card to open the slide-out sheet, reviewing the 5 score gauges and rationales, adding a note or scheduled interview date, and verifying that the updates save to the job record.

**Acceptance Scenarios**:

1. **Given** a selected job card, **When** clicked, **Then** a detail drawer slides out from the right displaying the composite match score, 5 individual dimension gauges with quotes/rationales, and a direct link to the external ATS job post.
2. **Given** the "Application Tracker" tab in the detail drawer, **When** the candidate logs a new interview round (e.g. "Recruiter Screen" on 2026-08-30) or checks off an application task, **Then** the changes persist to the job document.
3. **Given** private notes entered into the candidate notes editor, **When** the candidate edits text and closes the drawer, **Then** the notes are saved without requiring an explicit manual save button.

---

### User Story 3 - Seamless Copilot Consultation with Atlas (Priority: P2)

As a candidate preparing for an application or interview, I want to click "Discuss with Atlas in Chat" from any job card or detail sheet so that the chat opens with the job's title, company, requirements, and match score automatically primed in Atlas's working context without any manual copy-pasting.

**Why this priority**: Unifies the job tracker with the AI career partner, transforming passive tracking into active tactical coaching (e.g. resume gap analysis, recruiter talking points).

**Independent Test**:
Can be tested by clicking "Discuss with Atlas" on a specific card, verifying the app docks into the chat view, and confirming Atlas acknowledges the company, role, and requirements in its opening response.

**Acceptance Scenarios**:

1. **Given** any job card or open detail drawer, **When** the candidate clicks "Discuss with Atlas", **Then** Focus Mode docks back into split-view, the center chat panel gains focus, and the input/context is populated with the job's reference.
2. **Given** the chat invocation, **When** Atlas receives the turn, **Then** its system prompt receives structured metadata (`jobContext`) containing the role title, company, salary band, and fit dimensions to provide targeted advice.

---

### User Story 4 - Closed-Loop Dealbreaker Training & Archiving (Priority: P2)

As a candidate reviewing recommendations, I want to archive or dismiss bad-fit jobs with structured reason chips (Location, Comp, Tech Stack, Company, Level, Closed) and optional freeform nuance so that my feedback directly updates my Search Brief exclusions and long-term memory, ensuring Artemis stops recommending similar roles in future scans.

**Why this priority**: Solves recommendation drift and candidate search fatigue. Turning dismissals into training data makes the autonomous search agent continuously smarter.

**Independent Test**:
Can be tested by opening the Archive modal on a job, selecting "Location / In-Office Requirement", confirming with "Archive & Train Agent", and verifying that the job moves to archived status and the reason is recorded in the candidate's Search Brief exclusions.

**Acceptance Scenarios**:

1. **Given** an unwanted job listing, **When** the candidate clicks the Archive button, **Then** a modal opens displaying 7 preset reason chips and an optional note field.
2. **Given** selected reason chips with "Update Memory" toggled on, **When** the candidate confirms the archive, **Then** the job's stage changes to `archived` (`presentationStatus: 'DISMISSED'`), the board removes the card, and the feedback is appended to the user's `SearchBrief` exclusions and Mem0 memory.
3. **Given** an accidental dismissal or wrong import, **When** the candidate selects "Delete forever instead", **Then** the record is permanently removed from Firestore without biasing recommendation exclusions.

---

### Edge Cases

- **Network Interruption during Drag & Drop**: If a stage update fails due to a network drop or server error, the UI must rollback the card to its previous column and display an error toast.
- **Missing / Unspecified Salary in Job Post**: When an ATS posting does not provide explicit compensation, the composite score must gracefully renormalize weights without breaking UI gauges, displaying "Competitive / Not Published".
- **Empty or Duplicate Dismissal Nuance**: If a candidate archives a job with only preset chips and no custom text note, the system must process the structured chips into exclusions without throwing a validation error.
- **Expired External ATS Links**: When an ATS posting link is 404 or closed, clicking "Apply on ATS" must open the URL safely in a new tab without crashing the application.

---

## Requirements _(mandatory)_

### Functional Requirements

- **FR-001**: System MUST persist and retrieve candidate job applications in Firestore under `user_profiles/{uid}/job_listings/{identityHash}`.
- **FR-002**: System MUST support five active pipeline stages (`inbox`, `saved`, `applied`, `interviewing`, `offer`) plus an `archived` state.
- **FR-003**: System MUST provide REST API endpoints for job pipeline management:
  - `GET /api/jobs`: Retrieves all tracked applications for the authenticated candidate.
  - `PATCH /api/jobs/:identityHash`: Updates stage, notes, checklist items, and interview rounds.
  - `POST /api/jobs/:identityHash/archive`: Archives a job and processes exclusion feedback.
- **FR-004**: System MUST optimistically update card positions in the Kanban UI during drag-and-drop or stage picker actions, rolling back if the server rejects the update.
- **FR-005**: System MUST provide a slide-out detail sheet displaying the composite Artemis score and all 5 individual dimension scores (`roleAlignment`, `technicalCompetencies`, `locationArrangement`, `compensationFit`, `culturalFit`) with rationales and evidence quotes.
- **FR-006**: System MUST allow candidates to log and update scheduled interview rounds with round name, target date, interviewer name, and completion status.
- **FR-007**: System MUST provide an interactive checklist within the job detail sheet for tracking custom application action items.
- **FR-008**: System MUST support auto-saving candidate personal notes on blur or debounce without losing keystrokes.
- **FR-009**: System MUST inject selected job metadata (`title`, `company`, `scoringDetails`, `descriptionText`) into the Atlas chat turn context when "Discuss with Atlas" is triggered.
- **FR-010**: System MUST render an Archive & Delete modal providing 7 standardized dismissal reason chips (Location, Comp, Tech, Company, Level, Closed, Culture) and an optional nuance note field.
- **FR-011**: System MUST distill archive feedback into candidate `SearchBrief` exclusions (`location.exclusions`, `targetCompanies.exclusions`, `skillsAndTools.exclusions`) and Mem0 semantic memory when the memory update toggle is enabled.
- **FR-012**: System MUST adhere to Azure Minimalist design tokens (Epilogue typography, high-contrast white/dark surfaces, `#2563eb` primary, Framer Motion transitions).

---

### Key Entities

- **TrackedJobApplication**: Extends `DiscoveredJobListing` with candidate tracking fields:
  - `identityHash`: Unique SHA-256 identifier.
  - `stage`: Current pipeline stage (`'inbox' | 'saved' | 'applied' | 'interviewing' | 'offer' | 'archived'`).
  - `scoringDetails`: Composite 0–100 score and 5-dimension evaluation with rationales.
  - `userNotes`: Candidate's private Markdown notes for this role.
  - `interviews`: Array of scheduled/completed interview rounds.
  - `checklist`: Array of application action items.
  - `appliedDate`: Timestamp when moved to Applied.
- **InterviewRound**: Represents an interview milestone (`id`, `name`, `date`, `interviewerName`, `status`).
- **ApplicationChecklistItem**: Task entity (`id`, `text`, `completed`).
- **ArchiveFeedback**: Payload capturing rejection reasons (`reasonChips`, `note`, `updateMemory`, `permanentDelete`).

---

## Success Criteria _(mandatory)_

### Measurable Outcomes

- **SC-001 (Zero Data Loss)**: 100% of stage transitions, notes, and interview milestone updates persist across browser reloads.
- **SC-002 (UI Responsiveness)**: Drag-and-drop and stage switcher interactions respond within 50ms in the user interface.
- **SC-003 (Co-pilot Turn Latency)**: Handoff from "Discuss with Atlas" to the chat interface initiates within 100ms without requiring page refreshes or manual clipboard operations.
- **SC-004 (Agent Learning Efficacy)**: Submitting dismissal feedback appends exclusions to `SearchBrief` so that future discovery runs under `POST /api/jobs/discover` immediately exclude jobs matching those criteria at the Deterministic Dealbreaker Gate.
- **SC-005 (Design & Quality Gate)**: 100% of unit and integration tests pass with zero TypeScript lint errors (`npm run lint` and `npx vitest run src/client`).

---

## Assumptions

- **Authentication Context**: The user is authenticated via existing Firebase Auth tokens (`Bearer <token>`), matching the rest of the application.
- **Data Model Reusability**: Existing `DiscoveredJobListingSchema` in [`src/shared/types.ts`](file:///Users/nicholasng/Documents/Aotearoa/AG-beta/src/shared/types.ts) is the canonical foundation and only requires additive tracking fields.
- **Localhost-First Scope**: Designed for single-user velocity and local responsiveness per project scale guidelines in `AGENTS.md`.
- **UI Baseline**: The visual components already created on branch `009-artemis-jobs-tracker` serve as the validated UI baseline.
