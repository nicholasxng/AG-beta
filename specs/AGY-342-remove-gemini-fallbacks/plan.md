# Implementation Plan: AGY-342 — Remove Gemini Completion Fallbacks (Retain Google Search Grounding)

**Branch**: `016-remove-gemini-fallbacks` | **Date**: 2026-10-28 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `/specs/AGY-342-remove-gemini-fallbacks/spec.md`

---

## Summary

Collapse Atlas's completion runtime to a single provider: **OpenCode Go primary → OpenCode Go fallback → clear error**. Delete the scanned-PDF multimodal OCR path (`extractResumeWithGemini`), the cross-provider Gemini completion tiers in both `callLLM` and `createPartnerChatModels`, the `geminiBackup*` configuration surface, and every product read of `GEMINI_API_KEY`. Unreadable PDFs now resolve to `PENDING` manual entry with an explicit warning.

Retain Google Search Grounding as the funded fallback behind Exa. Its credential becomes the only Gemini credential in production and is resolved through a fail-loud helper: `GEMINI_GROUNDING_API_KEY` → test-mode mock → clear error. `LLM_PROVIDER=gemini` survives only as a test-harness/legacy mode with its existing two-tier shape and a production deprecation warning.

Remove `GEMINI_API_KEY` from the Terraform blueprint and the live project, returning production to six secrets. The cutover unbinds the live Cloud Run secret through Cloud Build before deletion. The live project has no Terraform state (the blueprint was never applied), so the container is deleted with `gcloud secrets delete`; if state is adopted later, the Terraform destroy path applies. The blueprint's runtime template is excluded from reconciliation so an apply cannot strip operator-managed `OPENCODE_*` configuration.

---

## Technical Context

**Language/Version**: TypeScript ~5.8.2, Node.js 22 (`node:22-alpine` in production)

**Primary Dependencies**:
- `@langchain/openai` — OpenCode Go completion via OpenAI-compatible `/chat/completions`
- `@google/genai` — **retained exclusively** for Google Search Grounding
- `@langchain/google-genai` — **retained only** for the `LLM_PROVIDER=gemini` test-harness/legacy two-tier shape
- `pdf-parse` — local-first PDF text extraction (only PDF extraction path after this feature)
- `@langchain/langgraph`, `zod`, `express`, `winston` — unchanged

**Storage**: Firestore (`user_profiles`, `checkpoints`, job collections) and Firebase Storage (`resumes/{uid}/*`). No schema migrations.

**Testing**: Vitest 4.1.6 (unit/integration), Playwright 1.60.0 (E2E), Promptfoo 0.123.0 (`npm run eval:prompts`).

**Target Platform**: Google Cloud Run (`us-central1`, scale-to-zero, min 0 / max 3) + local macOS/Linux development.

**Project Type**: Full-stack TypeScript web application (React 19 SPA + Express/LangGraph backend).

**Performance Goals**:
- OpenCode primary → fallback failover on transient error: `< 500ms` (existing 200ms reset backoff).
- Digital PDF extraction: `< 1s` p95 with zero AI calls (unchanged).
- Scanned/unreadable PDF: local parse attempt only; response returns immediately with `PENDING` (no OCR latency budget).
- Grounding call behaviour unchanged; circuit breaker opens on failure.

**Constraints**:
- No product code may read `GEMINI_API_KEY` or `GOOGLE_API_KEY`.
- No silent placeholder keys in production (`'mock-api-key'`, `'mock-key'`, `'test-key'` are test-only).
- All completion model identifiers remain environment-driven (`OPENCODE_PRIMARY_MODEL`, `OPENCODE_FALLBACK_MODEL`).
- `GEMINI_PRIMARY_MODEL` / `GEMINI_FALLBACK_MODEL` are optional and only meaningful in legacy/test mode.
- Terraform owns the secret lifecycle; the secret must be destroyed by Terraform, never deleted in the console.
- Prohibited identifier invariant: never reference retired or non-existent Gemini model identifiers anywhere in code, docs, or tests.

**Scale/Scope**: Single-user cloud-hosted platform. Roughly 15 product/config files, 10 test files, 8 documentation/manifest files, plus the Terraform secret cutover.

---

## Constitution Check

_GATE: Passed before Phase 0 research; re-verified after Phase 1 design._

