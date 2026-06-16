# Quickstart Validation Guide

## Prerequisites
- Node.js installed
- Gemini API Key in `.env`
- Project built using `npm run build` or running via `npm run dev`

## Validating the Resume Upload & Profile Creation (Phase 1)
1. Open the React frontend at `http://localhost:3000`.
2. Drag and drop a sample PDF resume into the Setup Screen.
3. Verify that the `ProgressStore` displays the cinematic dark-mode overlay.
4. Verify that the Coach interface appears and the AM sends the first onboarding question.

## Validating the Interval Search & Match Score (Phase 2)
1. Start the server via `npm run dev`.
2. Run the following curl command to manually trigger the interval search for a specific thread ID:
```bash
curl -X POST http://localhost:3000/api/jobs/search \
  -H "Content-Type: application/json" \
  -d '{"threadId": "user_session_123"}'
```
3. Observe the console logs ensuring that `node-cron` or the manual trigger fetches jobs and dispatches to the LangGraph `job_matcher.ts`.
4. Verify that the frontend Dashboard receives the HTTP response containing `JobMatch` objects with scores.
