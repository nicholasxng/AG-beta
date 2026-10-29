# Quickstart Validation: AGY-342 — Remove Gemini Completion Fallbacks

**Branch**: `016-remove-gemini-fallbacks` | **Date**: 2026-10-28

Runnable scenarios that prove the removal holds end-to-end. Contract details live in [contracts/llm-runtime-and-grounding.md](./contracts/llm-runtime-and-grounding.md); entity details live in [data-model.md](./data-model.md).

---

## Prerequisites

```bash
npm ci --legacy-peer-deps
cp .env.example .env
# Required for live scenarios:
#   OPENCODE_API_KEY, OPENCODE_PRIMARY_MODEL, OPENCODE_FALLBACK_MODEL
#   GEMINI_GROUNDING_API_KEY, GEMINI_GROUNDING_MODEL
#   (GEMINI_API_KEY must NOT be present)
npm run dev
```

Offline/mocked suites need no live credentials; `vitest.setup.ts` pins the legacy harness and `NODE_ENV=test`.

---

## Scenario A — Completion runs only on OpenCode

**Goal**: US1 / SC-001.

1. Send an onboarding chat turn and run a job discovery sweep.
2. Inspect server logs.

**Expected**:
- `[LLM Telemetry]` records `provider: opencode` with the configured primary or fallback model.
- Zero Google/Gemini completion invocations.
- Zero `GEMINI_API_KEY` reads (grep + log audit).

**Commands**:

```bash
npx vitest run src/server/lib/llm.test.ts
grep -rn "GEMINI_API_KEY" src/ | grep -v "\.test\." || true
```

---

## Scenario B — Double OpenCode failure surfaces one error

**Goal**: US1 / SC-003.

1. Set `OPENCODE_BASE_URL` to an unreachable endpoint (or simulate 503 for both models).
2. Send one chat turn.

**Expected**:
- One clear error naming the completion runtime and the failing models.
- No request to any Google endpoint.
- No `Gemini API Quota Exhausted` text.

**Commands**:

```bash
OPENCODE_BASE_URL="https://127.0.0.1:9/v1" npx vitest run src/server/lib/llm.test.ts -t "surfaces"
```

---

## Scenario C — A stale legacy key is ignored

**Goal**: US1 acceptance scenario 3 / FR-003.

1. Export `GEMINI_API_KEY=stale-key` and `GOOGLE_API_KEY=stale-key`.
2. Run a completion.

**Expected**:
- The call still uses OpenCode.
- No Gemini completion attempt is made.
- The stale key has no effect on provider selection.

**Commands**:

```bash
GEMINI_API_KEY=stale-key GOOGLE_API_KEY=stale-key npx vitest run src/server/lib/llm.test.ts
```

---

## Scenario D — Digital PDF extracts locally

**Goal**: US2 acceptance scenario 1 / FR-007.

1. Upload a digital PDF with a text layer.
2. Observe extraction logs.

**Expected**:
- `[Resume] Document extraction result` with `method: 'pdf-parse'` and `charCount >= RESUME_MIN_TEXT_CHARS`.
- Zero AI calls.
- Profile proceeds to the onboarding workflow.

**Commands**:

```bash
npx vitest run src/server/api/lib/resume.test.ts -t "digital"
```

---

## Scenario E — Scanned PDF lands in PENDING (deliberate regression)

**Goal**: US2 / FR-008 / FR-009.

1. Upload a scanned image-only PDF, or temporarily set `RESUME_MIN_TEXT_CHARS=999999` to force the boundary.
2. Observe the HTTP response and UI.

**Expected**:
- HTTP 200.
- `{ profile: { status: 'PENDING' }, extraction_warning: 'This PDF appears to be a scan or has no readable text...' }`.
- No multimodal payload, no OCR call, no 5xx.
- The candidate can complete their profile by typing/pasting details in chat.

**Recorded UX regression**: scanned PDFs are no longer transcribed automatically. This is accepted and must be documented in the CHANGELOG and deployment notes.

**Commands**:

```bash
RESUME_MIN_TEXT_CHARS=999999 npx vitest run src/server/api/lib/resume.test.ts src/server/api/onboarding.test.ts
```

---

## Scenario F — Unreadable replacement preserves the profile

**Goal**: FR-009 / data-model §3.

1. With an existing complete profile, call `POST /api/onboarding/replace-resume` with a scanned PDF.

**Expected**:
- HTTP 200.
- `{ success: false, extraction_warning: '...existing profile has been kept unchanged.' }`.
- The returned profile equals the existing profile.
- No `performSmartMerge`, no `workflow.updateState`, no 502.

**Commands**:

```bash
npx vitest run src/server/api/onboarding.test.ts -t "replace"
```

---

## Scenario G — Grounding works on the funded key