| Principle | Status | Verification Notes |
|---|---|---|
| **I. LangGraph Workflow Purity** | ✅ PASS | No graph topology, node, edge, checkpointer, or `interruptBefore` change. Only the chat-model factory loses its Gemini fallback tiers. |
| **II. LLM Engineering Rigor** | ✅ PASS | All Zod schemas and structured-output parsing remain unchanged. Removing a provider reduces the surface that can emit non-conforming structured output. |
| **III. Graceful Degradation & Resilience** | ✅ PASS | Degradation is now explicit: OpenCode primary → fallback → surfaced error; unreadable PDF → `PENDING` manual entry; grounding failure → circuit breaker + Exa-only discovery with a logged operator condition. Silent cross-provider masking is removed by design. |
| **IV. Continuous Refactoring & Decomposition** | ✅ PASS | Deletes dead multimodal, backup-tier, and placeholder-key code instead of leaving it dormant. `config/models.ts` and `lib/llm.ts` become smaller. |
| **V. Continuous Validation (TDD)** | ✅ PASS | Test changes are a dedicated slice: `llm.test.ts` tier suites, `resume.test.ts` OCR removal, `env.test.ts` matrix, route/model-catalog tests, onboarding upload tests. Full gate enforced in Slice 8. |
| **VI. State Management & Render Optimization** | ✅ PASS | No React state or SSE architecture change. Only `useModels` mapping is simplified. |
| **VII. Surgical Feature Branching** | ✅ PASS | Scoped to branch `016-remove-gemini-fallbacks`; no edits to merged AGY-295 artifacts. |
| **VIII. Design System Adherence** | ✅ PASS | No visual redesign. The model list is config-derived; existing picker styling is untouched. |
| **IX. Phase Retrospective & Ticket Sync** | ✅ PASS | Retrospective will be appended to `tasks.md` and pushed to AGY-342/AGY-295 on completion. |

**Post-design re-check**: No new violations. The one deliberate behaviour regression (scanned PDFs no longer transcribed) is explicitly accepted in the spec and surfaced to the user at upload time.

---

## Project Structure

### Documentation (this feature)

```text
specs/AGY-342-remove-gemini-fallbacks/
├── spec.md              # Feature specification (WHAT & WHY)
├── plan.md              # This implementation plan (HOW)
├── research.md          # Phase 0 removal decisions, evidence & risk register
├── data-model.md        # Phase 1 runtime entities, validation, transitions
├── quickstart.md        # Phase 1 end-to-end validation guide
├── contracts/
│   └── llm-runtime-and-grounding.md
├── checklists/
│   └── requirements.md
└── tasks.md             # Phase 2 output (/speckit-tasks — not created here)
```

### Source Code (repository root)

