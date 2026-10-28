# Phase 0 Research: AGY-295 — Migrate Primary LLM Provider to OpenCode Go with Environment-Driven Model Configuration

**Branch**: `015-opencode-go-llm-provider` | **Date**: 2026-10-26 | **Spec**: [spec.md](./spec.md)

---

## 1. OpenCode Go Inference Endpoint, Protocol & Header Contract

- **Decision**: Route all standard conversational, structured-extraction, job-scoring, resume-tailoring, simulator, and market-synthesis calls to OpenCode Go's OpenAI-compatible Chat Completions endpoint (`${OPENCODE_BASE_URL}/chat/completions`, where `OPENCODE_BASE_URL` defaults to `https://opencode.ai/inference/go/openai/v1`). Attach `Authorization: Bearer ${OPENCODE_API_KEY}`, `User-Agent: ${OPENCODE_USER_AGENT}` (default `atlas-agent/1.2.0`), and `x-opencode-session: ses_<sessionId>` on every outbound request.
- **Rationale**:
  - Verified against upstream OpenCode Go documentation (`https://opencode.ai/v2/docs/console/go/`, `https://opencode.ai/v2/docs/console/api/inference/`, `https://opencode.ai/v2/docs/console/harnesses/`). Note that `/v2/` is strictly the documentation website prefix; the live inference API uses `/inference/go/openai/v1/chat/completions`.
  - The OpenAI-compatible `/inference/go/openai/v1/chat/completions` protocol supports all target OpenCode Go open-weight models (`deepseek-v4.1-flash`, `glm-5.3-flash`, `minimax-m3.1-flash`, `kimi-k3`, `mimo-v2.6-flash`).
  - Passing a consistent `x-opencode-session: ses_<sessionId>` header maintains upstream cache affinity across consecutive turns in a conversation or background sweep (`FR-003`, `SC-005`), reducing repeated input token cost by 80–98%.
  - Note on workspace privacy: `deepseek-v4.1-flash` requires `Global` region enabled under `Settings › Privacy › Regions` in the OpenCode Console; if blocked by regional settings, our failover chain immediately switches to `OPENCODE_FALLBACK_MODEL` within 200ms and logs an actionable configuration notice.
- **Alternatives Considered**:
  - *Anthropic Messages endpoint (`https://opencode.ai/inference/go/anthropic/v1/messages`)*: Only used by Qwen models on OpenCode Go; would require installing `@langchain/anthropic` and maintaining a third SDK format. Using the OpenAI-compatible endpoint covers five model families with `@langchain/openai@1.4.7` (already present in `package-lock.json`).

---

## 2. Externalized Environment Variable Contract (Zero Hardcoded Model Lock-In)

- **Decision**: Centralize all provider credentials, base URLs, primary/fallback model identifiers, and OCR character thresholds in `src/server/config/models.ts` and `src/server/config/env.ts` (`FR-002`, `SC-003`):
  - Keep `getLlmModels()` returning the existing `{ primary, fallback, grounding }` 3-field shape for strict backward compatibility with `env.test.ts` and existing callers, and expose `getLlmProviderConfig()` (and `resolveLlmProviderConfig(env, overrides)`) returning the full `ProviderConfiguration`:
    - `LLM_PROVIDER`: `'opencode' | 'gemini'` (optional; defaults to `'opencode'` when `OPENCODE_API_KEY` and `OPENCODE_PRIMARY_MODEL` are present, or degrades gracefully to `'gemini'` with a logged configuration notice if OpenCode Go variables are unset, per `spec.md` Edge Case 1).
    - `OPENCODE_API_KEY`: OpenCode Go subscription API key (`opencode_...`, optional in `envSchema` so missing keys trigger graceful fallback to Gemini rather than crash-looping Cloud Run).
    - `OPENCODE_BASE_URL`: Base URL for OpenCode Go OpenAI-compatible inference (default: `https://opencode.ai/inference/go/openai/v1`).
    - `OPENCODE_PRIMARY_MODEL`: Primary model identifier on OpenCode Go, injected via `.env` or Cloud Run environment configuration.
    - `OPENCODE_FALLBACK_MODEL`: Secondary fallback model identifier on OpenCode Go, injected via `.env` or Cloud Run environment configuration.
    - `OPENCODE_USER_AGENT`: Client identification header (default: `atlas-agent/1.2.0`).
    - `RESUME_OCR_MIN_CHARS`: Minimum readable character count from local PDF extraction before invoking multimodal OCR fallback (default: `150`).
    - `GEMINI_API_KEY`, `GEMINI_PRIMARY_MODEL`, `GEMINI_FALLBACK_MODEL`, `GEMINI_GROUNDING_API_KEY`, `GEMINI_GROUNDING_MODEL`: Retained for live Google Search Grounding (`tools: [{ googleSearch: {} }]`), scanned-PDF multimodal OCR fallback, and secondary backup if OpenCode Go is unreachable (`FR-005`).
  - **Cloud Build Manifest Safety (`cloudbuild.yaml`)**: Switch Step 4 from `--set-env-vars` to `--update-env-vars` so Cloud Run deployments never wipe operator-configured `OPENCODE_PRIMARY_MODEL`, `OPENCODE_FALLBACK_MODEL`, or `LLM_PROVIDER` variables in production.
  - **Vitest Isolation (`vitest.setup.ts`)**: After `dotenv.config()`, default `process.env.LLM_PROVIDER = 'gemini'` and `process.env.OPENCODE_API_KEY = ''` so a developer's local `.env` does not alter existing unit tests or trigger MSW unhandled-request errors; OpenCode Go unit tests explicitly opt in via `vi.stubEnv`.
