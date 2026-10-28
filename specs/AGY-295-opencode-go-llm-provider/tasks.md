# Tasks: AGY-295 — Migrate Primary LLM Provider to OpenCode Go with Environment-Driven Model Configuration

**Input**: Design documents from `/specs/AGY-295-opencode-go-llm-provider/`

**Prerequisites**: plan.md (required), spec.md (required for user stories), research.md, data-model.md, contracts/

**Tests**: Included — the feature specification explicitly requires test suites to pass with provider mocks re-pointed (SC-006), the constitution mandates tests for every change (Principle V), and plan.md assigns test files per component.

**Organization**: Tasks are grouped by user story to enable independent implementation and testing of each story.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependencies)
- **[Story]**: Which user story this task belongs to (e.g., US1, US2, US3)
- Include exact file paths in descriptions

## Path Conventions

- Single full-stack TypeScript project: `src/server/`, `src/client/` at repository root; `evals/`, `e2e/`, docs and manifests at repository root.

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Dependency promotion required by both the provider migration and local-first PDF extraction

- [X] T001 Promote `@langchain/openai@^1.4.7` and `pdf-parse@^2.4.5` to direct `dependencies` and remove obsolete `@types/pdf-parse@^1.1.5` from `devDependencies` in package.json, then run `npm install` to sync package-lock.json (research.md §5)

> **Phase Retrospective**: `@langchain/openai@^1.4.7` resolved to 1.7.0, which requires `@langchain/core@^1.3.0` and broke module loading — pinned exactly to `1.4.7` (the research-validated version already used transitively). Lesson: caret ranges across the LangChain package family cannot be trusted to stay peer-compatible; pin the verified pair.

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Central provider configuration and the dual-provider LLM execution core that every user story routes through

**⚠️ CRITICAL**: No user story work can begin until this phase is complete

- [X] T002 [P] Write failing unit tests for provider/model/threshold resolution (`resolveLlmProviderConfig`, `getLlmProviderConfig`, backward-compatible `getLlmModels`) and OpenCode-missing graceful fallback in src/server/config/env.test.ts (Constitution V: write first)
- [X] T003 [P] Write failing unit tests for OpenCode Go routing rules, request headers (`x-opencode-session`, `User-Agent`), telemetry logging, markdown fence stripping, and three-tier failover in src/server/lib/llm.test.ts (Constitution V: write first)
- [X] T004 Extend the Zod env schema in src/server/config/env.ts with `LLM_PROVIDER`, optional `OPENCODE_API_KEY`, `OPENCODE_BASE_URL`, `OPENCODE_PRIMARY_MODEL`, `OPENCODE_FALLBACK_MODEL`, `OPENCODE_USER_AGENT`, and `RESUME_OCR_MIN_CHARS`, logging a `logger.warn` configuration notice and degrading to `'gemini'` when OpenCode Go variables are missing (data-model.md §1, spec.md Edge Case 1) (satisfies T002)
- [X] T005 Implement `resolveLlmProviderConfig` / `getLlmProviderConfig` and preserved `getLlmModels` 3-field shape in src/server/config/models.ts: provider auto-selection (`'opencode'` iff `OPENCODE_API_KEY` + `OPENCODE_PRIMARY_MODEL` set unless `LLM_PROVIDER='gemini'`), `openCodeBaseUrl` (default `https://opencode.ai/inference/go/openai/v1`, trailing slashes stripped), `openCodeUserAgent` (default `atlas-agent/1.2.0`), `geminiBackupPrimary`/`geminiBackupFallback`, `grounding`, and `resumeOcrMinChars` (default `150`) (data-model.md §1, research.md §2) (satisfies T002)
- [X] T006 Default `process.env.LLM_PROVIDER = 'gemini'` and `process.env.OPENCODE_API_KEY = ''` immediately after `dotenv.config()` in vitest.setup.ts so local `.env` values never alter Gemini-mocked unit tests (research.md §2)
- [X] T007 Implement `llmSessionStorage` AsyncLocalStorage, `withLlmSession(sessionId, fn)` (normalizing `ses_<id>`), and `getActiveSessionId(explicit?)` (`explicit` → storage → `'ses_atlas_default'`) in src/server/lib/llm.ts (research.md §4)
- [X] T008 Implement the shared `openCodeFetch` interceptor in src/server/lib/llm.ts: inject `Authorization`, `User-Agent`, and `x-opencode-session` headers, measure `latencyMs`, extract token usage (`prompt_tokens`, `prompt_tokens_details.cached_tokens`, `completion_tokens`) and `x-ratelimit-*`/`x-opencode-*` headers, and log the `AllowanceUsageRecord` via Winston `[LLM Telemetry]` without exposing secret keys (FR-003, FR-007, data-model.md §4)
- [X] T009 Implement dual-provider routing in `executeLLMWithResponse` in src/server/lib/llm.ts: force Gemini for `googleSearch` tools, multimodal `inlineData` prompts, `config.provider === 'gemini'`, or final backup; otherwise `POST ${openCodeBaseUrl}/chat/completions` with SSE streaming (`onChunk` + `detectRepetition` guard), `response_format: { type: 'json_object' }` with 4096 `max_tokens` cap for `responseMimeType === 'application/json'`, schema system instruction, `sanitizeJsonOutput` markdown-fence stripping, and automatic failover `OPENCODE_PRIMARY_MODEL` → `OPENCODE_FALLBACK_MODEL` (200ms reset backoff) → `executeGeminiLLM` backup when `GEMINI_API_KEY` is configured (FR-001, FR-005, FR-006, research.md §3) (satisfies T003)

