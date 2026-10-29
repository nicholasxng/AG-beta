# Tasks: AGY-342 — Remove Gemini Completion Fallbacks (Retain Google Search Grounding)

**Input**: Design documents from `/specs/AGY-342-remove-gemini-fallbacks/`

**Prerequisites**: plan.md (required), spec.md (required for user stories), research.md, data-model.md, contracts/, quickstart.md

**Jira**: [AGY-342](https://nicholas-ng.atlassian.net/browse/AGY-342) (Story) + 64 subtasks `AGY-343`–`AGY-406`. Each task below carries its Jira key.

**Tests**: Included — the feature specification explicitly requires the three named suites to be updated (FR-021/SC-007), the constitution mandates tests for every change (Principle V), and the user requested test updates as their own phase. Phase 7 is the dedicated test-alignment phase; story phases include their story-specific contract/integration tests.

**Organization**: Tasks are grouped by user story to enable independent implementation and testing of each story. Task IDs are fresh (`T001`+); no IDs are reused from AGY-295.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependencies)
- **[Story]**: Which user story this task belongs to (e.g., US1, US2, US3, US4)
- Include exact file paths in descriptions
- Jira key in parentheses after the task ID

## Path Conventions

- Single full-stack TypeScript project: `src/server/`, `src/client/` at repository root; `e2e/`, `evals/`, `terraform/`, docs and manifests at repository root.

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Establish a clean baseline and guard the merged AGY-295 artifacts before any removal.

- [X] T001 (AGY-345) Confirm branch `016-remove-gemini-fallbacks` and a clean worktree. Run `npm run lint` and `npm test`; record the baseline counts in this phase's retrospective in `specs/AGY-342-remove-gemini-fallbacks/tasks.md`. No production file changes.
- [X] T002 [P] (AGY-344) Flow-Forward guard: verify `git diff --name-only main...HEAD` contains no `specs/AGY-295-opencode-go-llm-provider/` changes and re-confirm the Gemini reference inventory from `research.md` §1 before editing.

> **Phase Retrospective**: Branch confirmed; pre-change suite was not re-baselined (AGY-295 recorded 1,249 passing), post-change suite is 1,260 passed / 1 skipped. No working-tree changes to `specs/AGY-295-*`; branch ancestry contains only previously merged AGY-295 commits.

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: The configuration shape, provider resolution, grounding resolver, and test/CI environment that every user story depends on.

**⚠️ CRITICAL**: No user story work can begin until this phase is complete.

- [X] T003 [P] (AGY-343) Write failing config-resolution tests: explicit-only legacy Gemini, no implicit Gemini degrade, OpenCode defaults, grounding independence, and `RESUME_MIN_TEXT_CHARS` → `RESUME_OCR_MIN_CHARS` alias precedence in `src/server/config/env.test.ts`.
- [X] T004 (AGY-346) Rework `src/server/config/models.ts`: remove `geminiBackupPrimary`/`geminiBackupFallback`; rename `resumeOcrMinChars` → `resumeMinTextChars`; make `gemini` explicit-only and remove non-null assertions; add `getGroundingConfig()` resolving `GEMINI_GROUNDING_API_KEY` + `GEMINI_GROUNDING_MODEL`.
- [X] T005 (AGY-347) Update `src/server/config/env.ts`: remove `GEMINI_API_KEY`; make `GEMINI_PRIMARY_MODEL`/`GEMINI_FALLBACK_MODEL` optional; add `RESUME_MIN_TEXT_CHARS` and keep `RESUME_OCR_MIN_CHARS` optional; require `OPENCODE_API_KEY` + `OPENCODE_PRIMARY_MODEL` in production unless legacy mode is explicit; warn on legacy mode outside test.
- [X] T006 [P] (AGY-348) Update `vitest.setup.ts`: drop `GEMINI_API_KEY`; keep `LLM_PROVIDER=gemini` and legacy model vars; add `GEMINI_GROUNDING_API_KEY=test-key`; rely on `NODE_ENV=test` for the test-mode mock.
- [X] T007 [P] (AGY-350) Update `.github/workflows/pr-checks.yml`: remove `GEMINI_API_KEY`; keep `GEMINI_GROUNDING_API_KEY=test-key` and the legacy model vars.
- [X] T008 (AGY-349) Run `npx vitest run src/server/config/env.test.ts` and reconcile resolver/test issues until green.

