# Phase 1 Contracts: AGY-342 — LLM Runtime, Grounding & Resume Extraction

**Branch**: `016-remove-gemini-fallbacks` | **Date**: 2026-10-28 | **Spec**: [spec.md](./spec.md)

---

## 1. Environment Contract

### Canonical configuration (production)

```ini
# Completion — OpenCode Go is the sole completion runtime
LLM_PROVIDER="opencode"
OPENCODE_API_KEY="opencode_..."
OPENCODE_BASE_URL="https://opencode.ai/inference/go/openai/v1"
OPENCODE_PRIMARY_MODEL="<configured-primary-model>"
OPENCODE_FALLBACK_MODEL="<configured-fallback-model>"
OPENCODE_USER_AGENT="atlas-agent/1.2.0"

# Resume extraction — local-only threshold (default 150)
RESUME_MIN_TEXT_CHARS="150"

# Google Search Grounding — the only retained Gemini credential
GEMINI_GROUNDING_API_KEY="AIza..."
GEMINI_GROUNDING_MODEL="gemini-3.8-flash"
```

### Optional / legacy-only configuration

```ini
# Legacy Gemini test harness only. Never required in production.
# Selecting LLM_PROVIDER=gemini outside test logs a deprecation warning.
# LLM_PROVIDER="gemini"
# GEMINI_PRIMARY_MODEL="gemini-3.8-flash"
# GEMINI_FALLBACK_MODEL="gemini-3.7-flash"

# One-release compatibility alias for RESUME_MIN_TEXT_CHARS
# RESUME_OCR_MIN_CHARS="150"
```

### Removed configuration

```ini
# REMOVED — no product code may read these
GEMINI_API_KEY
GOOGLE_API_KEY
```

### Validation rules

| Rule | Enforcement |
|---|---|
| `OPENCODE_API_KEY` and `OPENCODE_PRIMARY_MODEL` required in production when `LLM_PROVIDER !== 'gemini'` | Startup Zod validation |
| `GEMINI_GROUNDING_API_KEY` required outside test mode when grounding is invoked | `getGroundingConfig()` throws |
| `RESUME_MIN_TEXT_CHARS` wins over `RESUME_OCR_MIN_CHARS` | Resolver precedence |
| Test-mode placeholders permitted only when `NODE_ENV=test` or `E2E_MOCK_FIRESTORE=true` | `isMockEnv()` guard |
| No completion credential may be sourced from a Gemini variable | Deleted reads + grep audit |

---

## 2. Provider Routing Contract

| Workload | Provider | Model resolution | Failure behaviour |
|---|---|---|---|
| Onboarding/coaching chat (`AccountPartner`) | OpenCode Go | `OPENCODE_PRIMARY_MODEL` → `OPENCODE_FALLBACK_MODEL` | Surface error; no Gemini attempt |
| Structured extraction (all onboarding nodes) | OpenCode Go | same | Surface error; no Gemini attempt |
| Job scoring (`scoringEngine`) | OpenCode Go | same | Surface error; no Gemini attempt |
| Tailoring (`tailoringAgent`, `/api/tailor/resume`) | OpenCode Go | same | Surface error; no Gemini attempt |
| Simulator (`workflow.ts`) | OpenCode Go | same | Surface error; no Gemini attempt |
| Market Pulse synthesis | OpenCode Go | same | Surface error; no Gemini attempt |
| Live Google Search Grounding (`googleSearchClient`, `googleSearchProvider`) | Google Gemini | `GEMINI_GROUNDING_MODEL` | Circuit breaker → Exa-only discovery; logged |
| Scanned/unreadable PDF | none | n/a | `PENDING` manual entry; no AI call |
| `LLM_PROVIDER=gemini` (test/legacy only) | Google Gemini | `GEMINI_PRIMARY_MODEL` → `GEMINI_FALLBACK_MODEL` | Deprecation warning outside test; clear error without credential |

**Invariants**:
- A completion request never crosses into Gemini.
- A grounding request never uses `GEMINI_PRIMARY_MODEL`, `GEMINI_FALLBACK_MODEL`, or a completion key.
- A multimodal inline-data prompt is not a routing signal; there are no legitimate callers after OCR removal.

---

## 3. Error Contract

All completion errors must identify the completion runtime, not a provider that was removed.

| Condition | Error surface | Retry? |
|---|---|---|
| OpenCode primary transient (`429`, `500`, `502`, `503`, `504`, timeout) | Fail over to fallback within `< 500ms`; if fallback also fails, surface one error | Yes, within budget |
| OpenCode primary and fallback exhausted | One error naming the runtime, models, and last upstream status | No |
| OpenCode configuration missing | `OpenCode Go is not configured: set OPENCODE_API_KEY and OPENCODE_PRIMARY_MODEL` | No |
| Grounding key missing outside test | `Grounding is not configured: set GEMINI_GROUNDING_API_KEY` | No |
| Grounding upstream failure | Logged; circuit breaker opens; Exa-only discovery continues | Circuit-breaker policy |
| Legacy Gemini selected without credential | `LLM_PROVIDER=gemini is a test-harness mode and requires an explicit Gemini credential` | No |
| Unreadable PDF | HTTP 200 + `extraction_warning`; no error thrown | n/a |

**Forbidden error strings**: `Gemini API Quota Exhausted` on an OpenCode tier, `No Gemini API key`, `Gemini API key is required` from a completion path.

---

## 4. `GET /api/models` Contract

**Auth**: required.

**Response 200**:

```json
{
  "models": [
    { "name": "<OPENCODE_PRIMARY_MODEL>", "displayName": "<primary> (Primary)" },
    { "name": "<OPENCODE_FALLBACK_MODEL>", "displayName": "<fallback> (Fallback)" },
    { "name": "<GEMINI_GROUNDING_MODEL>", "displayName": "<grounding> (Grounding)" }
  ],
  "primaryModel": "<OPENCODE_PRIMARY_MODEL>",
  "fallbackModel": "<OPENCODE_FALLBACK_MODEL>",
  "provider": "opencode",
  "groundingModel": "<GEMINI_GROUNDING_MODEL>"
}
```

**Rules**:
- No outbound Google/Gemini model-list call.
- Duplicates are collapsed by `name`.
- Missing optional models are omitted from `models` but remain `null`/absent in the scalar fields.
- The client maps the list as-is (no `gemini`/`gemma` filter).

---

## 5. `POST /api/onboarding/upload` Contract

**Request** (unchanged):

```json
{
  "resumeStorageUrl": "https://...",
  "mimeType": "application/pdf",
  "intent": "optional",
  "threadId": "optional"
}
```

**Response 200 — readable PDF** (unchanged shape):

```json
{ "thread_id": "...", "profile": { "...": "..." } }
```

**Response 200 — unreadable/scanned PDF** (new behaviour):

```json
{
  "thread_id": null,
  "profile": { "status": "PENDING" },
  "extraction_warning": "This PDF appears to be a scan or has no readable text. Please paste or type your resume details so Atlas can continue."
}
```

**Rules**:
- Never returns 5xx for an unreadable document.
- Never constructs a multimodal payload.
- Never reads a Gemini completion credential.
- The candidate remains in the onboarding flow and can complete the profile through chat.

---

## 6. `POST /api/onboarding/replace-resume` Contract

**Response 200 — readable replacement** (unchanged):

```json
{ "success": true, "profile": { "...": "..." }, "messages": [ ... ] }
```

**Response 200 — unreadable replacement** (new behaviour):

```json
{
  "success": false,
  "extraction_warning": "This replacement PDF appears to be a scan or has no readable text. Your existing profile has been kept unchanged.",
  "profile": { "...": "existing profile..." }
}
```

**Rules**:
- No `EXTRACTION_FAILED` 502 for an unreadable replacement.
- `performSmartMerge` and `workflow.updateState` are not called.
- The existing profile is returned unchanged.

---

## 7. Grounding Contract

**Entry point**: `searchWithGoogleGrounding(prompt, options?)`.

**Request construction**:

```ts
const { apiKey, model } = getGroundingConfig();
const config = {
  geminiApiKey: apiKey,
  primaryModel: options.model || model,
  temperature: options.temperature ?? 0,
  tools: [{ googleSearch: {} }],
};
```

**Rules**:
- `getGroundingConfig()` throws outside test mode when `GEMINI_GROUNDING_API_KEY` is absent.
- Resolution and request construction occur inside the `try` so `[GoogleSearchClient] Grounding query failed` is always logged.
- A grounding failure propagates to the caller's circuit breaker; it never falls back to completion.
- The grounding model is not derived from `OPENCODE_*` or `GEMINI_PRIMARY_MODEL`.

---

## 8. Secret Inventory Contract

```hcl
locals {
  secrets = [
    "OPENCODE_API_KEY",
    "MEM0_ATLAS_API_KEY",
    "GEMINI_GROUNDING_API_KEY",
    "SCHEDULER_SECRET",
    "EXA_API_KEY",
    "JEV_API_KEY"
  ]
}
```

**Deployment rules**:
- `terraform/secrets.tf` is a **portability blueprint** and lists exactly these six. It has never been applied to the production project; it is not the live state.
- `terraform/cloudrun.tf` binds exactly these six in the blueprint; `lifecycle { ignore_changes = [template] }` prevents a future Terraform apply from reconciling the live, Cloud Build/operator-managed runtime template.
- `cloudbuild.yaml` deploy lists exactly these six. During the cutover it also used `--remove-secrets=GEMINI_API_KEY` so the old binding could not survive; after verification that flag was removed.
- The retired secret is unbound through Cloud Build **before** removal. Because the live project has no Terraform state, the container is deleted with `gcloud secrets delete`; if Terraform state is adopted, the Terraform destroy path applies instead.
- Post-cutover verification: `gcloud secrets list` shows six; `gcloud run services describe` shows zero `GEMINI_API_KEY` references; a forced cold start succeeds; a live grounding sweep returns citations.

---

## 9. Repository Invariants (grep-auditable)

```text
# Product source must contain zero reads:
git grep -n "GEMINI_API_KEY" -- src ':!*.test.ts'                        → 0
git grep -n "GEMINI_API_KEY" -- terraform/ .env.example README.md        → 0

# Allowed non-product references (must not grow):
#   cloudbuild.yaml: --remove-secrets=GEMINI_API_KEY
#   docs/deployment/gcp-cloud-run.md: cutover runbook
#   CHANGELOG.md: removal entry
#   tests: negative assertions that the stale key is ignored

grep -rn "gemini-ocr\|extractResumeWithGemini\|geminiBackup" src/        → 0
grep -rn "Gemini API Quota Exhausted" src/                               → 0
grep -rn "mock-api-key" src/server/lib src/server/agents src/server/api  → 0 (exclude tests)
# Prohibited-identifier audit: zero retired or non-existent Gemini model identifiers.
```