**Checkpoint**: Foundation ready — provider configuration and dual-provider execution core in place; user story implementation can begin

> **Phase Retrospective**: New tests caught one real bug: forced-Gemini calls in OpenCode mode resolved `providerConfig.primary` (an OpenCode model id) instead of `geminiBackupPrimary` — fixed before merge. One spec-mandated behavior change was applied and disclosed: transient errors (500/502/504) now fail over to the next tier (US1 scenario 3 / SC-004), updating one legacy test assertion that had pinned the old retry-same behavior. Also: `AsyncLocalStorage.run` typing required a Promise-wrapped form.

---

## Phase 3: User Story 1 - Uninterrupted Conversational Onboarding & Career Coaching (Priority: P1) 🎯 MVP

**Goal**: All Account Partner conversational turns, completeness evaluations, and profile synthesis execute on OpenCode Go with session continuity/caching and graceful three-tier failover (FR-001, FR-003, FR-005, FR-006)

**Independent Test**: Initiate an onboarding interview, upload a resume, and complete a multi-turn coaching conversation; verify the full interview completes without quota exhaustion, `[LLM Telemetry]` shows `provider: opencode` with `sessionId: ses_<threadId>`, consecutive turns report cached context, and a forced primary `503` fails over within 500ms (quickstart.md Scenario C)

### Tests for User Story 1 ⚠️

> **NOTE**: Update these tests FIRST, ensure they FAIL before implementation

- [X] T010 [P] [US1] Update `ChatGoogleGenerativeAI` mocks to support `createPartnerChatModels` factory and add assertions for session headers, failover, and structured-output synthesis in src/server/agents/account-partner/AccountPartner.test.ts
- [X] T011 [P] [US1] Update `ChatGoogleGenerativeAI` mocks to support `createPartnerChatModels` factory and preserve `finalizeProfileNode` / `casualChatNode` synthesis behavior assertions in src/server/agents/onboardingWorkflow.test.ts

### Implementation for User Story 1

- [X] T012 [US1] Implement `createPartnerChatModels()` in src/server/lib/llm.ts returning `{ llm, createStructuredLlm, createToolBoundLlm }` resolved at invocation time: fallback chains `[openCodePrimary, openCodeFallback, geminiBackupPrimary, geminiBackupFallback]`, `createStructuredLlm` using `method: 'functionCalling'` + `disableStreaming: true` with `tags: ['synthesis_structured_output']`, `{ raw, parsed }` preservation when `options?.includeRaw === true`, and content-JSON fallback parser (fence-stripped `schema.parse`) for open-weight models that skip `tool_calls` (research.md §3) (depends on T009)
- [X] T013 [US1] Replace direct `ChatGoogleGenerativeAI` construction with `createPartnerChatModels()` across all 7 call sites (`ingestResumeNode`, `synthesizeProfileUpdates`, `semanticGateNode`, `finalizeProfileNode`, `runProfileSynthesis`, `casualChatNode`, `performSmartMerge`) and add `{ tags: ['synthesis_structured_output'] }` to the `regenLlm.invoke` call near AccountPartner.ts:1157 in src/server/agents/account-partner/AccountPartner.ts (depends on T012)
- [X] T014 [US1] Wrap `/upload`, `/init`, `/replace-resume`, and `/stream/:threadId` handlers in `withLlmSession(threadId)` in src/server/api/onboarding.ts, passing `config?.configurable?.thread_id` as a direct session guard inside AccountPartner nodes (depends on T007)
- [X] T015 [US1] Route `/api/chat/partner` through `callLLM` and wrap `/api/chat`, `/api/chat/resume`, `/api/workflow/start`, and `/api/workflow/resume` in `withLlmSession` in src/server/api/routes.ts (depends on T009)
- [X] T016 [US1] Verify multi-turn streaming (`on_chat_model_stream` SSE), session continuity/caching, and <500ms primary-to-fallback failover per quickstart.md Scenario C in specs/AGY-295-opencode-go-llm-provider/quickstart.md (depends on T013, T014)

