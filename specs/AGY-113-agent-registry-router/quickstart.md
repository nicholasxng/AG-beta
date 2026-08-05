# Quickstart Validation Guide

## Prerequisites

- Node.js installed
- `MEM0_ATLAS_API_KEY` exported in `.env`
- Firebase Emulator running or production Firestore configured

## Validation Scenario 1: Ephemeral Routing & Short-Term Memory

1. Boot the server: `npm run dev`
2. Send a request to the chat endpoint: `POST /api/chat` with body `{"message": "Research the latest React features"}`
3. **Expected Outcome**: The Supervisor routes the request to the `Researcher` agent based on the prompt. The raw messages are visible in Firestore.

## Validation Scenario 2: HITL Pause, Reject & Self-Correction

1. Send a request that triggers a configured HITL breakpoint.
2. **Expected Outcome**: The LangGraph state enters the `interruptBefore` state.
3. Submit the rejection endpoint: `POST /api/chat/resume` with `{ action: "reject", feedback: "Use a different source" }`.
4. **Expected Outcome**: The system uses `updateState()` to inject the feedback. The agent resumes, reads the rejection feedback, and self-corrects its approach instead of proceeding with the original action.

## Validation Scenario 3: Supervisor Loop Breaker

1. Temporarily configure two agents to blindly route to each other.
2. Send a request that initiates the loop.
3. **Expected Outcome**: The Supervisor detects the `routing_history` length exceeding 5, breaks the loop, and forces a terminal state or escalation message rather than looping infinitely.

## Validation Scenario 4: Concurrent Memory Extraction Idempotency

1. End a session and rapidly send a double-click identical `"session_ended"` event.
2. **Expected Outcome**: The first event succeeds. The second event fails atomic extraction guard in Firestore (`extracted_messages` subcollection) and is dropped silently without sending a duplicate payload to Mem0.

## Validation Scenario 5: Graceful Degradation

1. Break the `MEM0_ATLAS_API_KEY` in `.env` or simulate a 2-second network hang.
2. Start a new conversation thread.
3. **Expected Outcome**: `MemoryService` hits the 1500ms timeout budget or auth error, logs a warning, and returns `""`. The LangGraph workflow routes the agent immediately without crashing.
