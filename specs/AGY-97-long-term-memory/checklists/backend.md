# Requirements Quality Checklist: Backend & Memory Graph

**Purpose**: Validate the completeness, clarity, and coverage of the Long-Term Memory Graph specification.
**Created**: 2026-07-27

## Requirement Completeness

- [x] CHK001 Are the JSON schemas for the LLM output explicitly defined for all entry categories (Entities, Concepts, Workstreams)? [Completeness, Spec §Key Entities]
- [x] CHK002 Is the 'lightweight intent classifier' criteria for detecting facts explicitly documented? [Completeness, Plan]
- [x] CHK003 Is the cron dispatcher fan-out logic documented with specific batch sizes, intervals, and concurrency limits? [Completeness, Plan]

## Requirement Clarity

- [x] CHK004 Are token limits for the Memory Graph specifically defined to prevent context window overflow? [Clarity, Spec §FR-003]
- [x] CHK005 Is the threshold for token-aware semantic pruning explicitly defined (e.g., how old or how low priority before removal)? [Clarity, Edge Case]
- [x] CHK006 Is the deduplication and contradiction resolution logic explicitly defined (e.g., how the LLM decides which fact supersedes)? [Clarity, Spec §FR-004]

## Scenario Coverage & Edge Cases

- [x] CHK007 Is the OCC (Optimistic Concurrency Control) retry mechanism flow fully specified, including max retries and backoff? [Coverage, Plan]
- [x] CHK008 Are error handling requirements defined for cases where Firestore batch delete fails _after_ successful LLM semantic merge? [Coverage, Exception Flow]
- [x] CHK009 Are requirements specified for handling delayed, out-of-order, or overlapping memory events? [Coverage, Edge Case]

## Non-Functional Requirements & Security

- [x] CHK010 Are Firestore security rules specified for the new `memory` document and `memory_events` subcollection? [Security, Gap]
- [x] CHK011 Are performance requirements (latency SLAs) defined for the async extraction cron? [Measurability, Spec §SC-001]