- **Rationale**: Eliminates model lock-in inside TypeScript source files while preserving test isolation and zero-downtime Cloud Run deployments.
- **Alternatives Considered**:
  - *Hardcoding model identifiers in `AccountPartner.ts` and `llm.ts`*: Rejected per user requirement and `SC-003`.

---

## 3. Dual-Layer LLM Architecture (`callLLM` + LangChain `ChatOpenAI` Factory) & Zod v4 Compatibility

- **Decision**:
  1. **Unified `callLLM` / `callLLMWithResponse` Dispatcher (`src/server/lib/llm.ts`)**:
     - Inspects each call to determine the target provider:
       - **Gemini Route**: Selected when `config.tools` includes `googleSearch`, when `prompt` contains multimodal `inlineData` (scanned PDF OCR fallback), when `config.provider === 'gemini'`, or as a last-resort backup if both OpenCode Go primary and fallback models fail.
       - **OpenCode Go Route**: Selected for all standard text, streaming (`onChunk` via SSE `stream: true`), and structured JSON (`responseMimeType === 'application/json'`) calls. Converts `responseSchema` into a system schema instruction + `response_format: { type: 'json_object' }`, and strips markdown code fences (` ```json ... ``` `) before returning (`FR-006`).
     - Also refactor legacy raw `new GoogleGenAI(...)` calls in `src/server/api/routes.ts` (`POST /api/tailor/resume` and `POST /api/chat/partner`) and `src/server/agents/job-finder/scoringEngine.ts` (passing both `primaryModel: models.primary` and `fallbackModel: models.fallback`) to route through `callLLM`.
  2. **LangChain Chat Model Factory for LangGraph (`AccountPartner.ts`)**:
     - Create `createPartnerChatModels()` in `src/server/lib/llm.ts` returning `{ llm, createStructuredLlm, createToolBoundLlm }` that dynamically resolves `getLlmProviderConfig()` at invocation time (preventing module-load singleton pinning on `AccountPartnerWorkflow`).
     - Both `createStructuredLlm(schema, options)` and `createToolBoundLlm(tools)` chain the full three-tier failover: `[openCodePrimary, openCodeFallback, geminiBackupPrimary, geminiBackupFallback]` via `.withFallbacks(...)` across all 7 call sites in `AccountPartner.ts` (`ingestResumeNode`, `synthesizeProfileUpdates`, `semanticGateNode`, `finalizeProfileNode`, `runProfileSynthesis`, `casualChatNode`, and `performSmartMerge`).
  3. **Zod v4 (`zod@4.4.3`) + `@langchain/openai@1.4.7` `withStructuredOutput` & `{ includeRaw: true }` Fix**:
     - Empirical inspection of `node_modules/@langchain/openai@1.4.7` revealed that `ChatOpenAI.withStructuredOutput(schema)` defaults to `method: 'jsonSchema'`, which passes raw Zod v4 AST objects (`{ def: { type: 'object', shape: ... } }`) into `response_format.json_schema.schema` instead of standard JSON Schema.
     - By contrast, `method: 'functionCalling'` converts the Zod v4 schema via `@langchain/core/utils/json_schema`'s `toJsonSchema(schema)` into a valid Draft 2020-12 JSON Schema inside `tools`.
     - Furthermore, some open-weight models occasionally return JSON in `message.content` (sometimes wrapped in markdown code blocks) rather than `tool_calls`. Our `createStructuredLlm(schema, config)` helper:
       1. Uses `method: 'functionCalling'` with `disableStreaming: true` and automatically attaches `tags: ['synthesis_structured_output']` (preventing raw JSON fragments from leaking into `on_chat_model_stream` SSE events in `onboarding.ts`, and adding `{ tags: ['synthesis_structured_output'] }` at `AccountPartner.ts:1157`).
       2. Falls back to sanitizing and parsing `aiMessage.content` via `schema.parse(...)` if `tool_calls` is empty.
       3. Strictly honors `config?.includeRaw === true` (used by `finalizeProfileNode` at `AccountPartner.ts:939` and `runProfileSynthesis` at `AccountPartner.ts:1153`) by returning `{ raw: aiMessage, parsed }` on both the `tool_calls` path and the `aiMessage.content` fallback path.