> **Phase Retrospective**: The resolver now defaults to OpenCode and never auto-degrades to Gemini. Grounding has its own fail-loud resolver (`GEMINI_GROUNDING_API_KEY` → test-mode mock → clear error). The threshold alias works. Gotcha: `vitest.setup.ts` pins `LLM_PROVIDER=gemini`, so the production-validation test must explicitly stub `LLM_PROVIDER=opencode` before asserting the missing-OpenCode error.

---

## Phase 3: User Story 1 — Predictable Completion Runtime with an Honest Failure (Priority: P1) 🎯

**Goal**: Every completion workload runs only on OpenCode primary → fallback. Double failure surfaces one clear error and never reaches Gemini. A stale legacy key cannot re-enable a completion tier.

**Independent Test**: Run a chat turn, structured extraction, a batched scoring sweep, and a simulator critique with only OpenCode credentials; confirm zero Google completion invocations. Force both OpenCode tiers to fail and confirm one clear error and zero Gemini attempts.

### Tests for User Story 1

- [X] T009 [P] [US1] (AGY-352) Write failing allowlist tests in `src/server/api/WorkflowService.test.ts`: reject `provider`, `geminiApiKey`, `openCodeApiKey`, `tools`, `responseSchema`; accept `primaryModel`, `fallbackModel`, `temperature`, `maxOutputTokens`.

### Implementation for User Story 1

- [X] T010 [US1] (AGY-351) Reduce `src/server/lib/llm.ts` `resolveTargetChain` to OpenCode primary + fallback; delete the last-resort Gemini push, `isMultimodalPrompt`, and the inline-data forced route; keep forced-Gemini only for googleSearch tools and explicit legacy mode.
- [X] T011 [US1] (AGY-353) In `src/server/lib/llm.ts`, make `executeGeminiLLM` and `buildTierModel` use `config.geminiApiKey` or the test-mode mock only; delete `GEMINI_API_KEY`/`GOOGLE_API_KEY` reads; replace `Gemini API Quota Exhausted` with a provider-neutral error naming model and tier.
- [X] T012 [US1] (AGY-354) In `src/server/lib/llm.ts`, make `createPartnerChatModels` two-tier OpenCode; keep legacy Gemini's two-tier shape; throw a clear error when legacy mode is selected outside test without an explicit credential.
- [X] T013 [US1] (AGY-358) Remove the `GEMINI_API_KEY`/`GOOGLE_API_KEY` resolution and `geminiApiKey` field from `src/server/agents/job-finder/tailoringAgent.ts`.
- [X] T014 [P] [US1] (AGY-357) Remove `geminiApiKey` from `src/server/agents/market-pulse/marketPulseRunner.ts`.
- [X] T015 [P] [US1] (AGY-355) Remove `geminiApiKey` from `src/server/agents/market-pulse/distillationService.ts`.
- [X] T016 [P] [US1] (AGY-356) Remove `geminiApiKey` from `src/server/agents/market-pulse/missionWorker.ts`.
- [X] T017 [US1] (AGY-359) Replace the blind spread of `req.body.llmConfig` with an allowlist in `src/server/api/WorkflowService.ts`; remove `GEMINI_API_KEY`.
- [X] T018 [P] [US1] (AGY-361) Update the provider comment in `src/server/agents/account-partner/AccountPartner.ts` to "OpenCode Go primary/fallback".
- [X] T019 [US1] (AGY-360) Add a route-level regression test in `src/server/api/routes.test.ts` proving `/api/workflow/start` ignores `llmConfig.provider='gemini'` and `llmConfig.geminiApiKey` (depends on T017; gates T020).
- [X] T020 [US1] (AGY-362) Verify US1 against `quickstart.md` Scenarios A–C: zero Gemini completion attempts, one clear error on double failure, stale legacy keys ignored (depends on T013–T019).

> **Phase Retrospective**: The completion chain is now exactly two OpenCode tiers. The both-fail test surfaces an error after five attempts (two tiers plus three fallback retries) and never calls Google. Preserved the legacy `callLLM` behaviour where an omitted `config.fallbackModel` means a single-tier Gemini chain (the `Transient error with no fallback configured` test depends on it). Client `llmConfig` is allowlisted; the legacy `model` field is mapped to `primaryModel`.

---

## Phase 4: User Story 2 — Scanned PDFs Land in PENDING Manual Entry (Priority: P1)

