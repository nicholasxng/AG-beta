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

_(Note: Conversational and Thread persistence are already handled by the existing architecture. The LangGraph multi-agent refactor, including explicit tool-calling, is deferred to Phase 2b)._

---

## User Scenarios & Testing _(mandatory)_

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

_(Note: Explicit synchronous memory deletion by the user requires tool-calling capabilities, which are deferred to Phase 2b. Phase 2a memory operations are additive/overwrite only)._

---

## Requirements _(mandatory)_

### Functional Requirements

- **FR-001**: After every Atlas conversation turn, the system MUST queue an asynchronous memory extraction step (buffered, batch-managed) that reads the latest messages and flushes to Mem0.
- **FR-002**: The Memory Graph MUST be backed by the Mem0 SaaS API (`https://api.mem0.ai/v1/`), which manages entities, concepts, and relationships automatically.
- **FR-003**: Before Atlas generates any response, it MUST hydrate its context by querying Mem0 using the latest user message and injecting the retrieved facts into the system prompt.
- **FR-004**: The system MUST deduplicate and resolve contradictions during extraction — Mem0 inherently handles this by updating existing facts based on new information.
- **FR-005**: The Memory Graph MUST be user-scoped — passed as `user_id` to Mem0, ensuring no cross-user data leakage.
- **FR-006**: The memory extraction step MUST be non-blocking — it runs asynchronously, batching messages and triggering on `session_ended` events to prevent blocking the chat response.

### Key Entities

- **Mem0 Entities**: A collection of memories managed by Mem0 SaaS, queried and filtered using `user_id={uid}`. They automatically handle structural categorization such as relationships, time context, and contradictions internally.
- **Local Cache (Optional)**: If Mem0 latency becomes an issue, a local sync or cache strategy might be introduced later, but for Phase 2a, the system reads and writes directly to the Mem0 API.
---

## Success Criteria _(mandatory)_

### Measurable Outcomes

- **SC-001**: After a conversation containing at least 3 factual statements, at least 90% of those statements appear as structured entries in the Memory Graph within 1-3 minutes of the message being sent (dependent on cron scheduler frequency).
- **SC-002**: Atlas's responses in sessions where the Memory Graph is populated must reference at least one Memory Graph fact in the first 3 conversation turns.
- **SC-003**: Memory extraction failures (due to LLM errors or network issues) must not cause the main chat experience to degrade.