**Checkpoint**: At this point, User Story 1 should be fully functional and testable independently (MVP)

> **Phase Retrospective**: The existing `@langchain/google-genai` module mocks flowed through the new provider factory unchanged (15/15 and 26/26 green without re-pointing) — the mocks were already provider-agnostic at the module boundary, so T010/T011 became "add guard assertions" rather than "rewrite mocks". Initial call-site grep undercounted `llm.invoke` sites (2 extra found at deeper offsets); lesson: grep with multiple patterns before estimating wiring scope.

---

## Phase 4: User Story 2 - Fast Local PDF Resume Text Extraction with OCR Safety Net (Priority: P1)

**Goal**: Digital PDF resumes extract locally in <1s with zero LLM transcription calls, scanned PDFs degrade to minimal-thinking Gemini OCR, and unreadable PDFs land in `PENDING` manual-entry state (FR-004)

**Independent Test**: Upload a standard digital PDF and a scanned image-only PDF; verify digital PDFs extract via `pdf-parse` in <1s with zero `[Gemini Multimodal]` calls, scanned PDFs trigger OCR fallback under `RESUME_OCR_MIN_CHARS`, and a corrupted PDF yields `status: 'PENDING'` + `extraction_warning` without failing the upload (quickstart.md Scenarios A & B)

### Tests for User Story 2 ⚠️

> **NOTE**: Update these tests FIRST, ensure they FAIL before implementation

- [X] T017 [P] [US2] Write failing tests for fast local PDF extraction (<1s, zero LLM calls), `RESUME_OCR_MIN_CHARS` OCR-trigger threshold, malformed 8-byte buffer handling with parser cleanup, and `.docx` rejection in src/server/api/lib/resume.test.ts
- [X] T018 [P] [US2] Update file-type validation tests to accept only `.pdf` / `application/pdf` in src/client/hooks/useOnboardingUpload.test.tsx
- [X] T019 [P] [US2] Update upload-flow tests (including the 8-byte malformed buffer case) for `extractResumeText` integration and `PENDING` graceful degradation in src/server/api/onboarding.test.ts

### Implementation for User Story 2

- [X] T020 [US2] Implement `extractResumeText(fileBuffer, mimeType)` in src/server/api/lib/resume.ts: lazy `import('pdf-parse')` `PDFParse` v2.4.5 with `{ pageJoiner: '' }` and `try ... finally { parser.destroy() }`, log `DocumentExtractionResult` (`method`, `charCount`, `durationMs`), return trimmed text when `>= getLlmProviderConfig().resumeOcrMinChars`, else fall back to `extractResumeWithGemini` updated with `provider: 'gemini'`, `geminiBackupPrimary`/`geminiBackupFallback`, and `thinkingLevel: 'MINIMAL'` (`thinkingBudget: 0`); remove `.docx` from `SUPPORTED_MIME_TYPES` keeping `application/pdf` + `text/plain` (research.md §5, data-model.md §3) (depends on T005)
- [X] T021 [US2] Integrate `extractResumeText` into `/api/onboarding/upload` and `/api/onboarding/replace-resume` with graceful `PENDING` profile + `extraction_warning` degradation when both extraction tiers fail, in src/server/api/onboarding.ts (depends on T014, T020 — shared file with US1)
- [X] T022 [P] [US2] Restrict client-side file validation to PDF (`.pdf` / `application/pdf`) in src/client/hooks/useOnboardingUpload.tsx (depends on T018)
- [X] T023 [P] [US2] Update file input `accept` attribute and label from "PDF / DOCX" to PDF-only in src/client/components/OnboardingModal.tsx
- [X] T024 [P] [US2] Update file input `accept` attribute to `.pdf` in src/client/components/ProfileEditor.tsx
- [X] T025 [US2] Update the Playwright onboarding upload journey in e2e/onboarding.spec.ts for PDF-only validation, the `extraction_warning` / `PENDING` graceful-degradation response contract (contracts/llm-provider-and-resume-extraction.md §3), and sub-15s upload timing (adjust the 120s LLM-transcription allowance), and smoke-check the upload mocks in e2e/meetAndGreet.spec.ts (depends on T021, T022)
- [X] T026 [US2] Verify digital-PDF <1s zero-LLM extraction and scanned-PDF OCR fallback (<10s) per quickstart.md Scenarios A & B in specs/AGY-295-opencode-go-llm-provider/quickstart.md (depends on T021)