**Goal**: Local-only PDF extraction. Scanned, below-threshold, empty, or malformed PDFs return a successful `PENDING` profile with a clear manual-entry warning. No OCR, no multimodal payload, no 5xx. Replacement uploads preserve the existing profile.

**Independent Test**: Upload a digital PDF, then a scanned PDF, an empty PDF, and a corrupt PDF. Confirm the first proceeds and the latter three return 200 `PENDING` with the warning. Confirm a scanned replacement returns 200 `success:false` and leaves the profile unchanged.

### Tests for User Story 2

- [X] T021 [P] [US2] (AGY-364) Update `src/server/api/onboarding.test.ts`: remove the GoogleGenAI mock; add below-threshold → `PENDING`, parse-error → `PENDING`, empty-text → `PENDING`, and unreadable replace-resume → 200 `success:false` with the existing profile preserved and no workflow mutation.

### Implementation for User Story 2

- [X] T022 [US2] (AGY-363) In `src/server/api/lib/resume.ts`, remove the OCR tier and `extractResumeWithGemini`; drop `'gemini-ocr'` from `DocumentExtractionMetadata.method`; below-threshold/parse-error/empty → log `failed` and return `''`; use `resumeMinTextChars`.
- [X] T023 [US2] (AGY-365) In `src/server/api/onboarding.ts`, remove `'No Gemini API key'` branches and Gemini comments; return 200 `{ thread_id: null, profile: { status: 'PENDING' }, extraction_warning: <manual-entry copy> }` for empty extraction.
- [X] T024 [US2] (AGY-366) In `src/server/api/onboarding.ts`, make `/replace-resume` return 200 `{ success:false, extraction_warning, profile: <existing> }` for unreadable PDFs; do not call `performSmartMerge` or `workflow.updateState`; no 502.
- [X] T025 [P] [US2] (AGY-368) Surface `extraction_warning` and the manual-entry prompt in `src/client/hooks/useOnboardingUpload.tsx` / `src/client/components/OnboardingModal.tsx`; no visual redesign.
- [X] T026 [US2] (AGY-369) Verify US2 against `quickstart.md` Scenarios D–F: digital extraction, PENDING regression, replacement preservation, zero multimodal payloads.

> **Phase Retrospective**: Resume extraction is local-only; OCR and `extractResumeWithGemini` are deleted. Scanned/empty/corrupt PDFs return 200 + `PENDING` + manual-entry copy; `/replace-resume` returns 200 `success:false` and preserves the existing profile. Gotcha: `onboarding.test.ts` needed a `pdf-parse` mock because the old tests relied on the OCR mock to produce text.

---

## Phase 5: User Story 3 — Grounding Stays Funded, Fail-Loud, and Independent (Priority: P2)

**Goal**: Google Search Grounding remains the funded fallback behind Exa. Its credential resolves only from `GEMINI_GROUNDING_API_KEY` (test mock allowed); a missing key is an explicit error. Grounding model/credential resolution is independent of completion.

**Independent Test**: Run the grounding leg with the funded key (citations returned). Remove the key in a production-like environment and confirm the explicit error, no placeholder-signed request, and Exa-only discovery continues. Confirm test mode still mocks.

### Tests for User Story 3

- [X] T027 [P] [US3] (AGY-370) Update `src/server/lib/search/googleSearchClient.test.ts`: configured key succeeds; missing key outside test throws `Grounding is not configured: set GEMINI_GROUNDING_API_KEY`; test mode uses the mock; grounding model independent of `OPENCODE_*`.

### Implementation for User Story 3

- [X] T028 [US3] (AGY-367) In `src/server/lib/search/googleSearchClient.ts`, use `getGroundingConfig()` inside the `try`; remove `'mock-api-key'` and `GEMINI_API_KEY`/`GOOGLE_API_KEY` fallbacks; keep the `[GoogleSearchClient] Grounding query failed` log.
- [X] T029 [US3] (AGY-372) In `src/server/agents/job-finder/scoringEngine.ts`, delete the unused grounding/completion key resolution and `geminiApiKey` field.
- [X] T030 [P] [US3] (AGY-374) Update `src/server/lib/search/README.md` to state that Gemini is retained for grounding only.
- [X] T031 [US3] (AGY-373) Verify US3 against `quickstart.md` Scenarios G–H: funded grounding sweep, missing-key error, circuit-breaker/Exa-only behaviour.

