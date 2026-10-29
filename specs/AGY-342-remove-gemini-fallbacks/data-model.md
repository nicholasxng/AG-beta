# Phase 1 Data Model: AGY-342 — Remove Gemini Completion Fallbacks

**Branch**: `016-remove-gemini-fallbacks` | **Date**: 2026-10-28 | **Spec**: [spec.md](./spec.md) | **Plan**: [plan.md](./plan.md)

This feature introduces no persisted data entities and no Firestore schema migrations. The entities below describe runtime configuration, extraction results, and the deployment secret inventory that change shape.

---

## 1. `CompletionRuntimeConfiguration`

The resolved completion provider settings. Replaces the hybrid `LlmProviderConfig` shape after the Gemini backup fields are deleted.

| Field | Type | Source | Validation |
|---|---|---|---|
| `provider` | `'opencode' \| 'gemini'` | `LLM_PROVIDER`; explicit `gemini` only, otherwise `opencode` | `gemini` outside test logs a deprecation warning; never auto-selected |
| `openCodeApiKey` | `string \| undefined` | `OPENCODE_API_KEY` | Required in production when `provider='opencode'`; startup error if absent |
| `openCodeBaseUrl` | `string` | `OPENCODE_BASE_URL` → default | Trailing slashes stripped |
| `openCodeUserAgent` | `string` | `OPENCODE_USER_AGENT` → default | Non-empty |
| `primary` | `string` | active provider env → default (legacy only) | In `opencode` mode, missing `OPENCODE_PRIMARY_MODEL` is a configuration error at call time and startup error in production |
| `fallback` | `string` | active provider env → primary | Deduplicated against `primary` in the chain |
| `grounding` | `string` | `GEMINI_GROUNDING_MODEL` → default | Independent of `primary`/`fallback` |
| `resumeMinTextChars` | `number` | `RESUME_MIN_TEXT_CHARS` → `RESUME_OCR_MIN_CHARS` (legacy, warn) → `150` | Integer ≥ 1; invalid values fall back to default |

**Removed fields**: `geminiBackupPrimary`, `geminiBackupFallback`, `resumeOcrMinChars` (renamed).

**Validation rules**:
- `provider='gemini'` is the only path that resolves Gemini completion models.
- No field may be populated from `GEMINI_API_KEY` or `GOOGLE_API_KEY`.
- `grounding` must never be read from `primary` or `fallback`.
- `provider='opencode'` without a key or primary model is a valid *resolved* state only so the error can be surfaced at the call boundary; production startup rejects it.

**State transitions**:

```text
[env loaded]
   │
   ├─ LLM_PROVIDER='gemini' ──────────────► legacy Gemini (2 tiers, deprecation warning outside test)
   │
   └─ otherwise ──────────────────────────► OpenCode
          ├─ key + primary present ───────► ready
          └─ missing ─────────────────────► unresolved
                 ├─ production startup ───► fail fast (env validation)
                 └─ call time ────────────► clear configuration error
```

---

## 2. `GroundingConfiguration`

The only retained Gemini runtime configuration.

| Field | Type | Source | Validation |
|---|---|---|---|
| `apiKey` | `string` | `GEMINI_GROUNDING_API_KEY` → test-mode mock | Non-empty; outside test mode a missing key throws `Grounding is not configured: set GEMINI_GROUNDING_API_KEY` |
| `model` | `string` | `GEMINI_GROUNDING_MODEL` → `DEFAULT_GEMINI_GROUNDING_MODEL` | Non-empty |

**Validation rules**:
- Never derived from `CompletionRuntimeConfiguration`.
- Never sourced from `GEMINI_API_KEY` or `GOOGLE_API_KEY`.
- The placeholder values `'mock-api-key'`, `'mock-key'`, and `'test-key'` are permitted only when `isMockEnv()` is true.
- Resolution occurs inside the grounding call's error boundary so failures are logged and can trip the circuit breaker.

**State transitions**:

```text
[grounding invoked]
   ├─ key configured ─────────────► request signed with grounding key
   ├─ test mode, no key ──────────► mock key, request executed (mocked)
   └─ no key, not test ───────────► throw configuration error → circuit breaker records failure
```

---

## 3. `DocumentExtractionResult`

The outcome of resume text extraction. The OCR method and its metadata value are removed.

| Field | Type | Values | Notes |
|---|---|---|---|
| `text` | `string` | extracted text or `''` | `''` means unreadable → PENDING |
| `method` | `'pdf-parse' \| 'plain-text' \| 'failed'` | see left | `'gemini-ocr'` removed |
| `charCount` | `number` | ≥ 0 | Length of returned text |
| `durationMs` | `number` | ≥ 0 | Wall-clock extraction duration |

