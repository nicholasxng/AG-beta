# API Contracts

### `POST /api/upload`
Accepts `multipart/form-data` containing a `resume` file.
**Response**:
```json
{
  "resumeText": "...",
  "threadId": "..."
}
```

### `POST /api/coach/chat`
**Payload**:
```json
{
  "messages": [...],
  "currentProfile": {...},
  "resumeText": "..."
}
```
**Response**:
```json
{
  "reply": "...",
  "updates": {
    "name": "...",
    "skills": ["..."]
  }
}
```

### `POST /api/jobs/search`
**Payload**:
```json
{
  "threadId": "string (the user's session to retrieve profile state)"
}
```
**Response**:
```json
{
  "matches": [
    {
      "id": "job_1",
      "title": "Software Engineer",
      "matchScore": 95,
      "matchReasoning": "Strong overlap in React and LangGraph...",
      "status": "good_fit"
    }
  ]
}
```