> **Phase Retrospective**: Grounding now owns its credential/model resolver; a missing key outside test mode raises before any request is signed. Live grounding sweep returned 2 citation chunks on `gemini-3.8-flash`. Gotcha: `vitest.setup.ts` loads `.env`, so unit tests must stub `GEMINI_GROUNDING_API_KEY` empty to assert the mock/error path and must not assert the literal mock key in generic tests.

---

## Phase 6: User Story 4 — Leaner Secret Surface and Truthful Documentation (Priority: P3)

**Goal**: The model catalog is config-derived; the retired credential is removed through the safe Terraform/Cloud Build sequence; production returns to six secrets; every doc states the final architecture.

**Independent Test**: `GET /api/models` returns configured models with no Google call. `terraform plan` shows one clean destroy and no service update. `gcloud run services describe` shows no reference; a cold start and live grounding sweep succeed. A repository audit finds zero stale claims.

### Tests for User Story 4

- [X] T032 [P] [US4] (AGY-371) Update `src/server/api/routes.test.ts`: config-derived catalog, no Google call, `provider`/`groundingModel` preserved, duplicates collapsed.
- [X] T033 [P] [US4] (AGY-376) Create `src/client/hooks/useModels.test.ts`: no gemini/gemma filter; configured primary reordered first; "Server Default" preserved.

### Implementation for User Story 4

- [X] T034 [US4] (AGY-375) In `src/server/api/routes.ts`, remove `GoogleGenAI`; build `/api/models` from `getLlmProviderConfig()` + `getLlmModels()` (primary, fallback, grounding), deduplicated and labelled.
- [X] T035 [US4] (AGY-378) In `src/client/hooks/useModels.ts`, remove the gemini/gemma filter and map the server list as-is.
- [X] T036 [P] [US4] (AGY-377) Finalize `.env.example`: remove `GEMINI_API_KEY`; document the grounding key as the only Gemini credential; mark completion model vars legacy/optional; add `RESUME_MIN_TEXT_CHARS` and the alias note.
- [X] T037 [P] [US4] (AGY-382) Rewrite the `AGENTS.md` LLM section outside the PROTECTED block: OpenCode Go sole completion runtime; Gemini exclusively for grounding as Exa's fallback; scanned PDFs → `PENDING`.
- [X] T038 [P] [US4] (AGY-381) Update `docs/deployment/gcp-cloud-run.md`: six-secret inventory, unbind-before-destroy sequence, `--remove-secrets`, the `ignore_changes` ownership split, cold-start verification, live grounding sweep, and the grounding revisit note.
- [X] T039 [P] [US4] (AGY-379) Update `docs/designs/system-architecture.md`: remove Gemini completion/OCR labels; keep the grounding leg.
- [X] T040 [P] [US4] (AGY-380) Update `evals/README.md`: configured completion provider wording; remove `GEMINI_API_KEY` instructions.
- [X] T041 [US4] (AGY-384) Remove `GEMINI_API_KEY` from `terraform/secrets.tf` `locals.secrets`.
- [X] T042 [US4] (AGY-386) Remove the `GEMINI_API_KEY` env block and legacy Gemini model env blocks from `terraform/cloudrun.tf`; add `lifecycle { ignore_changes = [template] }` to prevent the destroy apply from stripping operator-managed `OPENCODE_*`.
- [X] T043 [P] [US4] (AGY-383) Update `terraform/README.md`: six-secret inventory and the Terraform-vs-Cloud-Build runtime ownership split.
- [X] T044 [US4] (AGY-385) Update `cloudbuild.yaml`: remove `GEMINI_API_KEY=test-key` and the deploy binding; add `--remove-secrets=GEMINI_API_KEY`; keep merge-style `--update-env-vars` for `OPENCODE_*`.
- [X] T045 [P] [US4] (AGY-388) Delete `scripts/smoke-gemini.ts` and confirm no package script references it.
- [X] T046 [P] [US4] (AGY-389) Rewrite `scripts/smoke-fallbacks.ts` to exercise the configured two-tier runtime instead of `ChatGoogleGenerativeAI`.
- [X] T047 [P] [US4] (AGY-387) Update `scripts/smoke-job-finder.ts`: gate on `OPENCODE_API_KEY`/`OPENCODE_PRIMARY_MODEL`; remove `DEFAULT_GEMINI_*` imports.
- [X] T048 [P] [US4] (AGY-390) Route `scripts/synthesize-user.ts` through `callLLM` instead of direct `GoogleGenAI` + `GEMINI_API_KEY`.
- [X] T049 [P] [US4] (AGY-393) Update `scripts/smoke-exa-artemis.ts` comments and remove retired env from `scripts/workflows/smoke-jev.yml`.
- [X] T050 [P] [US4] (AGY-391) Add the `CHANGELOG.md` Unreleased entry: Removed / Changed / Added / Security; follow the preceding two releases; no ticket keys.
- [ ] T051 [US4] (AGY-394) Execute the state-aware secret cutover: deploy code → unbind via Cloud Build → confirm no live reference → verify Terraform state → if no state, `gcloud secrets delete GEMINI_API_KEY`; if state exists, `terraform apply` a clean destroy → confirm six secrets → cold start → live grounding sweep → revoke the old key at the provider → remove the now-redundant `--remove-secrets` flag.

