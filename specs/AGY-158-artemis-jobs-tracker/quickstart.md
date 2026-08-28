# Quickstart & Verification Guide: Artemis Job Application Tracker

**Feature Directory**: `specs/AGY-158-artemis-jobs-tracker`  
**Date**: 2026-08-28  
**Status**: Ready for Validation  

---

## 1. Prerequisites & Setup

Ensure the development server and environment variables are loaded:

```bash
# Verify branch
git branch --show-current
# -> 009-artemis-jobs-tracker

# Start dev environment (Unified Express server & Vite on :3000 via server.ts)
npm run dev
```

---

## 2. End-to-End Validation Scenarios

### Scenario 1: Initial Hydration & Optimistic Stage Move
1. Open the application at `http://localhost:3000`.
2. Navigate to the **Jobs (6)** tab in the sidebar.
3. Verify all columns (`Inbox`, `Saved`, `Applied`, `Interviewing`, `Offer`) load cards from the backend.
4. Drag a card from **Inbox** to **Saved** (or use the dropdown `→ Saved`):
   - **Expected**: Card moves immediately (0ms perceived lag).
   - **Verification**: Refresh the browser page (`Cmd+R`). The card remains in the **Saved** column (persisted via `PATCH /api/jobs/:identityHash`).

### Scenario 2: Automatic `appliedDate` Stamping
1. Open a card in **Saved** and click the stage picker to move it to **Applied**.
2. Click the card to open the slide-out **Job Detail Drawer**.
3. Switch to the **Application Tracker** tab.
4. **Expected**: The `appliedDate` timestamp is automatically stamped with today's date and the card displays the aging badge (e.g. *"Applied today"*).

### Scenario 3: Atlas Copilot Handoff
1. From any job card or open drawer, click **"Discuss with Atlas in Chat"**.
2. **Expected**:
   - Focus Mode docks smoothly into split-screen mode.
   - Center chat panel gains focus.
   - Atlas acknowledges the specific role title, company, requirements, and candidate fit score in its opening response without requiring the user to copy-paste.

### Scenario 4: Archive with Dealbreaker Memory Feedback
1. On an unwanted job card, click the **Archive** icon button.
2. In the modal, select reason chips:
   - `Location / In-Office Requirement`
   - `Compensation Below Floor`
3. Leave "Update Artemis & Atlas Long-Term Memory" **checked**.
4. Click **"Archive & Train Agent"**.
5. **Expected**:
   - The card disappears from the Kanban board.
   - A confirmation toast appears: *"Archived [Company]! Atlas updated your Search Brief memory with exclusion: [Location, Compensation]."*
   - Verify backend record has `stage: 'archived'` and `presentationStatus: 'DISMISSED'`.

---

## 3. Automated Test Verification

Run the test suite and type check:

```bash
# Run unit & component tests
npx vitest run src/client/components/views/JobsView.test.tsx

# Run full client suite
npx vitest run src/client

# Verify strict TypeScript compliance
npm run lint
```
