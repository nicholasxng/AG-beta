# API Gateway (`src/server/api`)

> The Express.js interface connecting our React frontend to our LangGraph agent workflows.

## Why This Exists

The API layer translates standard HTTP requests and Server-Sent Events (SSE) from the frontend into LangGraph state transitions, database queries, and agent invocations. It serves as the secure perimeter for the backend.

## Core Responsibilities

1. **Agent Invocation**: Triggering `workflow.ts` or `account-partner/` based on user input.
2. **Real-time Streaming (SSE)**: LangGraph operations can take 30-90 seconds. We use SSE to stream `__event__` chunks back to the client, allowing the UI to show real-time thinking, tool execution, and partial LLM output.
3. **Human-in-the-Loop (HITL) Resumption**: When an agent pauses at an `interruptBefore` node, the API provides the endpoints for the client to submit feedback and resume the graph execution.

## Modular Router Architecture

The API layer is organized into domain-specific routers mounted under `/api` in `routes.ts`:

- **Job Pipeline & Discovery (`routes.jobs.ts`)**:
  - `GET /api/jobs`: Fetches candidate's tracked job listings from Firestore.
  - `PATCH /api/jobs/:identityHash`: Updates job pipeline stage (Inbox, Saved, Applied, Interviewing, Offer) and notes.
  - `POST /api/jobs/:identityHash/archive`: Archives a job listing and distills dealbreaker feedback via `feedbackDistiller.ts`.
  - `POST /api/jobs/discover`: Triggers autonomous Artemis ATS sweeps and two-phase scoring.
  - `POST /api/jobs/reverify`: Triggers real-time universal link verification (`link_checker.ts`) to validate active requisition URLs and flag stale postings.
- **Market Intelligence (`routes.market-intel.ts`)**:
  - `GET /api/market-intel/briefing`: Returns active ambient market signals and candidate topic insights.
  - `POST /api/market-intel/sweep`: Executes scheduled or manual Pheme market intelligence sweeps.
  - `POST /api/market-intel/distill`: Ingests and distills external article URLs or raw snippets via Gemini 1M+ context.
  - `POST /api/market-intel/missions`: Commissions an asynchronous deep-dive research mission.
- **Socratic Onboarding & Chat (`onboarding.ts`)**:
  - Manages Account Partner conversational state, resume parsing, profile extraction, and SSE streaming chat turns.

## Adding a New Route

1. Define the route handler in the appropriate domain router (e.g., `routes.jobs.ts`, `routes.market-intel.ts`).
2. Ensure you are reading the user's ID from the authenticated request context via `auth.ts` (never trust client payload for identity).
3. If the route invokes a long-running agent, **do not** use standard Request/Response. Use the SSE streaming utilities (`events.ts`).

### Example: Standard SSE Agent Route
```typescript
router.post('/agent/chat', async (req, res) => {
  const { message, threadId } = req.body;
  
  // 1. Setup headers for streaming
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');

  // 2. Stream graph events directly to the response
  const stream = await accountPartnerGraph.stream(
    { messages: [new HumanMessage(message)] },
    { configurable: { thread_id: threadId } }
  );

  for await (const chunk of stream) {
    res.write(`data: ${JSON.stringify(chunk)}\n\n`);
  }
  res.end();
});
```