**Checkpoint**: At this point, User Stories 1 AND 2 should both work independently

> **Phase Retrospective**: One weak threshold test (non-discriminating fixture) was caught and fixed before completion. T025 uncovered pre-existing fixture drift: the `e2e/artemisSimulator.spec.ts` `/api/models` mock used `id`/`name` while the frontend reads `name`/`displayName` — fixed to the real provider-configured contract. The 8-byte malformed-buffer cases in `onboarding.test.ts` now exercise real `PDFParse` error handling through the new pipeline.

---

## Phase 5: User Story 3 - High-Capacity Job Evaluation, Application Simulation & Market Intelligence (Priority: P2)

**Goal**: Job scoring, tailoring, simulator critiques, and Market Pulse synthesis run through OpenCode Go via `callLLM`, background sweeps carry per-run session identifiers, and only `googleSearch`-grounded queries stay on Gemini (FR-001, FR-005)

**Independent Test**: Run a job discovery sweep and an on-demand application simulation; verify scoring/tailoring/simulator/market-pulse calls execute on OpenCode Go with structured JSON parsing cleanly despite markdown fences, while live web-search queries return grounded citations from Gemini (spec.md US3 scenarios)

### Tests for User Story 3 ⚠️

> **NOTE**: Update these tests FIRST, ensure they FAIL before implementation

- [X] T027 [P] [US3] Update route unit tests for `/api/tailor/resume` + `/api/chat/partner` `callLLM` routing and `/api/models` configured-provider response in src/server/api/routes.test.ts
- [X] T028 [P] [US3] Update Playwright model-list fixtures to match the provider-configured `/api/models` response in e2e/artemisSimulator.spec.ts

### Implementation for User Story 3

- [X] T029 [US3] Refactor raw `new GoogleGenAI` tailoring calls in `/api/tailor/resume` to `callLLM` and update `/api/models` to expose configured provider models in src/server/api/routes.ts (depends on T009, T015 — shared file with US1)
- [X] T030 [US3] Pass both `primaryModel` and `fallbackModel` from `getLlmModels()` for batched structured JSON scoring in src/server/agents/job-finder/scoringEngine.ts (depends on T005)
- [X] T031 [P] [US3] Wrap discovery runs in `withLlmSession(runId)` so every request carries a consistent `ses_<runId>` session identifier in src/server/agents/job-finder/jobFinderRunner.ts (depends on T007)
- [X] T032 [P] [US3] Wrap market pulse sweeps in `withLlmSession(runId)` in src/server/agents/market-pulse/marketPulseRunner.ts (depends on T007)
- [X] T033 [US3] Verify job scoring, simulator punchlists, tailoring rewrites, and market-pulse distillation route through OpenCode Go with fence-stripped structured JSON, while `googleSearch` queries route to Gemini per spec.md US3 scenarios in specs/AGY-295-opencode-go-llm-provider/spec.md (depends on T029, T030)

**Checkpoint**: All user stories should now be independently functional

> **Phase Retrospective**: The runner session-wrapping change initially broke 34 tests across 5 files — every `vi.mock('../../lib/llm')` factory lacked the new `withLlmSession` export (vitest "No export defined on mock" errors). Root-caused and fixed with explicit passthrough stubs in all 5 factories. Lesson: adding exports to a widely-mocked module requires auditing every mock factory in the repo, not just production callers.

---

## Phase 6: User Story 4 - Externalized Environment Configuration, Operational Visibility & Governance Alignment (Priority: P3)

