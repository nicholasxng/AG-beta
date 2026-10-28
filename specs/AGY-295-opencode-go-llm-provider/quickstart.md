# Quickstart Validation Guide: AGY-295 — Migrate Primary LLM Provider to OpenCode Go

**Branch**: `015-opencode-go-llm-provider` | **Date**: 2026-10-26 | **Spec**: [spec.md](./spec.md)

---

## 1. Prerequisites & Environment Setup

1. Ensure your `.env` file at the repository root includes the OpenCode Go provider variables alongside the existing Gemini grounding/OCR backup variables (see [contracts/llm-provider-and-resume-extraction.md](./contracts/llm-provider-and-resume-extraction.md)):
   ```ini
   LLM_PROVIDER="opencode"
   OPENCODE_API_KEY="<your-opencode-go-api-key>"
   OPENCODE_BASE_URL="https://opencode.ai/inference/go/openai/v1"
   OPENCODE_PRIMARY_MODEL="<your-primary-model-id>"
   OPENCODE_FALLBACK_MODEL="<your-fallback-model-id>"
   RESUME_OCR_MIN_CHARS="150"
   ```
2. If configuring `deepseek-v4.1-flash` as primary or fallback, verify in the OpenCode Console under **Settings › Privacy › Regions** that **Global** is enabled.

---

## 2. Automated Verification Suite (`SC-006`)

Run the mandatory local verification gates in order:

```bash
# 1. Type-check client and server TypeScript
npm run lint

# 2. Run unit and integration test suites (Vitest)
npm test

# 3. Run Playwright E2E user journey tests
npm run test:e2e

# 4. Run Promptfoo evaluation suite through the production callLLM pipeline
npm run eval:prompts
```

**Expected Outcome**:
- `npm run lint` exits `0` with zero TypeScript errors.
- `npm test` exits `0` with all unit/integration tests passing (including `llm.test.ts`, `env.test.ts`, `resume.test.ts`, `AccountPartner.test.ts`, and `onboardingWorkflow.test.ts`).
- `npm run test:e2e` exits `0` across all Playwright journeys.
- `npm run eval:prompts` exits `0` with 100% passing assertions.

---

## 3. End-to-End Behavioral Validation Scenarios

### Scenario A: Fast Local PDF Extraction (`SC-001`)
1. Start the dev server (`npm run dev`).
2. Upload a standard digital PDF resume during onboarding.
3. Inspect server logs:
   - Confirm `[Resume] Extracted PDF text locally via pdf-parse` logs in `< 1000ms` with `0` calls to `[Gemini Multimodal]`.
   - Confirm `ingestResumeNode` completes profile extraction via OpenCode Go in `< 15s` end-to-end.

### Scenario B: Scanned PDF OCR Fallback (`FR-004`)
1. Upload a scanned image-only PDF (or set `RESUME_OCR_MIN_CHARS=999999` temporarily to force OCR fallback).
2. Confirm server logs record `[Resume] Local PDF text below threshold, falling back to Gemini OCR (thinkingLevel: MINIMAL)` and completes extraction in `< 10s`.

### Scenario C: Environment-Driven Model Swap (`SC-003`)
1. Swap `OPENCODE_PRIMARY_MODEL` and `OPENCODE_FALLBACK_MODEL` in `.env` and restart `npm run dev`.
2. Send a chat message in the Account Partner thread.
3. Verify `[LLM Telemetry]` logs reflect the newly configured primary model and include `sessionId: ses_<threadId>` with zero code changes.
