# Phase 0 Research: AGY-342 — Remove Gemini Completion Fallbacks

**Branch**: `016-remove-gemini-fallbacks` | **Date**: 2026-10-28 | **Spec**: [spec.md](./spec.md) | **Plan**: [plan.md](./plan.md)

---

## 1. Current-state inventory (grep-verified)

The removal plan is based on a repository-wide search for `gemini`, `Gemini`, and `GEMINI` across source, tests, scripts, Terraform, Cloud Build, and docs.

### Product code that reads a Gemini credential today

| File:line | Usage | Disposition |
|---|---|---|
| `src/server/config/env.ts:31` | `GEMINI_API_KEY` required in Zod schema | Remove requirement |
| `src/server/lib/llm.ts:175` | Adds Gemini backup tiers when either key exists | Delete block |
| `src/server/lib/llm.ts:331` | `executeGeminiLLM` key fallback (`GEMINI_API_KEY` / `GOOGLE_API_KEY`) | Delete env reads; explicit config or test mock only |
| `src/server/lib/llm.ts:903` | `buildTierModel` Gemini key | Test mock only |
| `src/server/api/lib/resume.ts:105` | OCR key | Delete with OCR |
| `src/server/api/routes.ts:37` | `GoogleGenAI` model catalog | Delete; config-derived catalog |
| `src/server/api/WorkflowService.ts:16` | Passes key into `LLMConfig` | Delete |
| `src/server/agents/job-finder/scoringEngine.ts:25` | Placeholder key even though no grounding tools | Delete |
| `src/server/agents/job-finder/tailoringAgent.ts:268-273` | Passes key into completion config | Delete |
| `src/server/agents/market-pulse/marketPulseRunner.ts:176` | Passes key into completion config | Delete |
| `src/server/agents/market-pulse/distillationService.ts:321` | Passes key into completion config | Delete |
| `src/server/agents/market-pulse/missionWorker.ts:263` | Passes key into completion config | Delete |
| `src/server/lib/search/googleSearchClient.ts:22` | Key + placeholder | Replace with grounding resolver |

### Tests, CI, and deployment

- `vitest.setup.ts:6` sets `GEMINI_API_KEY='test-key'`; line 20 pins `LLM_PROVIDER='gemini'`.
- `.github/workflows/pr-checks.yml:27` and `cloudbuild.yaml:9` inject `GEMINI_API_KEY=test-key`.
- `cloudbuild.yaml:72` binds `GEMINI_API_KEY=...:latest` via `--update-secrets` (merge semantics).
- `terraform/secrets.tf:7` includes the secret in the inventory; `terraform/cloudrun.tf:48-56` binds it.
- `specs/AGY-295-...` artifacts are historical and **must not be edited**.

### Documentation and tooling

`AGENTS.md`, `.env.example`, `docs/deployment/gcp-cloud-run.md`, `docs/designs/system-architecture.md`, `src/server/lib/search/README.md`, `evals/README.md`, `terraform/README.md`, `CHANGELOG.md`, `scripts/smoke-gemini.ts`, `scripts/smoke-fallbacks.ts`, `scripts/smoke-job-finder.ts`, `scripts/synthesize-user.ts`, `scripts/smoke-exa-artemis.ts`, `scripts/workflows/smoke-jev.yml`.

---

## 2. Decisions

### R1 — Completion chain is exactly two OpenCode tiers

**Decision**: `resolveTargetChain` returns `[opencode primary, opencode fallback]` and rethrows the last error when both are exhausted. No Gemini tier is appended, regardless of which credentials exist in the environment.

**Rationale**: The spec's core requirement (FR-001/FR-002) is a single completion runtime with an honest failure. The current chain (`llm.ts:133-179`) appends two Gemini tiers whenever `GEMINI_API_KEY` or `GOOGLE_API_KEY` is set, which is precisely the hidden fallback being removed.

**Alternatives considered**:
- Keep a single Gemini backup tier "just in case" — rejected: preserves the credential and the unpredictable provider switch this feature exists to remove.
- Keep the tier only when `LLM_PROVIDER=gemini` — rejected: that mode already has its own two-tier Gemini branch; a third path adds no value.

### R2 — Implicit provider selection never chooses Gemini

**Decision**: `resolveLlmProviderConfig` selects `gemini` **only** when `LLM_PROVIDER=gemini` is explicit. Otherwise it selects `opencode`, even when `OPENCODE_API_KEY` / `OPENCODE_PRIMARY_MODEL` are missing. Incomplete OpenCode configuration logs one actionable warning and calls fail with an explicit "OpenCode Go is not configured" error. Production startup validation requires both OpenCode variables unless legacy mode is explicitly selected.

