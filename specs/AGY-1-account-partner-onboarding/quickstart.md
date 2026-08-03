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

## Validating Phase 7 (Resume Storage & Replacement)

1. **Verify Resume Upload to Storage**:
   Upload a new resume through the Profile Editor's "Upload New Resume" flow. Check the Firebase Storage bucket (via the Firebase console) to ensure the `.pdf` or `.docx` file is saved under `/resumes/{userId}/`.

2. **Verify Smart Merge**:
   After processing the new resume, inspect the updated User Profile JSON in the Profile Editor. Confirm that the new experience data was successfully merged and that the `resumeStorageUrl` field points to the uploaded file.

3. **Verify Chat Acknowledgment**:
   Return to the Partner View (chat interface). Verify that the Account Partner has automatically sent a message acknowledging the updated resume and summarizing the changes.
