# API Gateway (`src/server/api`)

> The Express.js interface connecting our React frontend to our LangGraph agent workflows.

## Why This Exists

The API layer translates standard HTTP requests and Server-Sent Events (SSE) from the frontend into LangGraph state transitions, database queries, and agent invocations. It serves as the secure perimeter for the backend.

## Core Responsibilities

1. **Agent Invocation**: Triggering `workflow.ts` or `account-partner/` based on user input.
2. **Real-time Streaming (SSE)**: LangGraph operations can take 30-90 seconds. We use SSE to stream `__event__` chunks back to the client, allowing the UI to show real-time thinking, tool execution, and partial LLM output.
3. **Human-in-the-Loop (HITL) Resumption**: When an agent pauses at an `interruptBefore` node, the API provides the endpoints for the client to submit feedback and resume the graph execution.

## Adding a New Route

1. Define the route handler in the appropriate module (e.g., `jobs.ts`, `profile.ts`).
2. Ensure you are reading the user's ID from the authenticated request context (never trust the client payload for identity).
3. If the route invokes a long-running agent, **do not** use standard Request/Response. Use the SSE streaming utilities.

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
