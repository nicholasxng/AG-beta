# Phase 0: Research & Architecture Decisions

This document resolves the technical unknowns raised during the Doubt-Driven Development phase regarding the Long-Term Memory Graph architecture.

## 1. Concurrency and Race Conditions

**Problem**: Managing `status='pending'` flags on a single thread document creates race conditions, lost updates when states are reset, and requires complex task leasing in a horizontally scaled environment.
**Decision**: Append-Only Event Sourcing (`memory_events` subcollection) + Sweeper Cron + OCC.
**Rationale**:

1. **Debouncing via Events**: Every chat message simply appends a new document to `user_profiles/{uid}/memory_events`. This is an append-only action with zero locks or race conditions.
2. **Sweeper Queue**: A backend cron sweeper queries for a batch of these unprocessed event documents. It runs the classifier and LLM extraction _outside_ of any database lock.
3. **OCC & Completion**: The worker writes the merged result back using a Firestore write precondition (`{ lastUpdateTime: readTime }`). Once the merge succeeds, the worker deletes the processed event documents. If multiple sweepers run simultaneously, standard Firestore batch deletes will fail for the slower sweeper, preventing duplicate work. Poison pills are handled via a max-retry limit before being moved to a dead-letter queue.

## 2. Context Window Truncation (Token Limits)

**Problem**: An item count limit (e.g., Top 30) does not guarantee prompt bounds if the items contain massive strings.
**Decision**: Character/Token Budgeting.
**Rationale**: We sort items by `priority` and `updated_at`. We serialize items into a string buffer until we hit a strict character budget (e.g., 2000 characters). Anything exceeding the budget is truncated, strictly guaranteeing the context window limits.

## 3. Hydration Stale-Reads & Contradictions

**Problem**: If the user says "Forget my phone number," short-term memory deletes it, but long-term memory injects it for 30 seconds, causing a prompt contradiction. Furthermore, rapid messages could roll off the short-term buffer before extraction.
**Decision**: Precedence Prompting + Raw DB Extraction.
**Rationale**:

1. The extraction sweeper will pull messages directly from the raw database, not the ephemeral short-term buffer, guaranteeing no facts are lost to rollover.
2. The LangGraph system prompt will explicitly state: _"Facts in the immediate conversation history SUPERSEDE facts in the injected Memory Graph."_

## 4. Cost and Inefficiency (Over-Extraction)

**Problem**: If a batch is classified as non-factual (`False`), failing to clear the queue causes an O(N^2) loop where the same messages are re-evaluated forever.
**Decision**: Event Batch Classification + Mandatory Deletion.
**Rationale**: The sweeper pulls the batch of raw `memory_events`. It runs the Flash-8B classifier on the batch. Whether it returns `True` (runs heavy OCC merge) or `False` (skips heavy merge), the worker **must** delete the evaluated event documents, ensuring non-factual messages are never evaluated twice.
