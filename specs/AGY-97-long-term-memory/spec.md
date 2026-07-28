# Feature Specification: Long-Term Memory Graph (Phase 2a)

**Feature Branch**: `002-multi-agent-foundation`
**JIRA Epic**: [AGY-97](https://nicholas-ng.atlassian.net/browse/AGY-97)
**Created**: 2026-07-27
**Status**: Draft
**Scope**: Phase 2a — Long-Term Memory Graph & Context Injection

---

## Overview

Evolve the current Atlas workflow by introducing a persistent Long-Term Memory Graph. Currently, the system relies on an "Incremental State Synthesis" hack that only updates a flat profile (`intangibles`, `motivations`, `nextRole`). 

Phase 2a replaces this with a true knowledge graph (Entities, Concepts, Workstreams) stored in Firestore, enabling Atlas to extract open-ended facts asynchronously and use them to personalize future conversations across sessions. 

*(Note: Conversational and Thread persistence are already handled by the existing architecture. The LangGraph multi-agent refactor, including explicit tool-calling, is deferred to Phase 2b).*

---

## User Scenarios & Testing *(mandatory)*

### User Story 1 — Automatic Memory Extraction (Priority: P1)

As a user chatting with Atlas, I want the system to automatically capture open-ended, structured facts from our conversation so that my profile grows richer over time without me having to manually fill in forms.

**Independent Test**: Have a conversation with Atlas that includes at least one factual statement about career preferences. After the session, inspect the Memory Graph in Firestore. The stated fact must appear as a structured entry.

**Acceptance Scenarios**:

1. **Given** I mention "I'm not interested in return-to-office roles" in chat, **When** the async extraction runs, **Then** "return-to-office" appears in the Memory Graph as a Concept with sentiment "dealbreaker."
2. **Given** I mention "I've been interviewing at Stripe," **When** the async extraction runs, **Then** "Stripe" appears in the Memory Graph as an Entity under active Workstreams.
3. **Given** the user states a preference that contradicts a previously extracted fact (e.g., changes from "remote-only" to "hybrid"), **When** the async extraction runs, **Then** the LLM must semantically merge/overwrite the old fact with the new user intent, keeping only the most recent truth in the graph.

---

### User Story 2 — Memory-Informed Responses (Priority: P1)

As a user, I want Atlas's responses to reflect what it knows about me from the Memory Graph, so that advice and suggestions are deeply personalized rather than generic.

**Independent Test**: Start a session with an empty chat history but a populated Memory Graph. Ask Atlas a general career question. Atlas must reference specific facts from the Memory Graph.

**Acceptance Scenarios**:

1. **Given** the Memory Graph contains my location preference (remote only), **When** I ask Atlas for job search advice, **Then** Atlas's answer specifically addresses remote contexts without me restating that preference.

---

### Edge Cases

- What happens if the Memory Graph document exceeds the Firestore 1MB limit? System must truncate older, low-priority facts.
- What happens if the async memory extraction LLM call fails? The conversation continues normally; the memory update is silently queued for retry.

*(Note: Explicit synchronous memory deletion by the user requires tool-calling capabilities, which are deferred to Phase 2b. Phase 2a memory operations are additive/overwrite only).*

---

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: After every Atlas conversation turn, the system MUST queue an asynchronous memory extraction step that reads the latest messages and upserts structured facts into the user's Memory Graph.
- **FR-002**: The Memory Graph MUST store facts in three categories: **Entities** (companies, people, roles), **Concepts** (skills, preferences, dealbreakers), and **Workstreams** (active applications, learning goals).
- **FR-003**: Before Atlas generates any response, it MUST hydrate its context by reading the user's Memory Graph and injecting it into the system prompt.
- **FR-004**: The system MUST deduplicate and resolve contradictions during extraction — the LLM is responsible for identifying if a new fact supersedes an old one and overwriting it, rather than appending contradictory duplicates.
- **FR-005**: The Memory Graph MUST be user-scoped — one flat Firestore document per authenticated user (`user_profiles/{uid}/memory`) — ensuring no cross-user data leakage.
- **FR-006**: The memory extraction step MUST be non-blocking — it runs asynchronously and must not delay the streaming of Atlas's response to the user.

### Key Entities

- **Memory Graph**: A single Firestore document scoped to each user (`user_profiles/{uid}/memory`), containing three top-level arrays: `entities`, `concepts`, and `workstreams`. Each entry includes: `id`, `label`, `value`, `category`, `sentiment` (optional), `confidence` (0–1), `priority` ('high' | 'medium' | 'low'), `source`, `created_at`, `updated_at`.

---

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: After a conversation containing at least 3 factual statements, at least 90% of those statements appear as structured entries in the Memory Graph within 1-3 minutes of the message being sent (dependent on cron scheduler frequency).
- **SC-002**: Atlas's responses in sessions where the Memory Graph is populated must reference at least one Memory Graph fact in the first 3 conversation turns.
- **SC-003**: Memory extraction failures (due to LLM errors or network issues) must not cause the main chat experience to degrade.
