# Implementation Plan: AGY-295 — Migrate Primary LLM Provider to OpenCode Go with Environment-Driven Model Configuration

**Branch**: `015-opencode-go-llm-provider` | **Date**: 2026-10-26 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `/specs/AGY-295-opencode-go-llm-provider/spec.md`

---

## Summary

Migrate Atlas's primary LLM execution layer from daily-capped Google Gemini free-tier calls to the subscription-backed **OpenCode Go** OpenAI-compatible inference gateway (`https://opencode.ai/inference/go/openai/v1`), while externalizing all provider credentials, endpoints, primary/fallback model identifiers, and OCR character thresholds into environment variables (`.env` and Cloud Run configuration). Replace slow, quota-burning raw-PDF multimodal Gemini calls on every resume upload with local-first PDF text extraction via `pdf-parse` v2.4.5 (`< 100ms`), retaining Google Gemini strictly for live Google Search Grounding (`tools: [{ googleSearch: {} }]`), scanned-PDF multimodal OCR fallback (`thinkingLevel: 'MINIMAL'`, triggered only when local extraction yields `< RESUME_OCR_MIN_CHARS` characters), and last-resort provider failover.

---

## Technical Context

**Language/Version**: TypeScript ~5.8.2, Node.js 22 (`node:22-alpine` in production container)

**Primary Dependencies**:
- `@langchain/openai@^1.4.7` (promoted to direct dependency in `package.json`; already present in `package-lock.json` for OpenCode Go LangGraph chat, tool-calling, and structured output)
- `pdf-parse@^2.4.5` (promoted to direct dependency in `package.json`; already present in `package-lock.json` for local-first PDF text extraction via `PDFParse`)
- `@google/genai@^2.4.0` & `@langchain/google-genai@^2.1.30` (retained for Google Search Grounding, scanned-PDF multimodal OCR fallback, and secondary provider failover)
- `@langchain/langgraph@^1.3.0`, `@langchain/core@^1.1.46`, `zod@4.4.3`, `express@^4.21.2`, `winston@^3.19.0`

**Storage**: Firebase Firestore (`user_profiles`, `checkpoints`, `seen_jobs`, `market_pulse`) & Firebase Storage (`resumes/{uid}/*` PDFs) — no database schema migrations required.

**Testing**: Vitest 4.1.6 (unit & integration), Playwright 1.60.0 (E2E user journeys), Promptfoo 0.123.0 (`npm run eval:prompts` LLM prompt evaluation suite).

**Target Platform**: Google Cloud Run (`us-central1`, `node:22-alpine` container) + local macOS/Linux development (`npm run dev`).

**Project Type**: Full-stack TypeScript web application (React 19 SPA frontend + Express/LangGraph backend).

**Performance Goals**:
- Local digital PDF resume text extraction: `< 1000ms` p95 (`< 100ms` typical) with `0` external AI calls (`SC-001`).
- End-to-end resume upload + `ingestResumeNode` profile extraction: `< 15s` p95 (down from 4–8 minutes).
- Primary-to-fallback model failover on `429` / `503` / regional privacy error: `< 500ms` (`200ms` reset backoff, `SC-004`).

**Constraints**:
- Zero hardcoded OpenCode Go model identifiers in business logic; all model IDs (`OPENCODE_PRIMARY_MODEL`, `OPENCODE_FALLBACK_MODEL`, `GEMINI_PRIMARY_MODEL`, `GEMINI_FALLBACK_MODEL`, `GEMINI_GROUNDING_MODEL`) and thresholds (`RESUME_OCR_MIN_CHARS`) must resolve from environment variables (`FR-002`, `SC-003`).
- Resume file uploads scoped strictly to PDF (`application/pdf`, plus `text/plain` for internal test fixtures); `.docx` support removed (`Assumption #3`).
- Outbound OpenCode Go requests must carry `x-opencode-session: ses_<id>` and `User-Agent: atlas-agent/1.2.0` (`FR-003`).
- Prohibited identifier invariant: never reference `gemini-2.5` anywhere in code, docs, or tests.

**Scale/Scope**: Single-user cloud-hosted personal career platform on GCP Cloud Run; touches ~12 backend/config/client files and ~6 test/doc/deployment files.

---

## Constitution Check

_GATE: Passed before Phase 0 research and re-verified after Phase 1 design._

