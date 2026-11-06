# Phase 1 Quickstart & Verification Guide: Conversational Daily News Digest (`AGY-413-daily-news-digest`)

**Date**: 2026-11-01
**Feature Spec**: [`spec.md`](./spec.md)
**Contracts**: [`contracts/digest-api.md`](./contracts/digest-api.md)

---

## 1. Prerequisites & Environment

Ensure your local `.env` has the standard Atlas runtime variables configured:
- `OPENCODE_API_KEY`, `OPENCODE_PRIMARY_MODEL`, `OPENCODE_FALLBACK_MODEL` (sole completion runtime)
- `EXA_API_KEY` (Exa-only neural search retrieval for Daily Digest)

No new secrets or Cloud Scheduler jobs are required (`FR-011`).

---

## 2. Running the Stack Locally

```bash
# Start full-stack dev server (Express + Vite)
npm run dev
```

1. Sign in and click the **`Digest`** item in the left sidebar navigation.
2. **First Visit of the Day (`FR-010`)**:
   - Observe the loading state while the Account Manager infers your brief from your profile + recent chat turns and curates your daily edition.
   - Verify the rendered stream shows 5–6 primary real source articles with headline, source domain, date, excerpt, and the Account Manager's 1–2 sentence **"Why Atlas picked this"** note.
   - Confirm **zero** category badges (no "Funding", "Macro", "Direct", or "Adjacent" pills) and **zero** numeric match scores appear (`SC-002`).
3. **"See More" Pagination (`FR-010`)**:
   - Scroll to the bottom of the `Digest` stream and click **"See more"**.
   - Verify additional unduplicated articles append smoothly without page reload or duplicate URLs (`SC-005`).
4. **1-Click "Discuss with Atlas" Handoff (`FR-013`, `SC-004`)**:
   - Click **"Discuss with Atlas"** on any article card.
   - Verify the right panel docks alongside the center chat column in `<2s` and Atlas immediately streams a conversational opening referencing that specific article and why it was picked.
5. **Conversational Digest Refresh (`FR-011`)**:
   - In chat, tell Atlas about a new career angle or ask: *"Can you refresh my digest with articles on [new topic]?"*
   - Verify Atlas invokes `refresh_daily_digest` and prepends new unduplicated picks to the top of the `Digest` feed while preserving your earlier articles below.

---

## 3. Automated Quality Gates

```bash
# 1. Type-check & lint gate
npm run lint

# 2. Unit & integration test suite (Vitest)
npm test

# 3. Prompt evaluation suite (Promptfoo — verifies SC-003 >=80% brief & curation rubric)
npm run eval:prompts

# 4. End-to-End Playwright journey (verifies Digest nav, unified stream, See more, and Discuss with Atlas)
npm run test:e2e
```
