# Feature Specification: Auto Applier End-to-End Workflow

**Feature Branch**: `001-auto-applier-workflow`

**Created**: 2026-06-16

**Status**: Draft

**Input**: User description: "this is the first feature slice - so my workflow would be 1. resume upload, 2. triggers a conversation (wishlist to be multimodal but that can be on a roadmap for later) where the account manager endeavors to understands me from outside the resume, and builds a profile (i have no idea how it's structured) based on whatver data points these recruiters use and provides me a readback to edit/approve. 3. this profile is now an imput into a TBD interval search of job openings 4. when results are drawn up i want a list where there is a CTA to drill down and the account manager will tell me their match score and why it's a good fit for me. 5. if it's a pretty good fit, i want a button to invoke the AM if i have any questions, but it's optional 6. if it isn't perfect, but the sourcer/AM think it's a possible pitch, the AM wil present me with questions and the CTA button can be follow up"

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Resume Upload & Profile Extraction (Priority: P1)

A job seeker uploads their resume, triggering an interactive chat with an Account Manager (AM) agent. The AM asks clarifying questions to understand preferences (salary, location, remote work) and builds a formal profile canvas based on recruiter-standard data points. The user reviews and approves this extracted profile.

**Why this priority**: Without a verified profile, the downstream search and matching cannot function accurately.

**Independent Test**: Can be fully tested by uploading a PDF and interacting with the chat UI until a correct Profile Canvas is generated.

**Acceptance Scenarios**:

1. **Given** a new user, **When** they upload a resume, **Then** the AM initiates an onboarding conversation and updates the profile canvas.
2. **Given** an extracted profile canvas, **When** the user provides edits, **Then** the profile updates immediately to reflect the new constraints.

---

### User Story 2 - Automated Interval Search & Match Analysis (Priority: P1)

The system uses the approved profile to periodically search for job openings. When matches are found, they are presented in a list with a calculated match score and a summary explaining why the job is a good fit.

**Why this priority**: This is the core automation value proposition of the platform.

**Independent Test**: Can be fully tested by manually invoking the search interval with a hardcoded profile and verifying the generated job list UI.

**Acceptance Scenarios**:

1. **Given** an approved profile, **When** the search interval triggers, **Then** the system fetches matching jobs and calculates a match score.
2. **Given** a list of matched jobs, **When** the user clicks "drill down" on a CTA, **Then** the AM provides a detailed explanation of the fit.

---

### User Story 3 - Interactive Follow-Up & Pitch Crafting (Priority: P2)

If a job is a good fit, the user has an optional button to invoke the AM for questions. If a job is an imperfect fit but a possible "pitch", the AM proactively presents questions to the user and provides a "Follow Up" CTA to refine the strategy.

**Why this priority**: Enhances the user experience by providing human-in-the-loop oversight on borderline jobs.

**Independent Test**: Can be tested by mocking a borderline job match and verifying the "Follow Up" chat flow.

**Acceptance Scenarios**:

1. **Given** a high-match job, **When** the user clicks "Invoke AM", **Then** a Q&A session opens regarding that specific role.
2. **Given** a borderline match job, **When** the AM flags it as a possible pitch, **Then** the user is presented with follow-up questions to strengthen the application.

### Edge Cases

- What happens when the uploaded resume is completely unreadable or empty?
- How does system handle a user completely ignoring the AM's questions during onboarding?
- What happens if the interval search returns 0 jobs for several cycles?
- How does the system handle a job listing going offline right after it is matched?

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: System MUST parse PDF/DOCX resumes and extract initial profile data.
- **FR-002**: System MUST provide an interactive chat interface powered by an LLM ("Account Manager").
- **FR-003**: System MUST maintain a structured "Profile Canvas" that updates based on the chat.
- **FR-004**: System MUST periodically run a job search using the structured profile criteria.
- **FR-005**: System MUST score each job using an LLM evaluator to generate a "match score" and "why it's a good fit" summary.
- **FR-006**: System MUST provide a drill-down view for matched jobs with a "Follow Up" or "Invoke AM" CTA.
- **FR-007**: System MUST allow the AM to ask proactive questions if a job is a borderline fit (a "possible pitch").

### Key Entities

- **UserProfile**: Contains skills, experience, location preferences, target salary, and extracted summary.
- **JobMatch**: Contains job details, URL, match score (0-100), match summary, and status (perfect fit, borderline, rejected).
- **AgentThread**: Represents the chat conversation state for LangGraph between the user and the AM.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: Users can complete the resume upload and profile approval in under 5 minutes.
- **SC-002**: Job search interval returns matches with a subjective relevance of >80% based on the profile.
- **SC-003**: The match score generation takes less than 5 seconds per job.

## Assumptions

- Jobs will be sourced from an existing API or scraper (e.g., Google Sheets / external APIs) not defined here.
- The interval search will run in the background (e.g., a cron job or scheduled task).
- LLM inference costs and latency are acceptable for scoring every job in the interval.