**Rationale**: The current auto-degrade (`models.ts:117-133`) is itself a Gemini completion fallback. Without the completion key it would produce a confusing "Gemini API key is required" error; with a stale key it would silently route production traffic to the provider being removed. Failing fast with a completion-runtime error is the only behaviour consistent with FR-002/FR-003.

**Evidence**: Expert review (software architect, finding 2; backend architect, finding 2) both flagged that deleting the branch without adding env validation would boot healthy and fail every turn with a Gemini-branded error. The OpenCode requirement is therefore added to `validateEnv()`.

**Alternatives considered**:
- Default to `gemini` and let calls fail — rejected: misleading error, violates US1-AC3.
- Default to `opencode` with an empty model and rely on the API to reject — rejected: late, opaque failure.

### R3 — Legacy Gemini mode is explicit, two-tier, and test-scoped

**Decision**: `LLM_PROVIDER=gemini` keeps its current two-tier shape (`primary` → `fallback`) for tests and legacy tooling. Outside test mode it logs a prominent deprecation warning at resolution time. `createPartnerChatModels` throws a clear configuration error if legacy mode is selected without an explicit credential; it never falls back to an environment completion key.

**Rationale**: The vitest suite pins this mode (`vitest.setup.ts:20`), and `AccountPartner` / `onboardingWorkflow` mocks depend on the two-tier shape. Removing it would force a much larger test rewrite for no product value.

**Alternatives considered**:
- Remove the mode entirely — rejected by the user and would invalidate the existing mock layer.
- Reject it in production at env validation — rejected by the user's "allow + warn" decision.

### R4 — Gemini execution takes a credential, never an environment variable

**Decision**: `executeGeminiLLM` resolves `config.geminiApiKey || (isMockEnv() ? 'mock-key' : undefined)`. `buildTierModel` does the same. `process.env.GEMINI_API_KEY` and `process.env.GOOGLE_API_KEY` are deleted from both. Grounding callers pass the grounding key explicitly.

**Rationale**: Merely deleting the env schema would leave two runtime reads that can resurrect a completion path from a stale binding. Expert review (software architect, finding 2; backend architect, finding 3) confirmed both reads. Removing them also makes the "test-mode mock" boundary auditable.

**Alternatives considered**:
- Keep `GOOGLE_API_KEY` as a legacy escape hatch — rejected: it is an undocumented completion credential and would violate the six-secret/fail-loud model.

### R5 — Grounding has an independent resolver

**Decision**: Add `getGroundingConfig(): { apiKey, model }`:
- key: `GEMINI_GROUNDING_API_KEY` → test-mode mock → throw `Grounding is not configured: set GEMINI_GROUNDING_API_KEY`.
- model: `GEMINI_GROUNDING_MODEL` → `DEFAULT_GEMINI_GROUNDING_MODEL`.

`googleSearchClient` uses this resolver and performs resolution inside its `try` so the existing failure log always fires. `getLlmModels().grounding` no longer participates in grounding credentials.

**Rationale**: FR-013/FR-014 require a fail-loud, provider-independent path. The current code (`googleSearchClient.ts:21-32`) builds the config before its `try` and can silently use `'mock-api-key'`. Deriving grounding from `getLlmModels()` also couples it to the completion config object, which after R2 may not contain a Gemini model at all.

**Evidence**: Expert review (software architect, finding 3) documented both the premature config construction and the loss of a model source once `geminiBackup*` is deleted.

**Alternatives considered**:
- Reuse `getLlmModels().grounding` — rejected: couples grounding to completion resolution and hides failures.
- Require the key at import time — rejected: breaks tests and local Exa-only development; the spec requires a clear runtime error, not a boot crash for an optional leg.

### R6 — Forced-Gemini routing is grounding-or-legacy only

**Decision**: The non-OpenCode branch fires only for `config.provider === 'gemini'` or `config.tools` containing `googleSearch`. Multimodal detection (`isMultimodalPrompt`) is deleted. Grounding uses `config.primaryModel` (always supplied by `getGroundingConfig`) and a single tier; legacy mode uses `providerConfig.primary` + `providerConfig.fallback`.

**Rationale**: `isMultimodalPrompt` exists solely for OCR (`resume.ts:122`). Once OCR is deleted there is no legitimate inline-data caller. Grounding must never fall back to `providerConfig.primary` in OpenCode mode, because that is an OpenCode model id and would 404 against `GoogleGenAI`.

**Alternatives considered**:
- Keep a two-tier grounding chain — rejected: `geminiBackup*` is deleted and a second grounding model adds configuration for no observed benefit; the circuit breaker already handles failure.
- Keep the multimodal route for future use — rejected: YAGNI; it would silently keep a Gemini completion path alive.