```text
src/server/
├── config/
│   ├── models.ts                     # Drop geminiBackup*; grounding resolver; threshold alias; no implicit Gemini selection
│   ├── env.ts                        # Remove GEMINI_API_KEY requirement; optional Gemini completion vars; OpenCode required in production; RESUME_MIN_TEXT_CHARS
│   └── env.test.ts                   # Required-field matrix, provider resolution, threshold alias
├── lib/
│   ├── llm.ts                        # 2-tier OpenCode chain; explicit legacy Gemini branch; no env key reads; provider-neutral errors
│   ├── llm.test.ts                   # 4-tier → 2-tier assertions; double failure surfaces error; multimodal route removed
│   └── search/
│       ├── googleSearchClient.ts     # Resolve grounding key/model through dedicated helper inside error boundary
│       ├── googleSearchClient.test.ts# Fail-loud grounding key assertions
│       └── README.md                 # Clarify grounding-only Gemini usage
├── api/
│   ├── routes.ts                     # /api/models from config; no GoogleGenAI client
│   ├── routes.test.ts                # Config-derived catalog assertions
│   ├── WorkflowService.ts            # Allowlisted client LLM overrides; no GEMINI_API_KEY
│   ├── WorkflowService.test.ts       # Override allowlist assertions
│   ├── onboarding.ts                 # Remove Gemini error branches/comments; PENDING warning copy
│   ├── onboarding.test.ts            # Remove GoogleGenAI mock; PENDING + replace-resume scenarios
│   └── lib/
│       ├── resume.ts                 # Local-only extraction; delete extractResumeWithGemini; drop 'gemini-ocr'
│       └── resume.test.ts            # OCR suite removed; PENDING boundary cases
├── agents/
│   ├── account-partner/AccountPartner.ts  # Remove "Gemini backup tiers" comment
│   ├── job-finder/
│   │   ├── scoringEngine.ts               # Remove placeholder grounding/completion key
│   │   └── tailoringAgent.ts              # Remove GEMINI_API_KEY config plumbing
│   └── market-pulse/
│       ├── marketPulseRunner.ts           # Remove GEMINI_API_KEY config plumbing
│       ├── distillationService.ts         # Remove GEMINI_API_KEY config plumbing
│       └── missionWorker.ts               # Remove GEMINI_API_KEY config plumbing

src/client/
└── hooks/useModels.ts                # Stop filtering gemini/gemma; map server-provided catalog

vitest.setup.ts                       # Drop GEMINI_API_KEY; keep LLM_PROVIDER=gemini + grounding test key
.github/workflows/pr-checks.yml       # Drop GEMINI_API_KEY
cloudbuild.yaml                       # Drop completion key from CI + deploy; --remove-secrets on deploy
terraform/secrets.tf                  # Remove GEMINI_API_KEY from inventory (destroy step)
terraform/cloudrun.tf                 # Remove GEMINI_API_KEY binding; add lifecycle ignore_changes for the runtime template
terraform/README.md                   # Six-secret inventory
.env.example                          # Final six-secret + optional legacy vars
docs/deployment/gcp-cloud-run.md      # Terraform-sequenced removal runbook
docs/designs/system-architecture.md   # Remove Gemini completion/OCR labels
evals/README.md                       # Configured-provider wording, no completion key
CHANGELOG.md                          # Added / Changed / Removed / Fixed
AGENTS.md                             # Final LLM architecture statement (outside PROTECTED block)
scripts/smoke-gemini.ts               # Delete (pure completion smoke)
scripts/smoke-fallbacks.ts            # Repoint to configured 2-tier completion
scripts/smoke-job-finder.ts           # Gate on OPENCODE_API_KEY
scripts/synthesize-user.ts            # Route through callLLM instead of GoogleGenAI
scripts/smoke-exa-artemis.ts          # Update provider comment
scripts/workflows/smoke-jev.yml       # Remove retired env var
```

**Structure Decision**: Single full-stack TypeScript project. No new modules, packages, or services are introduced; the feature is a deletion and consolidation inside the existing `src/server` configuration, LLM, search, and onboarding layers.

---

## Phase 0 — Research Outcomes

See [research.md](./research.md) for full Decision / Rationale / Alternatives entries. Key outcomes:

1. **Two-tier completion chain**, no cross-provider tier. `resolveTargetChain` returns `[opencode primary, opencode fallback]`; exhaustion rethrows the last error.
2. **Implicit provider selection can never choose Gemini.** Only explicit `LLM_PROVIDER=gemini` selects the legacy path. Missing OpenCode configuration becomes an explicit configuration error, not a Gemini degrade.
3. **Legacy Gemini mode gets its credential from call configuration or the test-mode mock only.** Environment fallbacks (`GEMINI_API_KEY`, `GOOGLE_API_KEY`) are deleted from `executeGeminiLLM` and `buildTierModel`.
4. **Grounding gets its own resolver.** `getGroundingConfig()` returns `{ apiKey, model }`, independent of completion provider/model resolution. Missing key outside test mode throws before a request is signed.
5. **Model catalog is config-derived.** `/api/models` no longer calls Google; it returns the configured primary, fallback, and grounding models.
6. **Threshold rename with one-release alias.** `RESUME_MIN_TEXT_CHARS` wins; `RESUME_OCR_MIN_CHARS` is read with a deprecation warning; default remains 150.
7. **Secret cutover is state-aware.** Cloud Build removes the live binding before deletion. With no Terraform state, `gcloud secrets delete` removes the container; if state exists, Terraform destroys it. The blueprint's runtime template is excluded from reconciliation (`ignore_changes = [template]`) so an apply cannot strip operator-managed `OPENCODE_*` variables.
8. **Client-supplied `llmConfig` is allowlisted.** `provider`, `geminiApiKey`, `openCodeApiKey`, tools, schemas, and callbacks cannot be injected through `/api/workflow/*`.
9. **Test harness stays explicit.** `vitest.setup.ts` keeps `LLM_PROVIDER=gemini` and model vars but drops `GEMINI_API_KEY`; Gemini paths use `isMockEnv()` or explicit call config.
10. **Dead tooling is removed or repointed.** No script may exercise a retired credential or OCR path.