| Principle | Status | Verification Notes |
|---|---|---|
| **I. LangGraph Workflow Purity** | ✅ PASS | `AccountPartner.ts` state machine, nodes, conditional edges, and `interruptBefore` breakpoints remain untouched; only the underlying `BaseChatModel` instances (`primaryLlm`, `fallbackLlm`, `llm`) are swapped via a centralized factory (`createPartnerChatModels`). |
| **II. LLM Engineering Rigor** | ✅ PASS | All Zod schemas (`profileSchema`, `gateSchema`, `finalizeSchema`, `RecruitingResponseSchema`, `BatchedEvaluationResponseZodSchema`) remain strictly enforced. `withStructuredOutput` uses `method: 'functionCalling'` + content JSON fallback to ensure clean Draft 2020-12 JSON Schema generation under `zod@4.4.3`, and `callLLM` strips markdown code fences before parsing (`FR-006`). |
| **III. Graceful Degradation & Resilience** | ✅ PASS | Three-tier failover chain: `OPENCODE_PRIMARY_MODEL` → `OPENCODE_FALLBACK_MODEL` (200ms fast failover) → `GEMINI_PRIMARY_MODEL` backup (`FR-005`). Local PDF parsing degrades to Gemini OCR (`thinkingLevel: 'MINIMAL'`), which degrades to `EMPTY_PROFILE` (`status: 'PENDING'`) if unreadable (`FR-004`). |
| **IV. Continuous Refactoring & Decomposition** | ✅ PASS | Consolidates raw `new GoogleGenAI` calls in `src/server/api/routes.ts` (`/api/tailor/resume`, `/api/chat/partner`) and `ChatGoogleGenerativeAI` construction in `AccountPartner.ts` into centralized provider helpers in `src/server/lib/llm.ts` and `src/server/config/models.ts`. |
| **V. Continuous Validation (TDD)** | ✅ PASS | Full verification matrix (`npm run lint`, `npm test`, `npm run test:e2e`, `npm run eval:prompts`) enforced per `SC-006`. |
| **VI. State Management & Render Optimization** | ✅ PASS | No changes to React state stores or SSE client architecture; LangGraph `on_chat_model_stream` token events continue streaming via `/api/onboarding/stream/:threadId`. |
| **VII. Surgical Feature Branching** | ✅ PASS | Scoped strictly to branch `015-opencode-go-llm-provider`. |
| **VIII. Design System Adherence** | ✅ PASS | Only copy/attribute update on file input (`PDF` instead of `PDF / DOCX` in `OnboardingModal.tsx` and `ProfileEditor.tsx`); visual styling untouched. |
| **IX. Phase Retrospective & Ticket Sync** | ✅ PASS | Phase retrospective will be recorded in `tasks.md` upon implementation completion. |

---

## Project Structure

### Documentation (this feature)

```text
specs/AGY-295-opencode-go-llm-provider/
├── spec.md              # Feature specification (WHAT & WHY)
├── plan.md              # This implementation plan (HOW)
├── research.md          # Phase 0 technical decisions & empirical findings
├── data-model.md        # Phase 1 runtime entities & state transitions
├── quickstart.md        # Phase 1 verification & validation guide
├── contracts/           # Phase 1 interface & wire contracts
│   └── llm-provider-and-resume-extraction.md
└── tasks.md             # Phase 2 actionable task list (/speckit-tasks output)
```

### Source Code (repository root)

