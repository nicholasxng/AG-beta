# Phase 1: Quickstart Validation Guide

## Validating Phase 3 (Meet & Greet SSE)

1. **Start the backend and frontend**:
   ```bash
   npm run dev
   ```

2. **Trigger an Initial Upload**:
   Upload a dummy PDF resume via the frontend UI to populate the initial `threadId` and LangGraph state.

3. **Verify the SSE Stream Connection**:
   Check the browser's Network tab -> filter by `Fetch/XHR` or `WS` -> verify the `/stream/:threadId` request remains in a `pending` (streaming) state and receives text chunks.

4. **Verify the E2E Flow**:
   Run the dedicated Phase 3 Playwright test:
   ```bash
   npx playwright test e2e/meet-and-greet.spec.ts --project=chromium
   ```