---

## Phase 1 — Design Artifacts

- [data-model.md](./data-model.md) — completion runtime config, grounding config, document extraction result, secret inventory.
- [contracts/llm-runtime-and-grounding.md](./contracts/llm-runtime-and-grounding.md) — environment contract, routing table, error contract, HTTP contracts, secret inventory.
- [quickstart.md](./quickstart.md) — runnable validation scenarios A–K, including the deliberate `PENDING` regression and the secret cutover.

---

## Implementation Phases

### Slice 1 — Configuration and provider resolution

Files: `src/server/config/models.ts`, `src/server/config/env.ts`, `src/server/config/env.test.ts`.

- Delete `geminiBackupPrimary` / `geminiBackupFallback` from `LlmProviderConfig`.
- Rename `resumeOcrMinChars` → `resumeMinTextChars`; resolve `RESUME_MIN_TEXT_CHARS` → legacy `RESUME_OCR_MIN_CHARS` (warn once) → 150.
- Grounding resolves `GEMINI_GROUNDING_MODEL` → `DEFAULT_GEMINI_GROUNDING_MODEL`; it no longer derives from `GEMINI_PRIMARY_MODEL`.
- `resolveLlmProviderConfig`: explicit `LLM_PROVIDER=gemini` → legacy Gemini; otherwise `opencode`. Remove the `hasOpenCodeConfig` auto-degrade branch and the non-null assertions. Log one actionable warning when OpenCode config is incomplete.
- `env.ts`: remove `GEMINI_API_KEY` from the schema; make `GEMINI_PRIMARY_MODEL` / `GEMINI_FALLBACK_MODEL` optional; add `RESUME_MIN_TEXT_CHARS` and keep `RESUME_OCR_MIN_CHARS` optional; require `OPENCODE_API_KEY` + `OPENCODE_PRIMARY_MODEL` in non-test, non-legacy environments; warn when `LLM_PROVIDER=gemini` outside test.
- Add `getGroundingConfig()` (or `resolveGroundingConfig` + `getGroundingConfig`) returning `{ apiKey, model }` with fail-loud semantics and `isMockEnv()` allowance.
- Tests: provider default is OpenCode, no implicit Gemini; missing OpenCode config is explicit; legacy mode still resolves 2 tiers; threshold alias precedence; grounding model independent of completion vars.

### Slice 2 — Completion runtime

Files: `src/server/lib/llm.ts`, `src/server/agents/account-partner/AccountPartner.ts`, `src/server/api/WorkflowService.ts`, and the five completion call sites.

- `resolveTargetChain`: OpenCode branch returns primary + fallback. Delete the `GEMINI_API_KEY`/`GOOGLE_API_KEY` last-resort push.
- Forced-Gemini branch: only `config.provider === 'gemini'` or `hasGoogleSearchTools(config)`. Delete `isMultimodalPrompt` and the inline-data branch.
- Forced grounding resolves `config.primaryModel || grounding`; legacy mode resolves `providerConfig.primary` + `providerConfig.fallback`.
- `executeGeminiLLM`: `config.geminiApiKey || (isMockEnv() ? 'mock-key' : undefined)`; throw a clear error naming the missing grounding/legacy credential. No env reads.
- `buildTierModel` Gemini branch: test-mode mock only. `createPartnerChatModels` throws a clear error if legacy mode is selected outside test without an explicit credential.
- Provider-neutral error text: replace `Gemini API Quota Exhausted` with a completion-runtime message that names the model and tier.
- Remove `geminiApiKey` plumbing from `tailoringAgent`, `marketPulseRunner`, `distillationService`, `missionWorker`, `WorkflowService`, `scoringEngine`.
- `WorkflowService.buildLLMConfig` allowlists client overrides (`primaryModel`, `fallbackModel`, `temperature`, `maxOutputTokens`); drops `provider`, `geminiApiKey`, `openCodeApiKey`, `tools`, `responseSchema`, `onChunk` from request bodies.
- Update the `AccountPartner` comment to "OpenCode Go primary/fallback".