**Goal**: US3 / FR-012 / SC-004.

1. Run a discovery sweep that exhausts Exa or forces the grounding leg.
2. Inspect logs and results.

**Expected**:
- `[GoogleSearchClient] Grounding query executed successfully` with `chunksCount > 0`.
- Citations returned.
- Telemetry shows grounding used `GEMINI_GROUNDING_API_KEY`, not a completion credential.

**Commands**:

```bash
npx vitest run src/server/lib/search/googleSearchClient.test.ts
npm run dev   # run a live discovery sweep from the UI
```

---

## Scenario H — Missing grounding key fails loud

**Goal**: US3 / FR-013 / SC-005.

1. Unset `GEMINI_GROUNDING_API_KEY` with `NODE_ENV=production`.
2. Invoke the grounding leg.

**Expected**:
- `Grounding is not configured: set GEMINI_GROUNDING_API_KEY`.
- No request signed with `'mock-api-key'`, `GEMINI_API_KEY`, or `GOOGLE_API_KEY`.
- The circuit breaker records the failure; Exa-only discovery remains usable.
- In test mode, the mock path still works.

**Commands**:

```bash
npx vitest run src/server/lib/search/googleSearchClient.test.ts -t "grounding key"
```

---

## Scenario I — Model catalog is config-derived

**Goal**: clarification decision / FR-005.

1. `GET /api/models` with auth.

**Expected**:
- `models` contains the configured primary, fallback, and grounding entries.
- `provider: 'opencode'`, `primaryModel`/`fallbackModel` match env, `groundingModel` matches the grounding env.
- No outbound Google model-list call.
- The client picker shows those entries without filtering.

**Commands**:

```bash
npx vitest run src/server/api/routes.test.ts -t "models"
```

---

## Scenario J — Secret cutover (operational, state-aware)

**Goal**: US4 / FR-018 / FR-019 / SC-006.

**Unbind first. Delete second. Never delete while Terraform state still manages the secret.**

1. Merge and deploy the code that no longer reads or requires `GEMINI_API_KEY`. Verify Scenarios A–I on that revision while the secret still exists.
2. The Cloud Build deploy uses `--remove-secrets=GEMINI_API_KEY`, drops it from `--update-secrets`, and keeps merge-style `--update-env-vars` so `OPENCODE_*` survives. Deploy. Confirm the running revision has no `GEMINI_API_KEY` reference.
3. Verify Terraform state:
   - **No state (this project):** `gcloud secrets delete GEMINI_API_KEY --project=$PROJECT_ID --quiet`. The Terraform blueprint already lists six secrets and cannot recreate the container because it has no state.
   - **State exists:** remove the key from `terraform/secrets.tf`, `terraform plan` (one secret + one IAM destroy, no service update), `terraform apply`.
4. Confirm `gcloud secrets list` shows exactly six.
5. Force a cold start (scale to zero, then send a request). Run a live grounding sweep and a completion smoke.
6. Revoke the old key at the Google provider.
7. Remove the now-redundant `--remove-secrets` flag from `cloudbuild.yaml` and redeploy once.

**Expected**:

```bash
gcloud run services describe ag-beta-service --region=us-central1 \
  --format='value(spec.template.spec.containers[0].env)' | grep GEMINI_API_KEY
# → no output

gcloud secrets list --project=$PROJECT_ID --format='value(name)' | wc -l
# → 6 (no GEMINI_API_KEY)

curl -f https://atlas.nicholasng.me/api/health
# → 200
```

---

## Scenario K — Quality gates

```bash
npm run lint
npm test
npm run test:e2e
npm run eval:prompts
```

**Expected**: all pass. If external provider quotas block `eval:prompts`, record the gap with the exact failure and track it as a follow-up (as on AGY-295).

Then run:

- `/speckit-converge` — zero unresolved spec gaps.
- `evidence-collector` + `reality-checker` — pre-PR certification.

---

## Repository audit

```bash
# Product source must contain zero reads:
git grep -n "GEMINI_API_KEY" -- src ':!*.test.ts'                        # 0
git grep -n "GEMINI_API_KEY" -- terraform/ .env.example README.md        # 0

# Allowed non-product references (must not grow):
#   cloudbuild.yaml: --remove-secrets=GEMINI_API_KEY
#   docs/deployment/gcp-cloud-run.md: cutover runbook
#   CHANGELOG.md: removal entry
#   tests: negative assertions that the stale key is ignored

grep -rn "gemini-ocr\|extractResumeWithGemini\|geminiBackup" src/        # 0
grep -rn "Gemini API Quota Exhausted" src/                               # 0
grep -rn "mock-api-key" src/server/lib src/server/agents src/server/api  # 0 (exclude tests)
# Prohibited-identifier audit: zero retired or non-existent Gemini model identifiers.
```