```text
src/
├── server/
│   ├── config/
│   │   ├── models.ts                          # Central provider, model, base URL & OCR threshold resolver (getLlmModels + getLlmProviderConfig)
│   │   ├── env.ts                             # Startup Zod validation & missing-OpenCode-Go graceful fallback warning
│   │   └── env.test.ts                        # Unit tests for provider/model/threshold resolution & backward compatibility
│   ├── lib/
│   │   ├── llm.ts                             # Dual-provider callLLM/callLLMWithResponse + createPartnerChatModels + AsyncLocalStorage session context
│   │   └── llm.test.ts                        # Unit tests for OpenCode Go routing, Gemini grounding/OCR routing, headers, markdown stripping & failover
│   ├── api/
│   │   ├── onboarding.ts                      # Wrap /upload, /init, /replace-resume, /stream/:threadId in withLlmSession(threadId) & use extractResumeText
│   │   ├── routes.ts                          # Route /api/tailor/resume & /api/chat/partner via callLLM; update /api/models; wrap /api/chat & /api/workflow/* in withLlmSession
│   │   ├── routes.test.ts                     # Update route unit tests for callLLM & /api/models changes
│   │   └── lib/
│   │       ├── resume.ts                      # Lazy PDFParse v2.4.5 extraction + Gemini OCR fallback (thinkingLevel: 'MINIMAL'); PDF-only MIME map
│   │       └── resume.test.ts                 # Unit tests for fast digital PDF extraction, <150 char OCR fallback, and .docx rejection
│   └── agents/
│       ├── account-partner/
│       │   ├── AccountPartner.ts              # Use createPartnerChatModels() (llm, createStructuredLlm, createToolBoundLlm) & tag regenLlm.invoke
│       │   └── AccountPartner.test.ts         # Update mocks to support provider factory
│       ├── onboardingWorkflow.test.ts         # Update mocks to support provider factory
│       ├── job-finder/
│       │   ├── jobFinderRunner.ts             # Wrap discovery run in withLlmSession(runId)
│       │   └── scoringEngine.ts               # Pass both primaryModel & fallbackModel from getLlmModels() for batched JSON scoring
│       └── market-pulse/
│           └── marketPulseRunner.ts           # Wrap sweep run in withLlmSession(runId)
├── client/
│   ├── hooks/
│   │   ├── useOnboardingUpload.tsx            # Restrict client file validation to PDF only (.pdf / application/pdf)
│   │   └── useOnboardingUpload.test.tsx       # Update file-type validation unit test
│   └── components/
│       ├── OnboardingModal.tsx                # Update file input accept attribute & label to PDF only
│       └── ProfileEditor.tsx                  # Update file input accept attribute to .pdf
vitest.setup.ts                                # Default LLM_PROVIDER='gemini' & OPENCODE_API_KEY='' after dotenv.config() for unit test isolation
evals/
└── providers/
    └── recruiterProvider.ts                   # Uses callLLM + getLlmModels() (automatically inherits OpenCode Go config)
.env.example                                   # Document LLM_PROVIDER, OPENCODE_*, RESUME_OCR_MIN_CHARS, and GEMINI_* vars
cloudbuild.yaml                                # Use --update-env-vars in Step 4 so operator OPENCODE_* vars on Cloud Run are preserved
AGENTS.md                                      # Align LLM Runtime Models section with hybrid OpenCode Go + Gemini grounding/OCR architecture (FR-008)
docs/
└── deployment/
    └── gcp-cloud-run.md                       # Document OpenCode Go Secret Manager & Cloud Run env var configuration (FR-008)
```

**Structure Decision**: Existing single-repo full-stack layout (`src/server/` + `src/client/`). All LLM provider logic remains centralized in `src/server/config/models.ts` and `src/server/lib/llm.ts` so agent nodes and route handlers stay provider-agnostic.

---

## Architectural Design Details

### 1. Environment & Model Resolution (`src/server/config/models.ts`, `src/server/config/env.ts`, `vitest.setup.ts`, `cloudbuild.yaml`)
- **Interface Segregation for Backward Compatibility**:
  - `getLlmModels(overrides)` continues to return `{ primary, fallback, grounding }` (`LlmModelConfig`), preserving 100% compatibility with existing callers and `src/server/config/env.test.ts`.
  - `getLlmProviderConfig(overrides)` (backed by pure `resolveLlmProviderConfig(env, overrides)`) returns the full `LlmProviderConfig`:
    - `provider`: `'opencode' | 'gemini'` — resolves `'opencode'` when `env.LLM_PROVIDER !== 'gemini'` AND both `env.OPENCODE_API_KEY` and `env.OPENCODE_PRIMARY_MODEL` are non-empty; if `env.LLM_PROVIDER === 'opencode'` (or unset) and `OPENCODE_API_KEY` / `OPENCODE_PRIMARY_MODEL` are missing, logs a clear configuration notice (`logger.warn`) and falls back to `'gemini'` (`spec.md` Edge Case 1).
    - `primary`: When `provider === 'opencode'`, resolves `overrides.primary || env.OPENCODE_PRIMARY_MODEL`. When `provider === 'gemini'`, resolves `overrides.primary || env.GEMINI_PRIMARY_MODEL || DEFAULT_GEMINI_PRIMARY_MODEL`.
    - `fallback`: When `provider === 'opencode'`, resolves `overrides.fallback || env.OPENCODE_FALLBACK_MODEL || env.OPENCODE_PRIMARY_MODEL`. When `provider === 'gemini'`, resolves `overrides.fallback || env.GEMINI_FALLBACK_MODEL || DEFAULT_GEMINI_FALLBACK_MODEL`.
    - `grounding`: Always resolves `overrides.grounding || env.GEMINI_GROUNDING_MODEL || env.GEMINI_PRIMARY_MODEL || DEFAULT_GEMINI_GROUNDING_MODEL` (Google Search Grounding always uses Gemini).
    - `geminiBackupPrimary` / `geminiBackupFallback`: Always resolves `env.GEMINI_PRIMARY_MODEL || DEFAULT_GEMINI_PRIMARY_MODEL` and `env.GEMINI_FALLBACK_MODEL || DEFAULT_GEMINI_FALLBACK_MODEL` for OCR fallback and secondary provider failover.
    - `openCodeBaseUrl`: `(env.OPENCODE_BASE_URL || 'https://opencode.ai/inference/go/openai/v1').replace(/\/+$/, '')`.
    - `openCodeUserAgent`: `env.OPENCODE_USER_AGENT || 'atlas-agent/1.2.0'`.
    - `resumeOcrMinChars`: Parsed positive integer from `env.RESUME_OCR_MIN_CHARS` (default `150`).