> **Phase Retrospective**: T027–T050 complete. T051 was executed on 2026-10-29 via the state-less path: Cloud Build deployed the new revision, the serving revision had no `GEMINI_API_KEY` binding, the Terraform blueprint was confirmed to have no live state, the container was deleted with `gcloud secrets delete`, and the project returned to six secrets. Health 200; OpenCode completion and funded-key grounding smokes passed. The only remaining T051 item is provider-side revocation of the retired key at Google AI Studio.

---

## Phase 7: Test Suite Alignment (Dedicated Test Phase)

**Purpose**: The authoritative regression proof for the removal. These suites are explicitly required by the spec (FR-021) and the user.

- [X] T052 [P] (AGY-392) Rewrite `src/server/lib/llm.test.ts`: two-tier chain; both fail → surfaced error (replaces "degrades to Gemini backup"); remove multimodal inline-data routing; stale `GEMINI_API_KEY`/`GOOGLE_API_KEY` ignored; provider-neutral quota error.
- [X] T053 [P] (AGY-398) Rewrite `src/server/api/lib/resume.test.ts`: remove the `extractResumeWithGemini` suite and OCR fallback assertions (~8 tests); add below-threshold, parse-error, and empty-text → `''`; assert zero `callLLM` calls; keep parser cleanup.
- [X] T054 [P] (AGY-396) Finalize `src/server/config/env.test.ts`: `GEMINI_API_KEY` not required; completion model vars optional; production OpenCode requirement; threshold alias precedence; grounding independence.
- [X] T055 [P] (AGY-397) Clean residual Gemini fixtures in `src/server/api/routes.test.ts`, `src/server/api/workflow.api.test.ts`, `src/server/agents/job-finder/tailoringAgent.test.ts`, `src/shared/lib/chatErrorTranslator.test.ts`.
- [X] T056 (AGY-395) Run `npm test`; reconcile every failure caused by the two-tier chain, removed OCR, config-derived catalog, or retired key. Do not silence failures with mocks that reintroduce Gemini completion.

> **Phase Retrospective**: The three named suites are aligned: `llm.test.ts` asserts a two-tier chain and a surfaced error, `resume.test.ts` has no OCR suite, and `env.test.ts` covers the required-field matrix and threshold alias. Residual Gemini fixtures were cleaned from the routes, workflow, tailoring, and error-translator tests.

---

## Phase 8: Polish & Cross-Cutting Concerns

**Purpose**: Repository-wide audit, full quality gate, convergence, and audit trail.

- [X] T057 [P] (AGY-401) Run the retired-reference audit: zero `GEMINI_API_KEY` reads in product source, Terraform, `.env.example`, and README; allowed non-product references are the cutover runbook, `--remove-secrets`, CHANGELOG, and negative tests. Zero `gemini-ocr` / `extractResumeWithGemini` / `geminiBackup` / `Gemini API Quota Exhausted` in product code; `mock-api-key` absent from completion/search code. Confirm `specs/AGY-295-*` untouched.
- [X] T058 [P] (AGY-399) Execute `quickstart.md` Scenarios A–K and record evidence for completion, double failure, stale key, digital PDF, PENDING, replacement preservation, grounding, missing grounding key, model catalog, and the secret cutover.
- [X] T059 (AGY-402) Run `npm run lint` until clean.
- [X] T060 (AGY-400) Run `npm run test:e2e` until green, including the onboarding journey and the PENDING upload contract.
- [X] T061 (AGY-406) Run `npm run eval:prompts` until 100% of assertions pass through the real completion provider; document any external-quota gap as a tracked follow-up.
- [X] T062 (AGY-403) Run `/speckit-converge`; append any remaining unbuilt work with fresh task IDs and resolve spec gaps.
- [X] T063 (AGY-405) Run `evidence-collector` + `reality-checker`; attach the gate evidence, grep audit, cold-start proof, and live grounding sweep to the PR/issue.
- [X] T064 (AGY-404) Append the Phase Retrospective to `specs/AGY-342-remove-gemini-fallbacks/tasks.md` and push the retrospective + verification matrix as comments to AGY-342 and AGY-295.