### Slice 3 — Grounding hardening

Files: `src/server/lib/search/googleSearchClient.ts`, `src/server/agents/job-finder/scoringEngine.ts`, `src/server/lib/search/googleSearchClient.test.ts`, `src/server/lib/search/README.md`.

- `searchWithGoogleGrounding` calls `getGroundingConfig()` and builds its `LLMConfig` with the grounding key + grounding model. Key/model resolution happens inside the `try` so the existing `[GoogleSearchClient] Grounding query failed` log always fires.
- `scoringEngine` deletes the unused `apiKey` and `geminiApiKey` field entirely (it never uses grounding tools).
- Tests: configured key succeeds; missing key outside test throws the actionable error; test mode uses the mock; grounding model unaffected by `OPENCODE_*`.
- README: state that Gemini is retained for grounding only.

### Slice 4 — Resume extraction and PENDING UX

Files: `src/server/api/lib/resume.ts`, `src/server/api/onboarding.ts`, `src/server/api/lib/resume.test.ts`, `src/server/api/onboarding.test.ts`, client upload hook if it renders the warning.

- `extractResumeText`: local-only; on parse error, empty/whitespace, or below threshold → log `method: 'failed'` and return `''`.
- Delete `extractResumeWithGemini`, the multimodal inline-data payload, and `'gemini-ocr'` from `DocumentExtractionMetadata.method`.
- `/upload`: remove `'No Gemini API key'` error branches; return 200 `{ profile: { status: 'PENDING' }, extraction_warning: '...' }` with copy that explains the PDF appears scanned and invites manual entry.
- `/replace-resume`: unreadable replacement returns 200 `{ success: false, extraction_warning, profile: <existing> }` and does not mutate workflow state; no 502.
- Tests: remove the 8 OCR tests; add below-threshold, parse-error, empty-text, replace-resume-preserves-profile, and "no multimodal call" assertions.

### Slice 5 — Model catalog

Files: `src/server/api/routes.ts`, `src/server/api/routes.test.ts`, `src/client/hooks/useModels.ts`.

- `/api/models`: remove `GoogleGenAI`; build `models` from `getLlmProviderConfig()` + `getLlmModels()` (primary, fallback, grounding), deduplicated and labelled. Keep the response shape (`models`, `primaryModel`, `fallbackModel`, `provider`, `groundingModel`).
- `useModels`: remove the gemini/gemma filter; map the server list as-is and keep the "Server Default" reordering.
- Tests: catalog contains configured models and never calls Google; provider/grounding fields remain correct.

### Slice 6 — Tooling and documentation

Files: scripts, `.env.example`, `AGENTS.md`, `docs/deployment/gcp-cloud-run.md`, `docs/designs/system-architecture.md`, `evals/README.md`, `terraform/README.md`, `CHANGELOG.md`.

- Delete `scripts/smoke-gemini.ts`; repoint `smoke-fallbacks.ts` to the configured two-tier runtime; gate `smoke-job-finder.ts` on `OPENCODE_API_KEY`; route `synthesize-user.ts` through `callLLM`; clean stale comments and the JEV workflow env.
- `.env.example`: remove `GEMINI_API_KEY`; mark Gemini completion model vars as legacy/optional; add `RESUME_MIN_TEXT_CHARS`; document `GEMINI_GROUNDING_API_KEY` as the only Gemini credential.
- `AGENTS.md` LLM section final form: "OpenCode Go is the sole completion runtime; Gemini retained exclusively for Google Search Grounding as Exa's fallback; scanned PDFs → PENDING."
- Deployment guide: six-secret inventory, exact Terraform/Cloud Build sequence, `--remove-secrets`, cold-start verification, live grounding sweep.
- Architecture doc: remove Gemini completion/OCR labels; keep the grounding leg.
- Grounding revisit note: document the conditions under which Exa's coverage and citation quality would justify retiring grounding, plus the separate funded account (~$20 credit) and top-up expectation.
- CHANGELOG: follow the preceding two releases' style; no ticket keys.

### Slice 7 — Secret cutover (operational, state-aware)

**Unbind first. Delete second. Never delete while Terraform state still manages the secret.**

The repository's `terraform/` directory is a **portability blueprint**, not the live state. It has never been applied to the production project. The live removal therefore has two paths:

1. **Code merged and verified** with `GEMINI_API_KEY` unread and unrequired. Deploy that revision through Cloud Build while the secret still exists. Verify completion, grounding, and the `PENDING` path.
2. **Unbind through Cloud Build.** The deploy step uses `--remove-secrets=GEMINI_API_KEY` and drops it from `--update-secrets`. Deploy and confirm the running revision has no `GEMINI_API_KEY` reference.
3. **Verify Terraform state.** Run `terraform state list` (or check for a local/remote state file).
   - **No state (this project):** delete the retired container directly with `gcloud secrets delete GEMINI_API_KEY --project=$PROJECT_ID --quiet`. The Terraform blueprint already lists six secrets; it cannot recreate the container because it has no state.
   - **State exists (future adoption):** remove `GEMINI_API_KEY` from `terraform/secrets.tf`, keep `lifecycle { ignore_changes = [template] }`, run `terraform plan` (expect one secret + one IAM destroy, no service update), then `terraform apply`.
4. **Verify.** `gcloud secrets list` shows exactly six; `gcloud run services describe` shows zero `GEMINI_API_KEY` references; force a cold start; run a live grounding sweep on the funded key and a completion smoke on OpenCode.
5. **Revoke the old key at the Google provider.** Destroying the container does not revoke the key.
6. **Remove the now-redundant `--remove-secrets` flag** from `cloudbuild.yaml` and redeploy once.
7. Only after verification, mark the feature complete and update AGY-342.

### Slice 8 — QA gate

- `npm run lint`
- `npm test`
- `npm run test:e2e`
- `npm run eval:prompts` (100% assertions; document any external-quota gap)
- `/speckit-converge`
- Pre-PR `evidence-collector` + `reality-checker`

---

## Risk Register

| Risk | Likelihood | Impact | Mitigation |
|---|---|---|---|
| Cloud Run boots without a completion credential | Medium | High | Production env validation requires `OPENCODE_API_KEY` + `OPENCODE_PRIMARY_MODEL`; no implicit Gemini degrade; health probe unchanged |
| Dangling secret binding breaks cold starts after destroy | Medium | High | Unbind through Cloud Build before the Terraform destroy; verify `gcloud run services describe` and a forced cold start |
| A future Terraform apply wipes operator-managed `OPENCODE_*` env | High if unguarded | High | Add `lifecycle { ignore_changes = [template] }` before any future apply; plan must show no service update |
| Terraform blueprint was never applied, so no state exists | Confirmed | High | State-aware cutover: unbind via Cloud Build, then `gcloud secrets delete`; document that the blueprint is for fresh projects/DR |
| Terraform plan fails on a removed inventory entry | High if ordering wrong | Medium | Remove the `cloudrun.tf` reference and `secrets.tf` entry in the same apply; Terraform orders the (ignored) service change before destroy |
| Legacy Gemini mode accidentally reachable from a request body | Medium | High | Allowlist client `llmConfig`; explicit-only legacy mode; no env key reads; production deprecation warning |
| Grounding key missing after cutover | Low | High | Fail-loud `getGroundingConfig`; test-mode mock; live grounding sweep before completion |
| Test suite still depends on `GEMINI_API_KEY` | High | Medium | Update `vitest.setup.ts`, `pr-checks.yml`, `cloudbuild.yaml` in the same change; use `isMockEnv()` or explicit call config |
| Scanned PDFs silently produce empty profiles | Medium | Medium | Upload returns 200 + `PENDING` + explicit warning copy; replace-resume preserves the existing profile |
| Docs drift re-introduces Gemini completion | Medium | Medium | Repository-wide grep audit; AGENTS.md final-form sentence; CHANGELOG entry |

---

## Complexity Tracking

No constitution violations. No new projects, services, or abstractions. The feature removes code and configuration surface; the only added abstraction is a small grounding-config resolver, justified because it is the boundary that enforces "no borrowed completion key" (FR-013/FR-014).

---

## Out of Scope

- Removing or replacing Google Search Grounding, Exa, or the search circuit breaker.
- Adding a replacement OCR provider.
- Redesigning the model picker UI beyond feeding it a config-derived list.
- Changing OpenCode Go telemetry, prompt caching, or session correlation.
- Editing `specs/AGY-295-opencode-go-llm-provider/` (Flow-Forward).