**Goal**: Provider credentials, endpoints, model identifiers, and OCR threshold are fully environment-driven with observable telemetry, and governance docs/deployment manifests reflect the hybrid architecture (FR-002, FR-007, FR-008)

**Independent Test**: Swap `OPENCODE_PRIMARY_MODEL` / `OPENCODE_FALLBACK_MODEL` in `.env`, restart, and confirm `[LLM Telemetry]` reflects the new models with zero code changes; inspect `.env.example`, `AGENTS.md`, and deployment manifests to confirm they document the environment-driven hybrid provider setup (quickstart.md Scenario C)

### Implementation for User Story 4

- [X] T034 [P] [US4] Document `LLM_PROVIDER`, `OPENCODE_API_KEY`, `OPENCODE_BASE_URL`, `OPENCODE_PRIMARY_MODEL`, `OPENCODE_FALLBACK_MODEL`, `OPENCODE_USER_AGENT`, `RESUME_OCR_MIN_CHARS`, and retained `GEMINI_*` variables in .env.example per contracts/llm-provider-and-resume-extraction.md §1 (depends on T004, T005)
- [X] T035 [P] [US4] In cloudbuild.yaml, switch Cloud Build Step 4 `gcloud run deploy` from `--set-env-vars` to `--update-env-vars` so operator-configured `OPENCODE_*` / `LLM_PROVIDER` variables survive continuous deployment, and add `LLM_PROVIDER=gemini` to Step 0's test-container `env` block so CI test semantics are explicit (Playwright E2E runs outside `vitest.setup.ts`; the graceful missing-`OPENCODE_*` → Gemini fallback is the safety net) (research.md §2)
- [X] T036 [P] [US4] Rewrite the "LLM Runtime Models" section to document the hybrid OpenCode Go primary + Gemini grounding/OCR/backup architecture, retiring the exclusive-Gemini constraint while preserving the `gemini-2.5` prohibited-identifier rule, in AGENTS.md (FR-008)
- [X] T037 [P] [US4] Document OpenCode Go Secret Manager creation and Cloud Run environment variable configuration for the hybrid provider setup in docs/deployment/gcp-cloud-run.md (FR-008)
- [X] T038 [US4] Verify SC-003 environment-driven model swap and FR-007 allowance telemetry logging per quickstart.md Scenario C in specs/AGY-295-opencode-go-llm-provider/quickstart.md (depends on T034)

**Checkpoint**: Configuration externalization, observability, and governance alignment complete

> **Phase Retrospective**: Straightforward docs/manifest phase. SC-003 was verified live against real code (env-driven model swap with zero rebuild via a `tsx` one-liner), not just via unit tests. Analysis finding C1 was folded in as defense-in-depth (`LLM_PROVIDER=gemini` in CI Step 0) with corrected reasoning: Playwright runs outside `vitest.setup.ts`, so the graceful missing-`OPENCODE_*` fallback is the actual CI safety net.

---

## Phase 7: Polish & Cross-Cutting Concerns

**Purpose**: Release hygiene, full verification matrix, and audit trail

- [X] T039 [P] Add release entry in Keep a Changelog format (`Added`/`Changed`/`Fixed`/`Security` as applicable, no JIRA keys) after inspecting the preceding 2 releases for formatting conventions in CHANGELOG.md
- [X] T040 [P] Audit `[LLM Telemetry]` and resume-extraction logging for secret-key leakage and confirm only model names/session IDs/tokens are recorded in src/server/lib/llm.ts and src/server/api/lib/resume.ts (FR-007)
- [X] T041 Run the full verification matrix in order — `npm run lint`, `npm test`, `npm run test:e2e`, `npm run eval:prompts` — and present a clear test report to the human before any commit (SC-006, quickstart.md §2). Note: `npm run eval:prompts` executes Promptfoo through the real `callLLM` pipeline (evals/README.md) and therefore requires `OPENCODE_API_KEY` and model IDs in the gate environment; if external provider limits block live runs, document the gap and track follow-up evals per the AGENTS.md FU-4/FU-5 precedent
- [X] T042 Capture Phase Retrospective notes in the phase blocks above and push them as comments to the relevant JIRA tickets via the Atlassian integration (Constitution IX)

## Phase 8: Convergence