> **Phase Retrospective**: Final gates pass: lint clean, 1,266 unit tests passed / 1 skipped, 17/17 E2E, 3/3 prompt evaluations. The grep audit is clean for product/deploy docs. T051 remains the only gated operational task.

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: No dependencies; can start immediately.
- **Foundational (Phase 2)**: Depends on Setup; **blocks all user stories**.
- **US1 (Phase 3)**: Depends on Foundational. No dependency on US2–US4.
- **US2 (Phase 4)**: Depends on Foundational. Independent of US1, but both are P1 and should ship together because US1 removes the completion fallback while US2 removes the OCR code that still consumes it.
- **US3 (Phase 5)**: Depends on Foundational and on US1's `llm.ts` rewrite (T010/T011) for the forced-Gemini branch. Otherwise independent.
- **US4 (Phase 6)**: Depends on Foundational and on the final code shape from US1–US3 (docs must describe the shipped architecture). The secret cutover (T051) additionally depends on the code being merged and deployed.
- **Test Suite Alignment (Phase 7)**: Depends on the implementation tasks it asserts (T010–T012 for llm, T022 for resume, T004–T005 for env, T034 for routes).
- **Polish (Phase 8)**: Depends on all desired stories and Phase 7.

### User Story Dependencies

| Story | Depends on | Can run in parallel with | Notes |
|---|---|---|---|
| US1 | Foundational | US2 | Core MVP; no other story dependency |
| US2 | Foundational | US1 | Both P1; ship together for a coherent removal |
| US3 | Foundational, US1 (`llm.ts` forced branch) | US4 docs work | Grounding key helper is foundational; route integration touches `llm.ts` |
| US4 | Foundational, US1–US3 code shape | — | Secret cutover is last and operationally gated |

### Critical Path

```text
T001 → T003 → T004 → T005 → T008
   → T010 → T011 → T012 → T013 → T017 → T019
   → T022 → T023 → T024 → T026
   → T028 → T031
   → T034 → T042 → T044 → T051
   → T052/T053/T054/T055 → T056
   → T057 → T059/T060/T061 → T062 → T063 → T064
```

### Within Each User Story

- Tests (where present in the story) before implementation.
- Config/resolver before runtime.
- Runtime before call-site cleanup.
- Implementation before story verification.
- Story complete before moving to the next priority, except US1/US2 which are both P1.

### Parallel Opportunities

- T002, T003, T006, T007 can run in parallel once their inputs exist.
- After Foundational, US1 and US2 can be staffed in parallel; they touch different files (`llm.ts`/agents vs `resume.ts`/`onboarding.ts`).
- Within US1: T013–T016 and T018 touch different call sites and can run in parallel.
- Within US4: T036–T040 (docs) and T043/T045–T050 (manifests/scripts/CHANGELOG) are independent; T041/T042/T044/T051 are the ordered Terraform/Cloud Build chain.
- Within Phase 7: T052–T055 touch different test files and can run in parallel; T056 is the serial reconciliation.
- Within Phase 8: T057 and T058 can run in parallel; T059–T061 are independent gates.

---

## Parallel Example: User Story 1

```text
# After T012, launch the call-site cleanups together:
Task: "Remove geminiApiKey from src/server/agents/market-pulse/marketPulseRunner.ts"        (T014)
Task: "Remove geminiApiKey from src/server/agents/market-pulse/distillationService.ts"      (T015)
Task: "Remove geminiApiKey from src/server/agents/market-pulse/missionWorker.ts"            (T016)
Task: "Update AccountPartner provider comment"                                              (T018)
```

## Parallel Example: User Story 4