**Validation rules**:
- `text.length >= resumeMinTextChars` is required for `method='pdf-parse'`.
- `text/plain` always returns `method='plain-text'` (internal fixtures).
- Parse error, empty/whitespace text, or below-threshold text returns `text=''` and `method='failed'`.
- No multimodal payload may be constructed.
- `replace-resume` with an unreadable document does not produce a new `DocumentExtractionResult` for the workflow state; it returns the existing profile with a warning.

**State transitions**:

```text
upload/replace
   │
   ├─ text/plain ──────────────────────────► extracted (plain-text)
   ├─ PDF parses, length ≥ threshold ──────► extracted (pdf-parse) → workflow
   ├─ PDF parses, length < threshold ──────► unreadable (failed) → PENDING (upload)
   ├─ PDF parses to empty/whitespace ──────► unreadable (failed) → PENDING (upload)
   └─ PDF parse throws ────────────────────► unreadable (failed) → PENDING (upload)
```

For `replace-resume`, the two `unreadable` transitions return `{ success: false, extraction_warning, profile: existing }` and skip `performSmartMerge` and `workflow.updateState`.

---

## 4. `SecretInventory`

The target production credentials: the Terraform blueprint plus the live Secret Manager state.

| Secret | State after feature | Consumer |
|---|---|---|
| `OPENCODE_API_KEY` | Retained | Completion |
| `GEMINI_GROUNDING_API_KEY` | Retained | Google Search Grounding only |
| `MEM0_ATLAS_API_KEY` | Retained | Long-term memory |
| `SCHEDULER_SECRET` | Retained | Scheduler triggers |
| `EXA_API_KEY` | Retained | Primary discovery |
| `JEV_API_KEY` | Retained | TypeSafe JEV screening |
| `GEMINI_API_KEY` | **Removed** | None |

**Validation rules**:
- Exactly six secrets in `terraform/secrets.tf` (the portability blueprint) and in live Secret Manager after the cutover.
- `terraform/cloudrun.tf` binds exactly those six in the blueprint.
- `cloudbuild.yaml` deploy lists exactly those six. During the cutover it also used `--remove-secrets=GEMINI_API_KEY`; after verification that flag was removed.
- Because the live project has no Terraform state, the retired container is deleted with `gcloud secrets delete`; if Terraform state is adopted, the Terraform destroy path applies.

**State transitions**:

```text
[secret exists + bound]
   │ code stops reading it (deployed)
   ▼
[secret exists + unbound]          ← Cloud Build --remove-secrets
   │ gcloud secrets delete (no Terraform state)
   │   or terraform apply (if state exists)
   ▼
[secret destroyed]                 ← terminal; must not be recreated
```

Terraform must not reconcile the live container template during this transition (`lifecycle { ignore_changes = [template] }`), otherwise it would remove operator-managed `OPENCODE_*` variables.

---

## 5. `LegacyGeminiHarnessConfiguration` (test-only)

Not a production entity. Captures the retained `LLM_PROVIDER=gemini` shape so the test harness remains explicit.

| Field | Type | Source | Notes |
|---|---|---|---|
| `primary` | `string` | `GEMINI_PRIMARY_MODEL` → `DEFAULT_GEMINI_PRIMARY_MODEL` | Used only when legacy mode is explicit |
| `fallback` | `string` | `GEMINI_FALLBACK_MODEL` → `DEFAULT_GEMINI_FALLBACK_MODEL` | Deduplicated against primary |
| `credential` | `string \| undefined` | explicit `LLMConfig.geminiApiKey` or `isMockEnv()` mock | Never read from the environment |

**Validation rules**:
- Selecting legacy mode outside test logs a deprecation warning.
- Selecting legacy mode without an explicit credential or test mock throws a clear configuration error.
- The two-tier shape is unchanged so existing `AccountPartner` and `onboardingWorkflow` mocks survive.

---

## Relationships

```text
CompletionRuntimeConfiguration ──► OpenCode execution (sole completion path)
GroundingConfiguration         ──► Google Search Grounding (sole Gemini path)
LegacyGeminiHarnessConfiguration ─► vitest / legacy tooling only
DocumentExtractionResult       ──► PENDING manual entry (no AI provider)
SecretInventory                ──► Cloud Run runtime bindings
```

No entity is persisted to Firestore. No migration or backfill is required.
