# Phase 1 Data Model: AGY-295 — Migrate Primary LLM Provider to OpenCode Go with Environment-Driven Model Configuration

**Branch**: `015-opencode-go-llm-provider` | **Date**: 2026-10-26 | **Spec**: [spec.md](./spec.md)

---

## 1. `ProviderConfiguration` (Runtime Environment Model)

Resolved by `getLlmProviderConfig()` in `src/server/config/models.ts` and validated at startup by `src/server/config/env.ts`. Note that `getLlmModels()` continues to return the existing `{ primary, fallback, grounding }` 3-field subset for backward compatibility with existing callers and `env.test.ts`. No hardcoded OpenCode Go model names are embedded in business logic; all model identifiers and thresholds are resolved from environment variables.

| Field | Type | Source Env Var | Default (Dev/Test Safety Net Only) | Validation Rules |
|---|---|---|---|---|
| `provider` | `'opencode' \| 'gemini'` | `LLM_PROVIDER` | `'opencode'` if `OPENCODE_API_KEY` and `OPENCODE_PRIMARY_MODEL` are set, else `'gemini'` | Must be `'opencode'` or `'gemini'`; if `'opencode'` is requested but `OPENCODE_API_KEY` or `OPENCODE_PRIMARY_MODEL` is missing, logs a configuration notice (`logger.warn`) and degrades gracefully to `'gemini'` (`spec.md` Edge Case 1). |
| `openCodeApiKey` | `string \| undefined` | `OPENCODE_API_KEY` | `undefined` | Optional in `envSchema`; required to activate `provider === 'opencode'` |
| `openCodeBaseUrl` | `string` | `OPENCODE_BASE_URL` | `'https://opencode.ai/inference/go/openai/v1'` | Valid HTTPS URL without trailing slash |
| `openCodeUserAgent` | `string` | `OPENCODE_USER_AGENT` | `'atlas-agent/1.2.0'` | Non-empty string |
| `primary` | `string` | `OPENCODE_PRIMARY_MODEL` (or `GEMINI_PRIMARY_MODEL` when `provider === 'gemini'`) | Resolved from env | Non-empty model identifier |
| `fallback` | `string` | `OPENCODE_FALLBACK_MODEL` (or `GEMINI_FALLBACK_MODEL` when `provider === 'gemini'`) | Resolved from env | Non-empty model identifier |
| `geminiBackupPrimary` | `string` | `GEMINI_PRIMARY_MODEL` | `'gemini-3.8-flash'` | Used for OCR fallback & secondary provider failover |
| `geminiBackupFallback` | `string` | `GEMINI_FALLBACK_MODEL` | `'gemini-3.7-flash'` | Used for secondary provider failover |
| `grounding` | `string` | `GEMINI_GROUNDING_MODEL` | `GEMINI_PRIMARY_MODEL` (`'gemini-3.8-flash'`) | Used exclusively for `googleSearch` tool calls |
| `resumeOcrMinChars` | `number` | `RESUME_OCR_MIN_CHARS` | `150` | Integer $\ge 1$ |

---

## 2. `SessionContext` (Request Correlation & Cache Affinity)

Propagated via Node `AsyncLocalStorage<string>` (`llmSessionStorage`), LangGraph `config?.configurable?.thread_id`, or explicit `LLMConfig.sessionId`.

| Field | Type | Format | Purpose |
|---|---|---|---|
| `sessionId` | `string` | `ses_<threadId_or_runId>` | Sent as `x-opencode-session` HTTP header on OpenCode Go requests to preserve multi-turn prompt caching and routing consistency (`FR-003`, `SC-005`). |
| `userAgent` | `string` | `atlas-agent/1.2.0` | Sent as `User-Agent` HTTP header on OpenCode Go requests (`FR-003`). |

---

## 3. `DocumentExtractionResult` (Resume Ingestion Pipeline)

Logged as structured metadata by `extractResumeText(fileBuffer: Buffer, mimeType: string): Promise<string>` in `src/server/api/lib/resume.ts` (which returns `Promise<string>` to callers in `onboarding.ts` for drop-in compatibility).

| Field | Type | Description |
|---|---|---|
| `text` | `string` | Extracted plain-text resume content returned to caller. Empty string if both local PDF extraction and OCR fallback fail. |
| `method` | `'pdf-parse' \| 'gemini-ocr' \| 'plain-text' \| 'failed'` | Logged via Winston to indicate whether text was extracted locally via `PDFParse` (`< 1s`) or via multimodal Gemini OCR fallback (`thinkingLevel: 'MINIMAL'`). |
| `charCount` | `number` | Trimmed character count of the extracted text. |
| `durationMs` | `number` | Wall-clock extraction time in milliseconds for operational logging. |

### State Transitions for Resume Ingestion (`User Story 2`)

```mermaid
stateDiagram-v2
    [*] --> ValidateMime: POST /api/onboarding/upload (application/pdf)
    ValidateMime --> LocalPdfParse: Valid PDF buffer fetched
    ValidateMime --> Reject400: Unsupported MIME type (e.g. .docx)
    LocalPdfParse --> IngestNode: charCount >= RESUME_OCR_MIN_CHARS (default 150)
    LocalPdfParse --> GeminiOcrFallback: charCount < RESUME_OCR_MIN_CHARS or parse error
    GeminiOcrFallback --> IngestNode: OCR text extracted (thinkingLevel = MINIMAL)
    GeminiOcrFallback --> PendingManualFallback: OCR returns empty or fails
    IngestNode --> VerifyingProfile: OpenCode Go structured extraction succeeds
    IngestNode --> PendingManualFallback: Structured extraction fails
```

---

## 4. `AllowanceUsageRecord` (Operational Telemetry)

Logged via Winston (`logger.info('[LLM Telemetry]', record)`) on OpenCode Go responses (`FR-007`).

| Field | Type | Description |
|---|---|---|
| `provider` | `'opencode' \| 'gemini'` | Active inference provider that served the response. |
| `model` | `string` | Configured model identifier used for the attempt. |
| `sessionId` | `string` | Normalized `ses_<id>` correlation identifier. |
| `latencyMs` | `number` | End-to-end request duration in milliseconds. |
| `promptTokens` | `number \| undefined` | Input tokens reported in `usage.prompt_tokens`. |
| `cachedTokens` | `number \| undefined` | Cached input tokens reported in `usage.prompt_tokens_details.cached_tokens`. |
| `completionTokens` | `number \| undefined` | Output tokens reported in `usage.completion_tokens`. |
| `allowanceHeaders` | `Record<string, string> \| undefined` | Rate-limit / subscription allowance headers (`x-ratelimit-*`, `x-opencode-*`) if returned by upstream. |