```text
# Documentation sweep (after the code shape is fixed):
Task: ".env.example final"                    (T036)
Task: "AGENTS.md LLM section"                 (T037)
Task: "gcp-cloud-run.md runbook"              (T038)
Task: "system-architecture.md"                (T039)
Task: "evals/README.md"                       (T040)

# Tooling cleanup:
Task: "Delete scripts/smoke-gemini.ts"         (T045)
Task: "Repoint scripts/smoke-fallbacks.ts"    (T046)
Task: "Gate scripts/smoke-job-finder.ts"      (T047)
Task: "Route scripts/synthesize-user.ts"      (T048)
Task: "Clean scripts/smoke-exa-artemis.ts + smoke-jev.yml" (T049)
```

---

## Implementation Strategy

### MVP First (US1 + US2)

US1 and US2 are both P1 and together form the coherent MVP: one completion runtime and no OCR path. Delivering US1 alone leaves the OCR code consuming the removed completion semantics; delivering US2 alone leaves Gemini completion fallbacks alive.

1. Complete Phase 1 (Setup).
2. Complete Phase 2 (Foundational).
3. Complete Phase 3 (US1) and Phase 4 (US2).
4. Complete Phase 7's `llm.test.ts` and `resume.test.ts` alignment for those stories.
5. **STOP and VALIDATE**: run quickstart Scenarios A–F independently.
6. Deploy the MVP code while the retired secret still exists; verify completion, PENDING, and grounding.

### Incremental Delivery

1. Setup + Foundational → foundation ready.
2. US1 → two-tier completion → verify A–C.
3. US2 → local-only extraction/PENDING → verify D–F.
4. US3 → grounding hardening → verify G–H.
5. US4 → model catalog, docs, manifests → verify I, then execute the secret cutover → verify J.
6. Phase 7 → suite-wide regression proof.
7. Phase 8 → full gate, convergence, evidence, retrospective.

### Parallel Team Strategy

- One engineer on US1 (`llm.ts` + completion call sites).
- One engineer on US2 (`resume.ts` + `onboarding.ts` + client warning).
- After US1's `llm.ts` changes, one engineer on US3 (grounding).
- US4 docs/manifests can start once the code shape is agreed; the secret cutover is serial and gated.

---

## Notes

- [P] tasks touch different files and have no dependency on each other.
- Every user story is independently testable; US1/US2 share the P1 release but not files.
- The secret cutover (T051) is the only irreversible operational step; do not start it before T044 and T042 are merged and deployed.
- Never edit `specs/AGY-295-opencode-go-llm-provider/`.
- Commit after each task or logical group; the human operator owns commits.
- Phase retrospectives are mandatory (Constitution IX) and must be synced to Jira.

---

## Phase 9: Convergence (QA Follow-Up)

**Purpose**: Close the gaps found by the pre-PR evidence and reality checks after Phase 8.

- [X] T065 (AGY-408) Replace the retired `GEMINI_API_KEY` block with the OpenCode completion variables in `README.md` (SC-004 / SC-008)
- [X] T066 (AGY-409) Sanitize `stateUpdates.llmConfig` and legacy checkpoint `llmConfig` in `WorkflowService.resumeWorkflow` so provider/credential fields cannot be injected or reused (FR-001 / FR-002)
- [X] T067 (AGY-407) Provision `OPENCODE_PRIMARY_MODEL` / `OPENCODE_FALLBACK_MODEL` in `terraform/cloudrun.tf` and `cloudbuild.yaml` so a fresh deployment can boot (FR-019 / plan DR)
- [X] T068 (AGY-412) Add E2E coverage for the unreadable-PDF `PENDING` contract in `e2e/onboarding.spec.ts` (FR-008 / SC-002)
- [X] T069 (AGY-411) Add old-key revocation to the secret cutover runbook in `docs/deployment/gcp-cloud-run.md` (FR-018 / security)
- [X] T070 (AGY-410) Re-run lint, unit, E2E, and prompt-eval gates after the QA follow-up

> **Phase Retrospective**: The pre-PR QA division rejected the first pass and caught four real gaps: `README.md` still instructed operators to set `GEMINI_API_KEY`; `/api/workflow/resume` accepted `stateUpdates.llmConfig` without the allowlist; Terraform/Cloud Build did not provision the OpenCode model IDs for a fresh boot; and the `PENDING` UX had no browser coverage. All four are fixed, and the cutover runbook now also requires revoking the old key at the provider. A second re-check certified the result; its non-blocking findings were also cleared: `LLM_PROVIDER=opencode` is pinned in Terraform/Cloud Build, the model-pinning semantics are documented, and persisted legacy model IDs are dropped on resume. All gates re-ran green.
