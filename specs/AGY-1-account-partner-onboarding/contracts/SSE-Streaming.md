# Phase 1: Interface Contracts

## Backend Endpoints

### 1. `GET /api/onboarding/stream/:threadId`

**Description**: Connects an SSE stream to listen for tokens from the `meetAndGreet` node.
**Response (text/event-stream)**:

```text
data: {"event": "on_chat_model_stream", "data": {"chunk": {"content": "Hello"}}}
```

### 2. `POST /api/onboarding/message/:threadId`

**Description**: Resumes a paused LangGraph thread with user input.
**Request Body**:

```json
{
  "message": "Actually, I have 7 years of Python experience."
}
```

**Response (application/json)**:

```json
{
  "status": "resumed"
}
```