### R7 — Model catalog is config-derived

**Decision**: `GET /api/models` returns `{ models, primaryModel, fallbackModel, provider, groundingModel }` built from `getLlmProviderConfig()` + `getLlmModels()`. `models` contains the configured primary, fallback, and grounding entries (deduplicated). `useModels` stops filtering `gemini`/`gemma` and maps the list as-is.

**Rationale**: The live catalog requires `GEMINI_API_KEY` (`routes.ts:37`) and would break at the cutover. The user selected the config-derived option. It also avoids spending grounding-key quota on a model-list call and avoids offering models that cannot serve completion.

**Alternatives considered**:
- Repoint the live catalog at the grounding key (rejected: quota spend + misleading options).
- Remove the endpoint/picker (rejected: larger UI change than the feature warrants).

### R8 — Threshold rename with a one-release alias

**Decision**: `RESUME_MIN_TEXT_CHARS` is the canonical variable; `RESUME_OCR_MIN_CHARS` is read as a fallback with a one-time deprecation warning; default stays 150. `LlmProviderConfig.resumeOcrMinChars` becomes `resumeMinTextChars`.

**Rationale**: The threshold still has a real job (deciding "readable enough to proceed"), but the OCR name would be a lie after removal. The alias protects existing Cloud Run/Terraform/local env values during the cutover.

**Alternatives considered**:
- Keep the old name (rejected: misleading).
- Drop the threshold (rejected: near-empty text would reach extraction).

### R9 — Unreadable PDFs are a successful PENDING outcome

**Decision**: `extractResumeText` is local-only. Parse error, empty/whitespace, or below-threshold text returns `''` with `method: 'failed'`. `/upload` returns 200 with `profile: { status: 'PENDING' }` and an explicit manual-entry warning. `/replace-resume` returns 200 with `success: false`, a warning, and the **existing** profile unchanged (no workflow mutation, no 502).

**Rationale**: FR-008/FR-009 require no 5xx and no multimodal payload. Preserving the existing profile on replacement is the least destructive interpretation of "leave the candidate in the onboarding flow".

**Alternatives considered**:
- Return 422 for replace-resume — rejected: spec requires a successful response and the UI already handles upload warnings.
- Set the profile to PENDING on replace — rejected: it would destroy a complete profile because a replacement PDF was scanned.

### R10 — Secret cutover is state-aware: unbind first, then delete; Terraform only when state exists

**Decision**: The operational sequence is:
1. Merge + verify code that no longer reads or requires the key; deploy while the secret still exists.
2. Unbind through Cloud Build (`--remove-secrets=GEMINI_API_KEY`, drop it from the `--update-secrets` list, keep merge-style `--update-env-vars`); deploy; verify the running revision has no reference.
3. Verify the live project's Terraform state.
   - **No state (this project):** `gcloud secrets delete GEMINI_API_KEY --project=$PROJECT_ID --quiet`; the Terraform blueprint already lists six secrets and cannot recreate the container because it has no state.
   - **State exists (future adoption):** remove the credential from `terraform/secrets.tf`, keep `lifecycle { ignore_changes = [template] }`, `terraform plan` (one secret + one IAM destroy, no service update), `terraform apply`.
4. Verify six secrets, a forced cold start, no `GEMINI_API_KEY` reference, a live grounding sweep, and a completion smoke.
5. Revoke the old key at the Google provider.
6. Remove the now-redundant `--remove-secrets` flag from `cloudbuild.yaml` and redeploy once.

**Rationale**: Expert review (backend architect, finding 1) showed that `--update-secrets` merges and would leave the live service bound to a destroyed secret, and that removing only the `secrets.tf` entry makes `terraform plan` fail on `cloudrun.tf`'s index reference. A subsequent design pass found a second, more severe drift: `cloudrun.tf` does **not** declare `OPENCODE_API_KEY` or any `OPENCODE_*` environment variable, while `cloudbuild.yaml`/operator `gcloud run services update` does. `ignore_changes = [template]` makes the ownership split explicit: Terraform owns the blueprint, Cloud Build/operators own the live runtime template.

The original plan assumed Terraform managed the live secret. It does not: the operator confirmed Terraform was never applied, and no state exists in the repository, local machine, or Cloud Shell. The "never console-delete" rule was conditional on that assumption (Terraform would recreate the billable container). With no state, direct `gcloud secrets delete` is the only viable live removal, and the Terraform blueprint is already at six. If state is ever adopted, the Terraform destroy path applies.