- **Vitest Isolation (`vitest.setup.ts`)**:
  - Immediately after `dotenv.config()`, set `process.env.LLM_PROVIDER = 'gemini'` and `process.env.OPENCODE_API_KEY = ''` so a developer's local `.env` never alters existing Gemini-mocked unit tests or triggers MSW unhandled-request errors. OpenCode Go unit tests opt in explicitly via `vi.stubEnv`.
- **Cloud Build Deployment Safety (`cloudbuild.yaml`)**:
  - Switch Step 4 (`gcloud run deploy`) from `--set-env-vars` to `--update-env-vars` so continuous deployments never wipe operator-configured `OPENCODE_PRIMARY_MODEL`, `OPENCODE_FALLBACK_MODEL`, or `LLM_PROVIDER` variables on Cloud Run (`SC-003`).

### 2. Dual-Provider `callLLM` & `createPartnerChatModels` (`src/server/lib/llm.ts`)
- **Session Context (`AsyncLocalStorage`)**:
  - `withLlmSession(sessionId: string, fn: () => Promise<T>): Promise<T>` stores normalized `ses_${sessionId.replace(/^ses_/, '')}` in `AsyncLocalStorage`.
  - Wrapped around `/upload`, `/init`, `/replace-resume`, and `/stream/:threadId` in `src/server/api/onboarding.ts`, `/chat`, `/chat/resume`, `/workflow/start`, and `/workflow/resume` in `src/server/api/routes.ts`, and background runs in `jobFinderRunner.ts` and `marketPulseRunner.ts`. Inside `AccountPartner.ts` nodes, `config?.configurable?.thread_id` is also passed as a direct fallback if `AsyncLocalStorage` context is absent.
  - `getActiveSessionId(explicitSessionId?: string): string` returns normalized `explicitSessionId` → `llmSessionStorage.getStore()` → `'ses_atlas_default'`.
- **Provider Routing Rules in `executeLLMWithResponse`**:
  - Force **Gemini** (`@google/genai`) when:
    1. `config.provider === 'gemini'`, OR
    2. `Array.isArray(config.tools) && config.tools.some((t) => t.googleSearch !== undefined)`, OR
    3. `Array.isArray(prompt) && prompt.some((p) => p?.inlineData || p?.parts?.some((sub: any) => sub?.inlineData))` (multimodal binary input), OR
    4. Resolved `provider === 'gemini'` (unless `config.openCodeApiKey` is explicitly passed).
  - Otherwise execute against **OpenCode Go** (`POST ${openCodeBaseUrl}/chat/completions`):
    - Inject headers `Authorization: Bearer ${openCodeApiKey}`, `Content-Type: application/json`, `User-Agent: ${openCodeUserAgent}`, `x-opencode-session: ${sessionId}`.
    - Convert `prompt` (string or role/content array) into OpenAI `messages`.
    - When `config.responseMimeType === 'application/json'`, set `response_format: { type: 'json_object' }`, auto-cap `max_tokens: 4096` (unless `config.maxOutputTokens` is specified), and if `config.responseSchema` is provided, prepend a system instruction embedding the JSON schema contract.
    - When streaming (`onChunk && !isStructuredOutput`), send `stream: true`, parse SSE `data: ...` frames, invoke `onChunk(deltaContent)`, and apply the existing `detectRepetition` guard.
    - Strip markdown code fences (`sanitizeJsonOutput`) when `isStructuredOutput` is true before returning `text`.
    - Emit structured telemetry log (`[LLM Telemetry]`) with `provider`, `model`, `sessionId`, `latencyMs`, token usage (`prompt_tokens`, `cached_tokens`, `completion_tokens`), and any `x-ratelimit-*` / `x-opencode-*` headers.
    - If both OpenCode Go `primary` and `fallback` fail and `GEMINI_API_KEY` is configured, automatically execute a final backup attempt via `executeGeminiLLM` using `geminiBackupPrimary` (`FR-005`, User Story 1 Scenario 3).
