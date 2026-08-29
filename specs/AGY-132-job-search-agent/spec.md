# Feature Specification: AGY-132 — Atlas Background Job Finder Agent

**Feature Branch**: `008-job-search-agent`  
**JIRA Epic**: [AGY-132](https://nicholas-ng.atlassian.net/browse/AGY-132)  

**Created**: 2026-08-21

**Status**: Draft

**Conversation Reference**: [Specify Phase & Cross-Model Review](conversation://1017394e-a1f8-4517-9ba2-1e8ba15f4bf9)

**Input**: User description: "Build a non-interactive background Job Agent supervised by Atlas that runs daily, searches approved public job sources using the candidate's Search Brief, Mem0 memories, and resume, and persists 5 new, unreturned job listings with source metadata and match rationales for Atlas to present later."

## User Scenarios & Testing _(mandatory)_

### User Story 1 - Autonomous Scheduled Discovery of Curated Jobs (Priority: P1)

As a candidate utilizing Atlas as my AI career advisor, I want a background Job Agent to automatically discover up to 5 highly relevant, fresh job listings on a daily schedule using my complete profile (Search Brief, career memories, and latest resume), so that high-quality opportunities are curated for Atlas to present without requiring manual search or interrupting me with direct alerts.

**Why this priority**: This is the fundamental purpose of the background discovery capability—delivering daily, curated, high-relevance job matching tailored to candidate context while maintaining a seamless non-interactive background workflow.

**Independent Test**: Can be tested in a full-context environment by triggering a scheduled discovery run for a candidate with an active Search Brief, stored resume, and career memories, verifying that up to 5 matching job listings meeting the qualification threshold are discovered, scored across all dimensions, and persisted with complete source metadata and match rationales, and confirming that zero user-facing messages or notifications are triggered.

**Acceptance Scenarios**:

1. **Given** an active candidate profile with a Search Brief, career memories, and stored resume, **When** the scheduled daily discovery run initiates, **Then** the supervisor supplies the candidate profile snapshot to the Job Agent, which queries direct employer portals and search-grounded discovery for matching listings.
2. **Given** multiple qualifying job listings are identified in a single run, **When** evaluated against candidate criteria, **Then** listings are ranked by composite match score and up to 5 highest-ranking qualifying listings are selected.
3. **Given** the Job Agent is executing its discovery and evaluation cycle, **When** listings are processed, **Then** the agent operates entirely in the background without initiating chat messages, push notifications, or UI popups to the user.
4. **Given** qualifying listings are selected, **When** they are saved, **Then** each listing is stored with presentation status `PENDING_PRESENTATION` for Atlas to retrieve and present in a separate user-facing feature.
5. **Given** an automated daily schedule or cron invocation omitting a specific candidate identifier, **When** discovery initiates, **Then** the Job Agent executes a multi-candidate sweep across all candidate profiles possessing an active Search Brief, processing each candidate with dedicated lease locking, isolated error boundaries, and individual execution records.

---

### User Story 2 - Strict Deduplication Against Historical Candidate Records (Priority: P1)

As a candidate, I want every discovered job listing to be strictly new and never previously returned for my profile across any historical run or status, so that I never waste time evaluating duplicate listings.

**Why this priority**: Surfacing previously returned or already seen job listings erodes trust in Atlas's recommendations and diminishes candidate productivity.

**Independent Test**: Can be tested by executing an initial discovery run that stores a batch of jobs across various lifecycle states (`PENDING_PRESENTATION`, `PRESENTED`, `DISMISSED`, `APPLIED`), then performing a subsequent run where the search results contain those same listings alongside new opportunities, verifying that the agent rejects all previously recorded jobs and only selects genuinely new listings.

**Acceptance Scenarios**:

1. **Given** a candidate with historical job records in any lifecycle state (`PENDING_PRESENTATION`, `PRESENTED`, `DISMISSED`, `APPLIED`), **When** candidate job opportunities are evaluated, **Then** the agent derives a canonical job identity combining normalized company name, normalized title (using standard abbreviation expansion), extracted seniority level (`level`), normalized location/work arrangement, and source requisition identifier/URL endpoint.
2. **Given** prospective listings during an evaluation run, **When** matched against the candidate's historical records, **Then** any listing matching an existing canonical identity is discarded from consideration.
3. **Given** distinct job requisitions from the same company with matching base titles but differing seniority levels, locations, or requisition identifiers, **When** evaluated by the agent, **Then** the canonical identity preserves the distinct role and seniority attributes (`level`) and avoids false-positive duplicate discards.
4. **Given** a discovery run completes, **When** new listings are recorded, **Then** 100% of persisted listings represent opportunities not previously returned or recorded for that candidate.

---

### User Story 3 - Evidentiary Match Rationale & Metadata Capture (Priority: P1)

As Atlas (the primary AI career advisor), I want each discovered job listing to include verified source details, a structured multi-dimensional match rationale, and an exact retrieval timestamp, so that I have complete evidentiary context to present, explain, and advocate these opportunities to the candidate in subsequent interactions.

**Why this priority**: Downstream presentation requires explainability. Atlas cannot credibly explain why a job is recommended without knowing the specific alignment factors (skills, preferences, role fit) captured during discovery.

**Independent Test**: Can be tested by inspecting the stored job records following a discovery run and validating that every record includes full source attributes, a structured multi-dimensional match rationale referencing candidate criteria, and a precise retrieval timestamp.

**Acceptance Scenarios**:

1. **Given** a qualifying job listing is selected, **When** stored, **Then** the record captures complete source details including job title, hiring organization, work location and arrangement (remote/hybrid/onsite), verified direct application link, published salary (if available), and source platform name.
2. **Given** candidate criteria and preferences from the Search Brief, resume, and career memories, **When** a matching job is evaluated, **Then** the agent generates a structured match rationale explaining how the role aligns with the candidate's skills, background, and career goals across all evaluated scoring dimensions.
3. **Given** a saved job record, **When** retrieved for inspection or presentation, **Then** the record contains an unambiguous retrieval timestamp reflecting when the discovery took place.

---

### User Story 4 - Dual-Channel Discovery, Politeness & Link Validation (Priority: P2)

As the system orchestrator, I want the Job Agent to discover fresh listings through both direct employer ATS portals and search-grounded discovery within bounded query limits, pre-validate listing links, and gracefully handle third-party source outages, so that dead links are filtered and external sources are queried responsibly.

**Why this priority**: Combining direct employer portals for target companies with search-grounded discovery maximizes both precision and recall, while pre-validating links ensures data integrity before storage.

**Independent Test**: Can be tested by simulating external job source rate limits and dead listing URLs, verifying that unreachable links are filtered out, alternative sources are queried within politeness limits, and the run completes with diagnostic logging without crashing.

**Acceptance Scenarios**:

1. **Given** candidate listings identified from direct employer portals and search discovery, **When** evaluated prior to saving, **Then** the agent checks reachability of the direct application link with bounded timeouts, discarding definitive dead endpoints (HTTP 404, 410, DNS failures) and stale search-grounded redirects (generic careers landing pages or missing title/company).
2. **Given** target company preferences specified in the Search Brief, **When** discovery runs, **Then** the agent queries direct employer ATS portals for those target organizations within bounded query budgets alongside search-grounded discovery for long-tail matches.
3. **Given** candidate listings found on the web, **When** evaluating posting recency, **Then** listings with published dates older than 30 days are rejected, while listings without explicit dates are treated as provisionally fresh if discovered via recent live search indices and verified active.
4. **Given** a third-party source is temporarily unavailable or rate-limited, **When** discovery executes, **Then** the agent continues querying other channels and logs provider status without failing the run.
5. **Given** fewer than 5 qualifying new listings exist across all sources for a specific profile, **When** the run completes, **Then** the agent saves all genuine qualifying new listings found (0 to 4), logs a partial yield diagnostic, and does not backfill with past duplicates.

---

### User Story 5 - Adaptive Profile Context Hydration, Proportional Scoring & PII Protection (Priority: P2)

As Atlas, I want the Job Agent to construct search queries without exposing candidate PII, dynamically adapt scoring when profile context or job data is partially populated, and enforce a strict qualification floor, so that candidate privacy is protected and discoveries remain viable under missing data.

**Why this priority**: Outbound search queries must never leak candidate identity or private notes to third parties, and evaluations must handle missing resume data or omitted salary figures gracefully.

**Independent Test**: Can be tested by executing a discovery run for a candidate with an active Search Brief but no uploaded resume or career memories, evaluating postings with omitted salary details, and verifying that outbound search queries contain only role criteria (no PII), scoring normalizes across available dimensions to reach the qualification threshold, and qualifying jobs are persisted successfully.

**Acceptance Scenarios**:

1. **Given** candidate context containing resume and memories, **When** the agent constructs outbound search queries for web discovery, **Then** it uses only objective role criteria (target titles, technical skills, industry keywords, locations) and excludes all candidate PII (names, contact info, past employers, private notes).
2. **Given** a candidate with missing profile context (no resume or empty memories), or a job listing with omitted optional data (such as unpublished salary), **When** evaluating prospective jobs, **Then** the scoring engine normalizes weightings across the available dimensions so that neither missing candidate data nor omitted employer data unfairly penalizes the match score.
3. **Given** candidate listings evaluated by the agent, **When** determining qualification, **Then** only listings with zero dealbreaker violations and a composite match score meeting or exceeding the qualification threshold (≥ 70/100) are eligible for selection.
4. **Given** a candidate who modified their Search Brief constraints, **When** the next scheduled discovery runs, **Then** the agent uses the updated snapshot and strictly excludes opportunities violating the revised criteria.

---

### Edge Cases

- **What happens if no new relevant jobs meet the qualification threshold?** The agent saves 0 listings for that day, records a zero-yield diagnostic summary for Atlas, and avoids saving duplicate or sub-threshold listings.
- **What happens if fewer than 5 new relevant jobs meet the qualification criteria?** The agent persists only the genuine qualifying new listings (1 to 4) without relaxing hard constraints or re-introducing past duplicates.
- **What happens if an external job posting URL returns a 404 or dead link?** The listing is rejected during link pre-validation at discovery time and not counted toward the batch.
- **What happens if a search-grounded link redirects to a generic careers page or omits the job title?** The link validator identifies it as `REDIRECTED_OR_STALE` via deterministic URL path and string-presence checks, discarding it before scoring.
- **What happens if an external job URL presents an anti-bot challenge page?** The validation recognizes the challenge domain as active rather than dead, preventing false-positive rejection of valid company portals.
- **What happens if career memory storage or resume data is temporarily unavailable?** The supervisor provides the active Search Brief and proceeds with discovery using proportional scoring, logging degraded context in the execution record.
- **What happens if a job listing omits published salary bands?** The compensation dimension is treated neutrally and excluded from score penalties.
- **What happens if a job listing has no extractable publish date?** It is accepted as provisionally fresh if discovered via live search or active ATS feeds and passes direct link reachability.
- **What happens if a discovery run crashes mid-execution?** The execution lock automatically expires after a timeout (TTL), allowing subsequent runs to execute without administrative intervention.
- **What happens if the scheduled daily run is triggered when the user does not have an active browser session?** The discovery runs autonomously in the background on the server/cloud environment and persists findings to the shared candidate profile store for later retrieval.

## Requirements _(mandatory)_

### Functional Requirements

- **FR-001**: The Job Agent MUST operate exclusively as a non-interactive background agent executed under the supervision of the Atlas orchestrator.
- **FR-002**: The Job Agent MUST NOT initiate direct communication (chat messages, push notifications, emails, or UI prompts) with the candidate.
- **FR-003**: The Job Agent MUST NOT render or present job results to the user interface directly; presentation is strictly delegated to Atlas in a separate feature.
- **FR-004**: The Job Agent MUST execute on an automated daily schedule independently of an active user client session, supporting automated multi-account candidate sweeps across all profiles with an active Search Brief, as well as targeted single-candidate invocation.
- **FR-005**: The system MUST enforce a per-candidate execution lock with automatic TTL expiration to ensure only one discovery run executes at a time per candidate while guaranteeing recovery from process interruptions.
- **FR-006**: The supervisor MUST assemble and inject a read-only Candidate Context Snapshot at the start of execution, containing the user's Search Brief, career memories, and stored resume data.
- **FR-007**: The Job Agent MUST discover job listings using a dual-channel discovery strategy within bounded request limits:
  - **Direct Employer Portals**: Querying direct public ATS boards for target companies specified in the candidate's Search Brief.
  - **Search-Grounded Discovery**: Querying live web search indices for freshly indexed direct employer postings matching candidate criteria.
- **FR-008**: Outbound search queries generated for search-grounded discovery MUST be constructed exclusively from Search Brief parameters (target titles, technical/domain skills, location keywords) and MUST NOT contain candidate PII (candidate name, email, phone number, current employer strings, or private memory verbatims).
- **FR-009**: The Job Agent MUST filter candidate listings for freshness: postings with extractable publication dates (`publishedAt`) older than 30 days MUST be excluded; undated postings (lacking explicit publish date, including sources providing only modification timestamps like Greenhouse `updated_at`) MUST be treated as provisionally fresh if and only if retrieved during the active discovery run, link liveness verification passes at discovery time, and link reachability is confirmed (`ALIVE` or `CHALLENGE_PAGE`).
- **FR-010**: The Job Agent MUST evaluate prospective job listings using a structured Composite Match Score (0–100) across defined dimensions:
  1. **Role & Title Alignment**: Closeness of fit with target roles and seniority levels.
  2. **Technical & Domain Competencies**: Overlap of required vs. demonstrated skills and methodologies.
  3. **Location & Work Arrangement**: Alignment with remote, hybrid, or geographic preferences.
  4. **Compensation Fit**: Alignment with stated salary floors and bands (when published).
  5. **Cultural & Career Trajectory Fit**: Alignment with candidate working styles, team dynamics, and goals from career memories.
- **FR-011**: The system MUST define a qualifying job listing as one that violates zero candidate dealbreakers from the Search Brief and achieves a composite match score meeting or exceeding the qualification threshold (≥ 70/100).
- **FR-012**: When evaluating candidates with missing profile data (no resume or memories) or job listings with omitted optional data (such as unpublished salary), the scoring engine MUST normalize weightings proportionally across available dimensions so that neither missing candidate data nor omitted employer data unfairly penalizes the match score.
- **FR-013**: The Job Agent MUST select up to 5 highest-ranking qualifying job listings per daily execution.
- **FR-014**: The system MUST define "New" as any job listing whose canonical identity has not previously been recorded in the candidate's discovered job repository across any lifecycle state (`PENDING_PRESENTATION`, `PRESENTED`, `DISMISSED`, `APPLIED`).
- **FR-015**: The Job Agent MUST derive a canonical job identity combining normalized company name, normalized title (using deterministic lexical abbreviation expansion), extracted seniority level (`level`: 'senior' | 'staff' | 'principal' | 'lead' | 'junior' | 'mid' | 'unspecified'), normalized location/work arrangement, and source requisition identifier/URL endpoint, cross-reference against the candidate's historical repository, and discard duplicates prior to final selection.
- **FR-016**: The Job Agent MUST pre-validate each candidate listing's direct application link at discovery time using reachability checks with bounded timeouts, discarding definitive dead endpoints (HTTP 404, 410, DNS failures) and redirected or stale search-grounded listings where the resolved URL is a generic careers landing page or the target job title/company is absent from the page (`REDIRECTED_OR_STALE`).
- **FR-017**: For every selected job listing, the Job Agent MUST persist:
  - Source details: position title, hiring organization, work location and arrangement, verified direct application link, published salary (if available), source platform name, and source modification timestamp (`sourceModifiedAt`, if provided).
  - Match rationale: structured breakdown detailing fit across the evaluated scoring dimensions.
  - Timestamps: exact discovery retrieval timestamp (`retrievedAt`), link verification timestamp (`verifiedAt`), and source publish timestamp (`publishedAt`, nullable).
  - Candidate association: candidate identifier.
  - Presentation status: set to `PENDING_PRESENTATION`.
- **FR-018**: If fewer than 5 new relevant jobs meet the qualification threshold, the Job Agent MUST persist only the qualifying new listings found (0 to 4) and MUST NOT substitute duplicates, stale postings, or sub-threshold jobs.
- **FR-019**: If career memories or resume data are unavailable, the supervisor MUST supply the available Search Brief and proceed with discovery using proportional scoring, logging degraded context in the execution record.
- **FR-020**: Upon completion of each discovery run, the Job Agent MUST create or update an execution record summarizing run metrics (timestamp, attempt history, jobs found, sources queried, execution status, agent version) and return the summary to the supervisor without overwriting prior attempt diagnostics on the same calendar day; in multi-candidate sweep mode, the system MUST return an aggregated batch summary of all swept candidates.
- **FR-021**: The Job Agent MUST execute discovery as a bounded multi-step agentic loop (`generate query → fetch results → evaluate coverage → refine query → search again`) constrained by hard limits on loop iterations and total outbound queries, terminating upon meeting the yield target (5 qualifying listings), exhausting query budgets, or detecting zero new qualifying candidates over consecutive iterations, and MUST record the loop execution trace in the execution record.

### Key Entities

- **Discovered Job Listing**: Represents a specific job opportunity identified from direct employer portals or search discovery. Contains candidate association, canonical job identity, job title, hiring organization, work location/arrangement, verified direct link, source platform, published salary (if present), structured match rationale, retrieval timestamp, and presentation lifecycle status (`PENDING_PRESENTATION`, `PRESENTED`, `DISMISSED`, `APPLIED`).
- **Job Discovery Run / Execution Record**: Metadata tracking a single execution of the background Job Agent for a candidate. Contains candidate association, execution timestamp, count of new listings found (0 to 5), list of sources queried, execution status, diagnostic notes, and agent version.
- **Candidate Context Snapshot**: The immutable read-only input payload supplied by the supervisor at run start, containing the active Search Brief, career memory facts, and resume background details.

## Success Criteria _(mandatory)_

### Measurable Outcomes

- **SC-001**: 100% of scheduled discovery runs execute silently in the background without generating direct user-facing messages, alerts, or UI interruptions.
- **SC-002**: For an active candidate profile, the Job Agent delivers up to 5 curated, relevant job listings per daily run meeting the qualification threshold (Composite Match Score ≥ 70/100, zero dealbreaker violations).
- **SC-003**: 0% repeat listings delivered for a candidate against all historical candidate job records matching their canonical job identity.
- **SC-004**: 100% of persisted job listings have direct link liveness verified at time of discovery, complete source details, structured match rationales, and exact discovery timestamps.
- **SC-005**: 100% of outbound search-grounded queries are verified to contain zero candidate PII tokens (candidate name, email, phone number, current employer strings, or private memory verbatims).
- **SC-006**: 100% of selected listings meet the freshness criterion (published within the preceding 30 days, or active and verified at discovery time when dates are omitted).
- **SC-007**: Scheduled daily discovery executes reliably in the background independently of whether the candidate has an active browser or client application session open.
- **SC-008**: System gracefully recovers from process interruptions via automatic lock expiration (TTL) with zero unhandled execution deadlocks.

## Assumptions

- Atlas supervisor orchestration infrastructure is responsible for triggering the schedule, managing execution locks, supplying the Candidate Context Snapshot, and managing presentation in a separate user-facing feature.
- Downstream Atlas presentation features manage transitioning job lifecycle states from `PENDING_PRESENTATION` to `PRESENTED`, `DISMISSED`, or `APPLIED`.
- Direct employer portals and search discovery provide accessible job listings with standard metadata (title, company, URL, location).
- Data storage infrastructure supports idempotent key-based writes and querying candidate job records across lifecycle states.