**Alternatives considered**:
- Import the entire live stack into Terraform solely to destroy one secret — rejected: high blast radius, no portability benefit.
- Leave the secret container in place — rejected: does not meet the six-secret boundary.
- Delete while a Terraform state manages the secret — rejected: Terraform would recreate the billable container.
- Unbind after deletion — rejected: dangling reference + scale-to-zero outage.

### R11 — Client-supplied LLM overrides are allowlisted

**Decision**: `WorkflowService.buildLLMConfig` copies only `primaryModel`, `fallbackModel`, `temperature`, and `maxOutputTokens` from the request body. It ignores `provider`, `geminiApiKey`, `openCodeApiKey`, `tools`, `responseSchema`, and callbacks.

**Rationale**: `routes.ts:64-118` passes `req.body.llmConfig` into `buildLLMConfig`, which spreads it after server defaults (`WorkflowService.ts:11-19`). With `provider: 'gemini'` retained for legacy mode, any authenticated request could force the Gemini path. Expert review (software architect, finding 2) flagged this as a direct route to re-enabling the removed runtime.

**Alternatives considered**:
- Drop `llmConfig` entirely — larger API change; the allowlist preserves the intended model override.

### R12 — Test harness is explicit, not credential-dependent

**Decision**: `vitest.setup.ts` keeps `LLM_PROVIDER='gemini'` and the Gemini model vars for legacy shape, but drops `GEMINI_API_KEY`. Gemini execution uses `isMockEnv()` (NODE_ENV=test) or an explicit `geminiApiKey` passed by the test. CI (`pr-checks.yml`, `cloudbuild.yaml`) drops `GEMINI_API_KEY` and keeps `GEMINI_GROUNDING_API_KEY=test-key`.

**Rationale**: Expert review (backend architect, finding 3) showed the suite depends on the env read. Tests that stub `process.env` wholesale must include `NODE_ENV: 'test'` so `isMockEnv()` still resolves to the mock.

**Alternatives considered**:
- Keep `GEMINI_API_KEY` only in test setup — rejected: leaves a retired identifier in the repo and masks the production requirement.

---

## 3. Expert review synthesis

Two independent reviews were run before finalising this plan.

| Reviewer | Verdict | Findings incorporated |
|---|---|---|
| `software-architect` | REJECTED (draft) | (1) Runtime still required `GEMINI_API_KEY` at boot via `env.ts:31-33`; must drop in the same change. (2) `executeGeminiLLM` / `buildTierModel` env reads plus five call sites can resurrect Gemini completion; client `llmConfig` can force `provider: 'gemini'`. (3) Grounding key must be enforced at the executor, not only the caller; forced route loses its model source when `geminiBackup*` is deleted. |
| `backend-architect` | REJECTED (draft) | (1) Secret sequence creates a dangling Cloud Run binding; `--update-secrets` merges; `cloudrun.tf` must be updated in the same apply. (2) Auto-degrade branch boots healthy with no completion credential; production must require OpenCode vars; quota error still says Gemini. (3) Test harness depends on the env read; use test-mode mock or explicit config. |

All findings are resolved by R2–R6 and R10–R12. No open `NEEDS CLARIFICATION` items remain.

### Additional design-pass finding (not raised by either reviewer)

`terraform/cloudrun.tf` declares only the Gemini secret and model env vars. It does **not** declare `OPENCODE_API_KEY` or any `OPENCODE_*` variable, while `cloudbuild.yaml` binds `OPENCODE_API_KEY` and the deployment guide instructs operators to set the model variables with `gcloud run services update`. A full `terraform apply` would therefore reconcile the service template to Terraform's narrower declaration and remove the production completion configuration. This is a pre-existing drift that a future apply would turn into an outage. R10's `ignore_changes = [template]` guard is the minimal fix; the Terraform README documents that the directory is a portability blueprint, not live state.

---

## 4. Verification evidence to collect

- `grep -rn "GEMINI_API_KEY" src/ server.ts scripts/ evals/ terraform/ cloudbuild.yaml .env.example docs/ AGENTS.md` → zero product-source reads; allowed non-product references are the cutover runbook, `--remove-secrets`, CHANGELOG, and negative tests.
- `grep -rn "gemini-ocr\|extractResumeWithGemini\|geminiBackup" src/` → zero.
- `grep -rn "Gemini API Quota Exhausted" src/` → zero.
- `grep -rn "mock-api-key" src/` → zero.
- Prohibited-identifier audit → zero retired or non-existent Gemini model identifiers.
- `terraform plan` after step 3 → one destroy, zero creates for the secret and its IAM member.
- `gcloud run services describe` → no `GEMINI_API_KEY` env entry.
- Live grounding sweep on `GEMINI_GROUNDING_API_KEY` → citations returned.
- Live completion smoke on OpenCode → response returned with `[LLM Telemetry] provider=opencode`.