- [X] T043 Replace the legacy single-provider constraint wording ("Atlas runtime exclusively uses…") in docs/agent-guidelines/model-selection.md with the hybrid OpenCode Go + Gemini grounding/OCR/backup architecture, preserving the `gemini-2.5` prohibited-identifier rule, per FR-008 (contradicts)
- [X] T044 Add unit test covering the 403 region/privacy-restriction failover and the actionable Settings > Privacy hint in src/server/lib/llm.test.ts per spec.md Edge Case 2 / Constitution V (partial)

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: No dependencies — can start immediately
- **Foundational (Phase 2)**: Depends on Setup completion — BLOCKS all user stories
- **User Stories (Phase 3–6)**: All depend on Foundational phase completion
  - US1 (P1) and US2 (P1) are both MVP-priority; US1 first (it carries the provider swap core used by the resume pipeline)
  - US3 (P2) and US4 (P3) follow in priority order
- **Polish (Phase 7)**: Depends on all desired user stories being complete

### User Story Dependencies

- **User Story 1 (P1)**: After Foundational — no dependencies on other stories
- **User Story 2 (P1)**: After Foundational — independently testable, but T021 edits `src/server/api/onboarding.ts` after US1's T014 (shared file)
- **User Story 3 (P2)**: After Foundational — independently testable, but T029 edits `src/server/api/routes.ts` after US1's T015 (shared file)
- **User Story 4 (P3)**: After Foundational — docs/manifest tasks (T034–T037) are independent of US1–US3; verification task T038 needs the core from Foundational

### Within Each User Story

- Tests are written and FAIL before implementation (Constitution V)
- Config resolution (Foundational) before any consumer
- Provider factory (T012) before AccountPartner wiring (T013)
- Route session-wrapping before integration/verification tasks
- Story complete before moving to the next priority

### Parallel Opportunities

- Phase 2: T002 ∥ T003 (test files); T004 ∥ T005 ∥ T006 (different files); T007→T008→T009 sequential (same file)
- Phase 3: T010 ∥ T011 (test files); T012 ∥ T014 ∥ T015 after their dependencies (different files)
- Phase 4: T017 ∥ T018 ∥ T019 (test files); T022 ∥ T023 ∥ T024 (client files)
- Phase 5: T027 ∥ T028 (test files); T031 ∥ T032 (runner files)
- Phase 6: T034 ∥ T035 ∥ T036 ∥ T037 (docs/manifests, all different files)
- Phase 7: T039 ∥ T040 (different files)
- Different user stories can be worked on in parallel once Foundational is complete (mind the two shared-file dependencies above)

---

## Parallel Example: User Story 1

```bash
# Launch test updates together:
Task: "Update provider-factory mocks in src/server/agents/account-partner/AccountPartner.test.ts"
Task: "Update provider-factory mocks in src/server/agents/onboardingWorkflow.test.ts"

# After T012 lands, launch independent wiring tasks together:
Task: "Wrap onboarding routes in withLlmSession in src/server/api/onboarding.ts"
Task: "Wrap chat/workflow routes in withLlmSession in src/server/api/routes.ts"
```

---

## Implementation Strategy

### MVP First (User Story 1 Only)

1. Complete Phase 1: Setup
2. Complete Phase 2: Foundational (CRITICAL — blocks all stories)
3. Complete Phase 3: User Story 1
4. **STOP and VALIDATE**: run `npm test` for US1 scope and the quickstart Scenario C check; present a test report to the human (Constitution: human manages all commits)
5. Deploy/demo if ready — this alone removes the daily quota wall blocking onboarding

### Incremental Delivery

1. Setup + Foundational → provider core ready
2. US1 → validate independently → human commit (MVP: quota wall eliminated)
3. US2 → validate upload scenarios A/B + E2E onboarding journey → human commit (upload latency win)
4. US3 → validate discovery/simulation sweep → human commit (batch capacity win)
5. US4 → validate env swap + docs → human commit (operational independence)
6. Polish → full verification matrix + changelog + retrospective sync

---

## Notes

- [P] tasks = different files, no dependencies
- [Story] label maps task to specific user story for traceability
- Each user story is independently completable and testable
- Verify tests fail before implementing (Constitution V)
- **Constitution governance**: all Git commits are managed exclusively by the human — agents must NOT autonomously commit or merge; present a clear test report after each change and prompt the human to commit
- Never introduce `gemini-2.5` / `2.5-flash` identifiers anywhere (AGENTS.md prohibition)
- Avoid vague tasks, same-file conflicts, and cross-story dependencies that break independence (two known shared-file dependencies are explicitly marked)