- **Rationale**: Preserves LangGraph `streamEvents(..., { version: 'v2' })` `on_chat_model_stream` token streaming for `/api/onboarding/stream/:threadId` while guaranteeing 100% compatibility with Zod v4, `{ includeRaw: true }`, and open-weight models on OpenCode Go.
- **Alternatives Considered**:
  - *Using `ChatOpenAI.withStructuredOutput` with default `method: 'jsonSchema'`*: Would fail at runtime on OpenCode Go due to raw Zod v4 AST serialization.

---

## 4. Session Correlation (`AsyncLocalStorage` + `x-opencode-session`) & Operational Telemetry

- **Decision**:
  - Introduce `llmSessionStorage = new AsyncLocalStorage<string>()` and helper `withLlmSession(sessionId, fn)` in `src/server/lib/llm.ts`.
  - Express chat/onboarding routes (`src/server/api/onboarding.ts`: `/upload`, `/init`, `/replace-resume`, `/stream/:threadId`; `src/server/api/routes.ts`: `/chat`, `/chat/resume`, `/workflow/start`, `/workflow/resume`) and background runners (`src/server/agents/job-finder/jobFinderRunner.ts`, `src/server/agents/market-pulse/marketPulseRunner.ts`) wrap execution with the active `threadId` or `runId` (normalized to `ses_<id>`). Inside `AccountPartner.ts`, nodes also pass `config?.configurable?.thread_id` into `withLlmSession` as a direct guard so SSE stream iterations never lose session affinity. If no session context is active, fall back to `'ses_atlas_default'`.
  - A shared `openCodeFetch` interceptor injects `x-opencode-session` and `User-Agent`, measures request latency, extracts token usage (`prompt_tokens`, `completion_tokens`, `prompt_tokens_details.cached_tokens`) and rate-limit/allowance headers, and logs a structured `AllowanceUsageRecord` via Winston (`FR-003`, `FR-007`).
- **Rationale**: Propagates `threadId` automatically through LangGraph nodes and nested `callLLM` calls without polluting every intermediate function signature.
- **Alternatives Considered**:
  - *Threading `sessionId` manually through every function parameter in the codebase*: High-churn across 20+ files; combining `AsyncLocalStorage` with LangGraph `configurable.thread_id` and optional `config.sessionId` override achieves 100% coverage with minimal signature churn.

---

## 5. Local-First PDF Extraction (`pdf-parse` v2.4.5) & Fast Multimodal OCR Fallback

- **Decision**:
  - Scope supported resume uploads strictly to PDF (`application/pdf`, plus `text/plain` for internal test fixtures), removing `.docx` from `src/server/api/lib/resume.ts`, `src/client/hooks/useOnboardingUpload.tsx`, `src/client/components/OnboardingModal.tsx`, and `src/client/components/ProfileEditor.tsx`.
  - Promote `pdf-parse@^2.4.5` and `@langchain/openai@^1.4.7` (already present in `package-lock.json` via `@langchain/community`) to direct `dependencies` in `package.json`, and remove obsolete `@types/pdf-parse@^1.1.5` from `devDependencies` so TypeScript uses `pdf-parse@2.4.5`'s native `.d.ts` definitions.
  - In `src/server/api/lib/resume.ts`, implement `extractResumeText(fileBuffer: Buffer, mimeType: string): Promise<string>`:
    1. Lazy-load `const { PDFParse } = await import('pdf-parse')` inside `extractResumeText` and instantiate `const parser = new PDFParse({ data: fileBuffer })`, calling `const res = await parser.getText({ pageJoiner: '' })` inside `try ... finally { await parser?.destroy(); }` so native addon loading or malformed buffers (such as 8-byte test buffers in `onboarding.test.ts`) never break startup or leak memory under Cloud Run's `512Mi` limit.
    2. Log structured `DocumentExtractionResult` metadata (`{ method, charCount, durationMs }`) via Winston and return `Promise<string>` to callers (`onboarding.ts`).
    3. If `res.text.trim().length >= getLlmProviderConfig().resumeOcrMinChars` (default `150` via `RESUME_OCR_MIN_CHARS`), return the extracted text immediately (`< 100ms`, zero LLM calls).
    4. If local parsing throws or returns `< 150` characters (scanned image-only PDF), invoke `extractResumeWithGemini(fileBuffer, mimeType)` with `thinkingLevel: 'MINIMAL'` (`thinkingBudget: 0`) and `provider: 'gemini'`, completing OCR in 3–5s instead of 60–220s (`FR-004`, `SC-001`).
- **Rationale**: Empirically verified `PDFParse` v2.4.5 in `node_modules` extracts standard PDF text in `< 50ms`. Passing `{ pageJoiner: '' }` suppresses `-- 1 of N --` page markers so blank scanned PDFs accurately report `0` characters and trigger the OCR safety net.
- **Alternatives Considered**:
  - *Calling `pdfParse(buffer)` (v1 API)*: Would throw `TypeError: pdfParse is not a function` because the workspace lockfile uses `pdf-parse@2.4.5` (`PDFParse` class API).
