# Feature Specification: AGY-204 — Pheme: Autonomous Market Intelligence & Research Analyst Agent

**Feature Branch**: `010-pheme-market-intel`  
**JIRA Epic**: [AGY-204](https://nicholas-ng.atlassian.net/browse/AGY-204)  

**Created**: 2026-09-03

**Status**: Draft (Updated with Architectural & Product Critique)

**Input**: User description: "Feature: Pheme — Autonomous Market Intelligence & Research Analyst Agent (incorporating OpenCode peer review: ambient company/topic scoping, tiered freshness, curation lifecycle, source-quality hierarchy, SC-001/006/007 precision metrics, contradiction fixes, and push notification non-goal)."

---

## User Scenarios & Testing _(mandatory)_

### User Story 1 - Ambient Company & Curated Topic Intelligence with Direct Delivery (Priority: P1)

As a candidate actively job hunting, I want an autonomous background analyst to monitor hiring momentum and verified updates strictly for my target companies (weekly) and my curated interest topics (monthly), delivering a scannable ≤5 signal briefing in a dedicated Market Intel navigation workspace and conversational coaching, so that I maintain an actionable strategic edge without cognitive fatigue, viewport compression, or uncurated noise in the job application pipeline.

**Why this priority**: Core value proposition of Pheme. Anchoring ambient sweeps strictly to target companies and explicit topics cuts noise at the source, while dedicated workspace delivery and curation controls ensure the intelligence remains fresh and actionable without disrupting daily application triage.

**Independent Test**: Can be tested by running an ambient cycle with defined target companies and topics, verifying that:
1. Only target-company (weekly) and curated-topic (monthly) queries run (broad macro/ATS sweeps are excluded).
2. The sweep displays provenance ("4 signals evaluated, 1 passed the gate").
3. Signals appear in a ≤5 item briefing card in the dedicated Market Intel workspace and Atlas turn with clickable source links.
4. Candidate can dismiss or "Save to prep" any signal, preventing duplicate appearances in subsequent sweeps.

**Acceptance Scenarios**:

1. **Given** a candidate with target companies (e.g., Stripe, Figma), **When** the weekly company sweep runs, **Then** the system checks recent hiring velocity, leadership/team reorganizations, and verified employer updates for those specific entities.
2. **Given** a candidate with curated interest topics (e.g., "Kubernetes FinOps tooling"), **When** the monthly topic sweep runs, **Then** the system checks industry standard shifts and emerging practices for that topic.
3. **Given** candidate evaluation, **When** signals pass the "So What?" relevance gate, **Then** the dedicated Market Intel workspace displays ≤5 signals, each with a source tier, timestamp, confidence rating (`high`, `medium`, or `unverified`), and explicit provenance count (e.g., "3 evaluated, 1 actionable").
4. **Given** a displayed signal, **When** the candidate clicks "Dismiss", **Then** the signal is muted, tracked in dismissal metrics, and never resurfaced in future sweeps.
5. **Given** a displayed signal, **When** the candidate clicks "Save to prep", **Then** the insight is routed into that company's application and interview notes for Atlas to reference during interview coaching.
6. **Given** a candidate whose target companies and topics are unconfigured, **When** an ambient sweep is scheduled, **Then** the system halts the sweep and prompts the candidate to define their target companies rather than running noisy, unanchored market sweeps.

---

### User Story 2 - On-Demand Commissioned Research Missions (Priority: P2)

As a candidate preparing for interviews or exploring shifting industry practices, I want to commission custom deep-dive research tasks through my conversational coach (including macro ATS litigation, vendor compliance, or tooling standards), so that I gain instant domain fluency and tactical positioning before speaking with hiring managers.

**Why this priority**: Highly differentiated on-demand analyst capability. Macro ATS lawsuits (e.g., Workday bias litigation) and niche technical tooling shifts are investigated on demand when the candidate needs them, avoiding ambient background noise.

**Independent Test**: Can be tested by submitting an exploratory inquiry through conversation, verifying that an asynchronous research mission is registered, executes without freezing the conversational interface, and produces a structured dossier.

**Acceptance Scenarios**:

1. **Given** a candidate asks a domain or vendor research question in conversation (e.g., "What are the latest compliance rulings on Workday AI screening?" or "How are infra TPMs handling FinOps?"), **When** the conversational coach detects a research objective, **Then** the system registers a research mission and immediately acknowledges the task without blocking ongoing conversation.
2. **Given** an active research mission, **When** the background analyst completes the multi-perspective investigation, **Then** it produces a structured intelligence dossier categorized into: Industry Standard, Modern Differentiators, Dated Habits/Red Flags, and a Candidate Positioning Playbook.
3. **Given** a completed research dossier, **When** the candidate continues the conversation, **Then** the conversational coach fluently cites and discusses the dossier findings to help the candidate adapt their resume or practice interview talking points.

---

### User Story 3 - In-Chat Link & Article Distillation (Priority: P3)

As a candidate who finds relevant industry articles or posts, I want to paste a URL or text snippet into the conversation and have it distilled into strategic implications, so that I don't have to manually connect external commentary to my job search strategy.

**Why this priority**: Candidates encounter high volumes of screenshots, articles, and hot takes. In-chat distillation turns passive reading into active, candidate-tailored strategy in seconds.

**Independent Test**: Can be tested by submitting a public article link or excerpt in chat and verifying that the system ingests the full document in a single pass and extracts structured takeaways mapped to target companies or roles.

**Acceptance Scenarios**:

1. **Given** a candidate provides a web article link or text excerpt in chat, **When** distillation is requested, **Then** the system extracts 2–5 high-signal takeaways (avoiding artificial padding for concise content) mapped to the candidate's target companies, roles, or interview preparation.
2. **Given** extracted takeaways, **When** finalized, **Then** each takeaway is tagged with the affected target entities and preserved in the candidate's profile notes.
3. **Given** a paywalled, dead, or inaccessible link, **When** distillation is attempted, **Then** the system gracefully notifies the candidate and prompts them to paste the excerpted text directly instead of failing silently.

### User Story 4 - First-Time User Experience Orientation (Priority: P2)

As a candidate navigating to the Market Intelligence workspace for the first time, I want a clear, dismissible inline hero banner explaining Pheme's core capabilities (Ambient Market Signals, On-Demand Missions, 4-Part Positioning Playbooks) and offering one-click sample inquiries, so that I immediately understand how Pheme equips me to win interviews without feeling overwhelmed by an empty or unfamiliar interface.

**Why this priority**: Eliminates cognitive friction for new users by bridging the conceptual gap between Artemis (job discovery) and Pheme (interview strategy), driving rapid activation on high-value intelligence playbooks.

**Independent Test**: Can be tested by loading `MarketIntelView` with a clear client state, verifying that the 3-pillar banner renders with interactive details and sample topics, verifying dismissal collapses to an unobtrusive restore bar and persists in `localStorage`, and verifying clicking "Re-open Guide" restores the full guide.

**Acceptance Scenarios**:

1. **Given** a first-time candidate navigating to Market Intelligence, **When** the view loads, **Then** an ambient inline hero banner introduces Pheme's 3 pillars (Target Market Signals, Commission Missions, 4-Part Positioning Playbook).
2. **Given** the hero banner, **When** the candidate clicks any pillar card, **Then** an interactive preview callout expands with contextual explanations of where and how that feature operates.
3. **Given** the sample inquiry chips (e.g. *Workday AI Lawsuit*, *Kubernetes FinOps*, *Stripe Infra Expansion*), **When** clicked, **Then** the topic is populated into the investigation input ready for launch.
4. **Given** the dismissal button ("Got it, hide this"), **When** clicked, **Then** the banner collapses into an unobtrusive restore bar and the dismissal preference is saved to `localStorage`.
5. **Given** a dismissed banner, **When** the candidate clicks "Re-open Guide", **Then** the full hero banner expands again.

---

### User Story 5 - Unified Intelligence Workstation & Focus Mode (Priority: P2)

As a candidate conducting focused market and company research, I want a unified parallel card architecture for ambient signals and commissioned playbooks with consistent empty states, and a toggleable Focus Mode that expands the intelligence deck to full-width, so that I can analyze industry developments and prepare for technical interviews without visual clutter, fragmented widget containers, or split-screen distractions.

**Why this priority**: Eliminates visual friction, inconsistent container nesting ("widget-inside-a-page"), and split-screen crowding during deep reading of tactical dossiers and signal grids.

**Independent Test**: Can be tested by loading `MarketIntelView`, verifying flat canvas parallelism (no nested card wrapper around signals), verifying identical card primitives and unified empty states, clicking "Focus Mode" to verify full-width canvas expansion with collapsed chat, and clicking "Dock Panel" to verify smooth restoration.

**Acceptance Scenarios**:

1. **Given** the Market Intelligence workspace, **When** loaded, **Then** both Ambient Signals and Commissioned Playbooks render directly on the canvas using identical card primitives (border, padding, surface background, hover elevation).
2. **Given** either section having 0 active items, **When** viewed, **Then** both render a harmonized empty state container following Azure Minimalist design tokens.
3. **Given** Market Intelligence in split-screen mode, **When** the candidate clicks "Focus Mode" in the header, **Then** the Atlas Chat column collapses and Market Intelligence expands to 100% full-width.
4. **Given** Market Intelligence in Focus Mode, **When** the candidate clicks "Dock Panel", **Then** the Atlas Chat column is restored to the split-screen view.
5. **Given** the header bar, **When** rendered, **Then** the redundant orphan "Research Playbooks" button is removed, and primary actions are co-located with their respective sections ("Run Sweep" in Signals, "Launch Investigation" in Playbooks).

---

### Edge Cases

- **Sparse Candidate Profile**: When a candidate has not yet configured target roles or companies, ambient intelligence does NOT run broad generic sweeps. It prompts the candidate to complete their search brief.
- **Contradictory Signals**: When two sources report opposing trends, the system presents the tension explicitly, assigns a confidence cap of `medium` or `unverified`, and flags the contradiction.
- **Cross-Sweep Deduplication**: Already dismissed or "saved to prep" signals are permanently deduplicated and will not reappear in subsequent weekly or monthly sweeps.
- **Stale Research Dossiers**: When a dossier exceeds 30 days of age, the system visibly flags the findings as potentially dated and offers a one-click or conversational re-investigation.
- **Rapid Burst of Research Requests**: If a candidate commissions multiple research inquiries in quick succession, each mission is queued independently and processed without dropping prior requests or corrupting conversation state.

---

## Requirements _(mandatory)_

### Functional Requirements

- **FR-001**: System MUST perform autonomous background intelligence sweeps strictly scoped to:
  - (a) Target companies on a weekly cadence.
  - (b) User-curated interest topics on a monthly cadence.
  (Broad unanchored macroeconomic sweeps and vendor litigation are restricted to on-demand inquiries).
- **FR-002**: System MUST enforce a strict "So What?" relevance gate that discards generic news, PR press releases, and broad statistics that lack a direct, actionable implication for the candidate's job search.
- **FR-003**: System MUST enforce a source-quality confidence hierarchy:
  - *Primary / Official* (Court filings, SEC dockets, verified company engineering blogs/announcements): eligible for `high` confidence.
  - *Industry Press* (Major established tech journalism): eligible for `medium` confidence.
  - *Community & Social* (LinkedIn, Substack, Medium, Reddit, forum posts): capped at `unverified` confidence.
- **FR-004**: System MUST attach verifiable metadata to every recorded market signal, including source title, canonical URL, source tier, retrieval timestamp, and confidence rating (`high`, `medium`, or `unverified`).
- **FR-005**: System MUST provide full curation lifecycle controls for surfaced signals:
  - Dismiss / Mute: Removes signal, records dismissal feedback, and logs dismissal telemetry for precision tracking.
  - Save to Prep: Routes signal into candidate interview notes and company context.
  - Cross-Sweep Deduplication: Prevents dismissed or saved signals from re-triggering.
- **FR-006**: System MUST record and display sweep provenance metadata for every ambient run (e.g., "4 candidate signals evaluated, 1 passed relevance gate").
- **FR-007**: System MUST allow candidates to initiate on-demand research missions through natural language conversation with their coach (including macro ATS lawsuits, industry shifts, or tooling standards).
- **FR-008**: System MUST execute on-demand research missions asynchronously without blocking conversational chat responsiveness or exceeding turn timeouts.
- **FR-009**: System MUST structure completed research mission outputs into four standardized categories: Industry Standard, Modern Differentiators, Dated Habits/Red Flags, and a Candidate Positioning Playbook.
- **FR-010**: System MUST support in-chat ingestion of public article URLs and raw text excerpts, extracting 2–5 strategic takeaways mapped to the candidate's target profile without requiring file uploads or artificial padding.
- **FR-011**: System MUST gracefully handle paywalled, redirected, or inaccessible URLs during in-chat distillation by reporting the access issue and offering text-paste fallback.
- **FR-012**: System MUST present intelligence through progressive disclosure:
  - Conversational coach summarizes the top takeaway in 2–3 sentences during chat turns.
  - Dashboard briefing card displays a constrained collection of ≤5 active signals with clickable source citations.
- **FR-013**: System MUST flag intelligence dossiers older than 30 days as stale and allow one-click or conversational refresh.
- **FR-014**: System MUST assert that outbound search queries are strictly anonymized and contain zero candidate personally identifiable information (PII).
- **FR-015**: System MUST halt ambient sweeps and prompt the candidate to complete target company preferences if the candidate profile is sparse.
- **FR-016**: System MUST provide an ambient, dismissible First-Time User Experience (FTUE) banner in the Market Intelligence view detailing Pheme's 3 pillars (Ambient Signals, On-Demand Missions, Candidate Playbooks), offering one-click sample inquiries, persisting dismissal state in client storage (`localStorage`), and providing an unobtrusive restore mechanism.
- **FR-018**: System MUST render ambient signals and commissioned playbooks using a parallel, flat-canvas card architecture with unified empty-state presentation, consistent card geometry/tokens, and co-located section actions.
- **FR-019**: System MUST enforce in-place sectional locality across all three Market Intelligence tiers, ensuring that progress feedback and resulting work products render strictly inside the triggering section's element rather than redirecting output across sections:
  - Section 1: Sweeps ambient signals and updates the ≤5 signal cards directly inside Section 1.
  - Section 2: Launches custom investigations, displays its own progress container, and renders the resulting investigation dossier card directly inside Section 2 below the search bar.
  - Section 3: Commissions pre-interview tactical cheat sheets, displays an inline prompt station and progress skeleton, and renders the candidate's active cheat sheet cards directly inside Section 3.
- **FR-020**: System MUST standardize progress animations and CTA button micro-interactions across all three tiers into a unified Azure Minimalist pattern (identical spinning `RefreshCw` icon geometry, present-participle action labels, immediate button disable locks, and pulsing in-canvas status containers with explicit SLA delivery targets).

### Key Entities

- **MarketSignal**: A discrete, verified observation. Attributes: statement, candidate strategic implication, target entity, source citation URL, source tier (`primary`, `industry_press`, `community`), confidence (`high`, `medium`, `unverified`), retrieval timestamp, provenance count, and lifecycle status (`active`, `dismissed`, `saved_to_prep`).
- **ResearchMission**: An asynchronous investigation task. Attributes: mission identifier, candidate identifier, original prompt, refined research objective, status (`queued`, `in_progress`, `completed`, `failed`), requested timestamp, and completion timestamp.
- **IntelligenceDossier**: The structured work product generated from a research mission. Attributes: dossier identifier, target entity or topic, generated timestamp, expiration timestamp, executive summary, structured playbook sections (The Standard, Modern Edge, Traps, Candidate Positioning Playbook), and source citations.
- **CustomArticleInsight**: A distilled record created from candidate-submitted links or text snippets. Attributes: source reference, original URL/excerpt, key extracted rules, and affected target entities.

---

## Success Criteria _(mandatory)_

### Measurable Outcomes

- **SC-001**: The dashboard intelligence briefing card is strictly constrained to ≤5 signals, verified in walkthrough testing to be readable and understandable in under 60 seconds.
- **SC-002**: 100% of persisted market signals and dossier claims include a verifiable source link, retrieval timestamp, source tier, and confidence rating.
- **SC-003**: On-demand research missions acknowledge receipt in conversation within 2 seconds, while complete dossiers compile asynchronously with a visible progress state, targeting p90 completion under 60 seconds with no hard failure on overrun.
- **SC-004**: In-chat link and text distillations produce actionable takeaways in under 15 seconds.
- **SC-005**: Zero candidate personally identifiable information (PII) is transmitted in outbound intelligence search queries.
- **SC-006**: At least 4 of the first 5 generated research dossiers are rated ≥4/5 useful by the candidate, and at least 3 produce a traceable downstream action (e.g., resume edit, interview talking point, or application decision) within 14 days.
- **SC-007**: Over any rolling 4-week period of ambient runs, ≥70% of surfaced signals are retained or saved to prep (not dismissed), and <20% are dismissed as irrelevant based on logged dismissal telemetry (FR-005), validating gate precision.

---

## Assumptions

- **Tiered Ambient Freshness**: Target-company signals refresh weekly; curated-topic signals refresh monthly. One flat cadence for all intelligence types is explicitly rejected.
- **Scope Restriction**: Macro ATS litigation and broad industry news are on-demand research keywords only; they are not run as ambient background sweeps to prevent signal bloat.
- **Sparse Profile Behavior**: When a candidate has not configured target companies or roles, ambient sweeps are paused and the user is prompted to complete their brief; no unanchored market sweeps are run.
- **Delivery Model**: Pull-based delivery through conversational coaching (Atlas) and a scannable dashboard briefing card.

---

## Explicit Non-Goals (Out of Scope for v1)

- **No Push Notifications or Email Alerts**: Ambient intelligence is delivered passively via the in-app briefing card and conversation turns; no email digests, SMS, or browser push notifications will be built in v1.
- **No Infinite Social Media Feed**: Output is strictly capped to a concise, scannable briefing card (≤5 items); no continuous scrolling feed.
- **No Binary Document Upload Widget**: Users provide URLs or paste plaintext in chat; file upload parsers (PDF, DOCX) and file-storage infrastructure are deferred to v2.
- **No Un-Sourced or Speculative Claims**: All assertions require verifiable source links and adhere to the source tier confidence hierarchy.
