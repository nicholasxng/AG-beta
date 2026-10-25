# ADR 003: Chat Route Boundaries — Headless Multi-Agent Supervisor (/api/chat) vs. Interactive Web Client Stream (/api/onboarding/*)

**Status:** Accepted  
**Date:** 2026-08-28  
**Deciders:** Core Engineering Team  

---

## Context and Problem Statement

The AI-AG backend currently maintains two distinct conversational entrypoints:
1. `POST /api/chat` (alongside `POST /api/chat/resume` and `POST /api/chat/partner`):
   - Backed by `SupervisorWorkflow` (`src/server/agents/account-partner/AccountPartner.ts`).
   - Runs the unified `AccountPartnerWorkflow` state machine (Onboarding interview, Search Brief synthesis, and casualChat with tool invocation).
   - Returns a single JSON payload containing final state snapshot after workflow completion or suspension.
2. `POST /api/onboarding/message/:threadId` and `GET /api/onboarding/stream/:threadId`:
   - Backed by the interactive conversational state graph (`casualChatNode` / Atlas career partner).
   - Delivers token-by-token Server-Sent Events (SSE) streaming directly to the browser.
   - Synchronizes with Firestore user turns and the client `ChatStore`.

During the implementation of **AGY-158** (Artemis Job Tracker Phase 5 — Copilot Consultation), `jobContext` validation via `JobContextPayloadSchema` was implemented on both routes. However, the React frontend (`AppShell.tsx` -> `ChatInterface.tsx` -> `useChatManager.ts`) exclusively invokes `/api/onboarding/message/:threadId`. 

This led to a latent comprehension gap: `/api/chat` appears as the primary chat endpoint in API specs, but is completely bypassed by the React SPA in production runtime flows. Testing `/api/chat` does not exercise the code path taken by real web users.

---

## Decision Drivers

- **System Observability & Honesty:** Document the exact runtime paths so human engineers, AI subagents, and smoke test suites do not mistake `/api/chat` for the user-facing web chat.
- **Preserve Headless & E2E Workflows:** Retain `/api/chat` for headless agentic invocations, CLI automation, and multi-agent regression tests (`e2e/quickstart.spec.ts`, `specs/AGY-113-agent-registry-router`).
- **Surface Test Truth:** Ensure that frontend smoke tests, copilot handoff tests, and Atlas consultation validations always target `/api/onboarding/message/:threadId`.
- **Future Unification Path:** Establish clear criteria for when and how to consolidate these routes into a unified `/api/v1/chat` endpoint.

---

## Decision Outcome

1. **Formalize Route Roles:**
   - **`POST /api/chat`**: Designated as the **Headless Workflow Runner** route. Used for batch headless evaluation, CLI execution, and LangGraph state verification.
   - **`POST /api/onboarding/message/:threadId`**: Designated as the **Interactive Web Client Chat** route. Used by the React SPA (`ChatInterface`) for real-time human-in-the-loop consultation with Atlas.
2. **Synchronized Payload Contracts:**
   - Both routes accept and validate the typed `jobContext` payload (`JobContextPayloadSchema`) and support explicit clearing (`jobContext: null`).
3. **In-Code Documentation:**
   - Add explicit architectural comments to `src/server/api/routes.ts` directly above `POST /api/chat` referencing this ADR and warning developers against testing `/api/chat` as a proxy for the browser experience.
4. **Future Roadmap:**
   - In a future platform consolidation phase, evaluate unifying both engines behind `POST /api/v1/chat` with content negotiation (`Accept: text/event-stream` for live web clients vs. `Accept: application/json` for headless/batch supervisor invocations).