- **LangChain Model Factory (`createPartnerChatModels`)**:
  - Used by `AccountPartner.ts` (`createOnboardingWorkflow` and `performSmartMerge`) and resolves provider config dynamically per invocation so the module-scoped `AccountPartnerWorkflow` singleton always reflects current environment variables (`SC-003`).
  - Exposes `{ llm, createStructuredLlm, createToolBoundLlm }`:
    - `llm`: Plain-text / streaming chat model chaining `[openCodePrimary, openCodeFallback, geminiBackupPrimary, geminiBackupFallback]` (or `[geminiPrimary, geminiFallback]` when `provider === 'gemini'`).
    - `createStructuredLlm(schema, options)`: Chains structured output across all tiers (`[openCodePrimary, openCodeFallback, geminiBackupPrimary, geminiBackupFallback]`). On OpenCode Go `ChatOpenAI` instances:
      1. Uses `method: 'functionCalling'` with `disableStreaming: true` (avoiding `@langchain/openai@1.4.7`'s raw Zod v4 AST bug in `method: 'jsonSchema'`).
      2. Automatically merges `tags: ['synthesis_structured_output']` (and adds `{ tags: ['synthesis_structured_output'] }` to `regenLlm.invoke` at `AccountPartner.ts:1157`) so structured JSON chunks never leak into `on_chat_model_stream` SSE responses.
      3. Includes a resilient fallback parser that strips markdown fences and parses `aiMessage.content` via `schema.parse(...)` if an open-weight model emits JSON in `content` instead of `tool_calls`.
      4. Strictly preserves `{ raw: aiMessage, parsed }` when `options?.includeRaw === true` (required by `finalizeProfileNode` at `AccountPartner.ts:939` and `runProfileSynthesis` at `AccountPartner.ts:1153`).
    - `createToolBoundLlm(tools)`: Chains `.bindTools(tools)` across `[openCodePrimary, openCodeFallback, geminiBackupPrimary, geminiBackupFallback]` for `casualChatNode` (`AccountPartner.ts:1300–1310`).

### 3. Local-First PDF Extraction with OCR Safety Net (`src/server/api/lib/resume.ts`)
- Remove `.docx` from `SUPPORTED_MIME_TYPES` (leaving `'application/pdf'` and `'text/plain'`).
- Implement `extractResumeText(fileBuffer: Buffer, mimeType: string): Promise<string>`:
  1. If `mimeType === 'text/plain'`, return `fileBuffer.toString('utf-8')`.
  2. If `mimeType === 'application/pdf'`:
     - Lazy-load `const { PDFParse } = await import('pdf-parse')` (`v2.4.5`) and instantiate `const parser = new PDFParse({ data: fileBuffer })`.
     - Call `const parsed = await parser.getText({ pageJoiner: '' })` inside `try ... finally { await parser?.destroy(); }` so memory is always freed and malformed test buffers (e.g., 8-byte `ArrayBuffer(8)` in `onboarding.test.ts`) never leak resources.
     - If `parsed.text.trim().length >= getLlmProviderConfig().resumeOcrMinChars` (default `150`), log `DocumentExtractionResult` metadata (`{ method: 'pdf-parse', charCount, durationMs }`) via Winston and return `parsed.text.trim()`.
     - Otherwise (or if `PDFParse` throws on a malformed/scanned stream), log `[Resume] Local PDF extraction yielded insufficient text (< threshold); falling back to Gemini OCR` and call `extractResumeWithGemini(fileBuffer, mimeType)`.
- Update `extractResumeWithGemini` to explicitly pass `provider: 'gemini'`, `primaryModel: getLlmProviderConfig().geminiBackupPrimary`, `fallbackModel: getLlmProviderConfig().geminiBackupFallback`, and `thinkingLevel: 'MINIMAL'` (`thinkingBudget: 0`).
- Keep `extractResumeWithGemini` exported alongside `extractResumeText` so existing direct unit tests for the OCR helper continue to pass while `onboarding.ts` calls `extractResumeText`.

---

## Complexity Tracking

> No Constitution Check violations. No complexity exceptions required.
