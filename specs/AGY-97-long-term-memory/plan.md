# Implementation Plan: Long-Term Memory Graph (Phase 2a)

**Branch**: `002-AGY-97` | **Date**: 2026-07-27 | **Spec**: [spec.md](file:///Users/nicholasng/Documents/Aotearoa/AG-beta/specs/AGY-97-long-term-memory/spec.md)

**Input**: Feature specification from `/specs/AGY-97-long-term-memory/spec.md`

## Summary

This phase introduces a persistent Long-Term Memory Graph stored in Firestore (`user_profiles/{uid}/memory`). To handle extraction asynchronously without blocking chat, we use an Append-Only Event Sourcing pattern (`memory_events` subcollection). A background cron fetches unprocessed events using a strict chronological sort (`orderBy('created_at', 'asc')`). The worker claims events via a `processing_at` timestamp lock. It uses a lightweight intent classifier to detect facts. If facts are present, an extraction LLM semantically merges them into the Memory Graph. The LLM output undergoes strict schema validation (e.g., Zod). Given the single-user scope, we optimize for developer velocity and avoid complex Optimistic Concurrency Control (OCC) merges. Instead, standard "last write wins" overwrites are used for the graph. To protect against infinite LLM retry loops (poison pills) burning tokens, events implement a `retry_count`; if an event fails 3 times, it is deleted and an error is logged. Upon success, processed events are batch-deleted. The resulting graph undergoes token-aware semantic pruning to maintain valid JSON structure before being injected into the monolithic Atlas agent's system prompt to enable cross-session continuity.

## Data & Limit Constraints (Audit Trail)

- **Token Limits (CHK004/CHK005)**: The Memory Graph injected into the system prompt MUST NOT exceed 2,000 tokens. If the graph exceeds this limit, token-aware semantic pruning will drop the oldest `low` priority items first, followed by the oldest `medium` priority items, until it fits.
- **Intent Classifier (CHK002)**: The intent classifier must explicitly filter out conversational chatter and only trigger semantic extraction if the user states a factual preference, active workstream, or entity relationship.
- **Deduplication Logic (CHK006)**: When resolving contradictions, the LLM must find the existing entry by `label` or `category` and UPDATE its `value` and `updated_at`, rather than appending a new contradictory entry.
- **Queue Throughput (CHK003)**: The cron dispatcher will process a maximum batch size of 10 events per run, running on a 1-minute interval, to stay well within rate limits for a single user.
- **Poison Pill Handling (CHK007/CHK008)**: Events that fail processing (including batch delete failures) will increment a `retry_count`. Upon 3 failures, the event is permanently deleted.
- **Event Ordering (CHK009)**: Sweeper queries enforce `orderBy('created_at', 'asc')`.
- **Security (CHK010)**: Firestore rules will strictly enforce `request.auth.uid == userId` for the `/user_profiles/{uid}/memory` path.

## Technical Context

**Language/Version**: TypeScript (Node.js backend, React frontend)

**Primary Dependencies**: `@google/genai` (LLMs), `firebase/firestore` (DB), `@langchain/langgraph` (Orchestration)

**Storage**: Firebase Firestore (`user_profiles/{uid}/memory` document, and `user_profiles/{uid}/memory_events` subcollection)

**Testing**: Vitest (backend unit/integration tests)

**Target Platform**: Web application (Vite/Express)

**Project Type**: Full-stack web application

**Performance Goals**: Async extraction must not block the main chat streaming. Context injection must stay within reasonable token bounds to avoid latency spikes on chat generation.

**Constraints**: Firestore 1-write-per-second limit on single documents requires debouncing/queuing. LLM context limits require token-aware graph semantic pruning before injection to prevent JSON corruption.

**Scale/Scope**: Single monolithic agent (Atlas). Multi-agent routing deferred to Phase 2b.

## Constitution Check

_GATE: Must pass before Phase 0 research. Re-check after Phase 1 design._

- [x] Does this rely on native LangGraph schemas? (Yes, modifying the existing monolithic state schema)
- [x] Are JSON schemas used for agent data exchange? (Yes, defined in `contracts/memory-graph-schema.json`)
- [x] Are external dependencies pre-validated? (N/A for Memory Graph extraction)
- [x] Does this decompose large components and normalize state? (Yes, breaking out extraction into dedicated jobs)
- [x] Are Vitest tests planned for all new features? (Yes, required for extraction logic)
- [x] Are ephemeral states isolated outside of global React context? (Yes, background job queue is strictly backend memory)
- [x] Is this feature scoped surgically to allow multiple check-ins per day? (Yes, Phase 2b deferred)
- [x] Are UI components adhering strictly to DESIGN.md? (N/A, backend feature only)

## Project Structure

### Documentation (this feature)

```text
specs/AGY-97-long-term-memory/
├── plan.md              # This file (/speckit-plan command output)
├── research.md          # Phase 0 output (/speckit-plan command)
├── data-model.md        # Phase 1 output (/speckit-plan command)
├── quickstart.md        # Phase 1 output (/speckit-plan command)
├── contracts/           # Phase 1 output (/speckit-plan command)
└── tasks.md             # Phase 2 output (/speckit-tasks command - NOT created by /speckit-plan)
```

### Source Code (repository root)

```text
backend/
├── src/
│   ├── api/
│   │   └── onboarding.ts           # Trigger async extraction job here
│   ├── lib/
│   │   ├── firestore.ts            # Transaction logic for memory graph
│   │   └── memory_extractor.ts     # NEW: Debounce queue & Intent LLM logic
│   └── agents/
│       └── onboardingWorkflow.ts   # Hydrate system prompt here
└── tests/
    └── memory_extractor.test.ts    # NEW: Test semantic merging logic
```

**Structure Decision**: The feature is purely a backend addition. We will introduce a new `memory_extractor.ts` service layer to handle the debounce queue and LLM extraction logic, keeping `onboardingWorkflow.ts` focused solely on generating the chat response.

## Complexity Tracking

> **Fill ONLY if Constitution Check has violations that must be justified**

| Violation | Why Needed | Simpler Alternative Rejected Because |
| --------- | ---------- | ------------------------------------ |
| N/A       | N/A        | N/A                                  |
