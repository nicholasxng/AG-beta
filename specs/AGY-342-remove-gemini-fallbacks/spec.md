# Feature Specification: AGY-342 — Remove Gemini Completion Fallbacks (Retain Google Search Grounding)

**Feature Branch**: `016-remove-gemini-fallbacks`

**JIRA**: [`AGY-342`](https://nicholas-ng.atlassian.net/browse/AGY-342) (relates to [`AGY-295`](https://nicholas-ng.atlassian.net/browse/AGY-295))

**Created**: 2026-10-28

**Status**: Draft

**Input**: User description: "Remove the Gemini completion fallbacks (YAGNI simplification). Remove Gemini from the completion path only. Google Search Grounding is retained."

---

## Context & Intent

AGY-295 moved Atlas's primary text workloads to OpenCode Go but deliberately kept three Gemini safety nets: scanned-PDF multimodal OCR, cross-provider completion failover, and Google Search Grounding.

In operation, the first two safety nets have not earned their keep:

- The OCR path is exercised only by scanned/image-only PDFs, which are rare for the single-user audience, and it costs an extra provider credential, a multimodal code path, and a class of failure modes (large uploads, timeouts, inconsistent transcriptions).
- The cross-provider completion failover has never been the path that rescued a real request; OpenCode primary → fallback already covers transient upstream failures. Keeping a third and fourth Gemini tier preserves a billable credential, an entire model-resolution surface, and a second provider's failure semantics for a benefit that has not materialised.

This feature is a **deliberate simplification (YAGNI)**: one completion runtime, one funded grounding fallback. It also shrinks the production secret inventory from seven secrets back to the six-secret free-tier boundary.

Google Search Grounding is explicitly **out of scope for removal**. It remains the funded fallback behind Exa because Exa has not yet earned full trust for live-web discovery; the grounding key lives on a separate Google account with roughly $20 of credit.

---

## User Scenarios & Testing _(mandatory)_

### User Story 1 — Predictable Completion Runtime with an Honest Failure (Priority: P1)

As the Atlas operator and as a candidate using chat, job discovery, tailoring, and the Application Simulator, I want every completion request to run only on the OpenCode Go primary and fallback models, so that provider behaviour, cost, latency, and failure semantics are predictable — and when both tiers fail, I want a clear error rather than a silent switch to a different provider.

**Why this priority**: This is the core of the simplification. It removes the largest dead code path and the credential that funds it, and it makes failures observable instead of being masked by a cross-provider fallback.

**Independent Test**: Run an onboarding chat turn, a structured profile extraction, a batched job-scoring sweep, and an Application Simulator critique with only OpenCode credentials configured; confirm all requests succeed through OpenCode and that operational logs show no Google completion invocation. Then force both OpenCode tiers to fail and confirm the user receives one clear error and no Google completion request is attempted.

**Acceptance Scenarios**:

1. **Given** a configured OpenCode primary and fallback model, **When** any conversational, structured-extraction, scoring, tailoring, simulator, or market-synthesis request runs, **Then** it executes on the primary model, or on the fallback model after a transient primary failure, and never on a Google completion model.
2. **Given** both OpenCode tiers return errors or are exhausted, **When** the request exhausts its retry budget, **Then** the caller receives a single clear, user-readable error that identifies the completion runtime and the failing models, and no Google completion request is attempted.
3. **Given** a legacy `GEMINI_API_KEY` is still present in a local environment, **When** a completion request runs, **Then** the key is ignored and cannot re-enable a Gemini completion tier.

---

### User Story 2 — Scanned PDFs Land in PENDING Manual Entry Instead of Being Transcribed (Priority: P1)

As a candidate uploading a scanned or image-only PDF resume, I want the upload to complete quickly and tell me clearly that the document could not be read, so that I can paste or type my details manually rather than waiting minutes for OCR or receiving a silently empty profile.

**Why this priority**: Removing OCR is a user-visible regression and must be deliberate, bounded, and communicated. The upload must never fail with a server error or leave the user without a next step.

**Independent Test**: Upload a digital PDF (text extracts locally and proceeds normally), then upload a scanned image-only PDF and an empty/corrupt PDF; confirm the latter two return a successful upload response, place the profile in `PENDING`, and display a clear manual-entry prompt. Confirm no multimodal OCR request is made and no Gemini completion credential is consulted.

**Acceptance Scenarios**:

1. **Given** a digital PDF with a readable text layer above the configured threshold, **When** uploaded, **Then** its text is extracted locally with zero AI calls and the onboarding workflow proceeds as today.
2. **Given** a scanned image-only PDF, a PDF whose local text falls below the configured threshold, or a PDF whose local parse fails, **When** uploaded, **Then** the system skips OCR, returns an empty extraction, places the profile in `PENDING`, and presents a clear manual-entry message that explains the document could not be read.
3. **Given** the same unreadable document, **When** the upload completes, **Then** the HTTP response is a success (not a 5xx), the candidate remains in the onboarding flow, and no multimodal document payload is sent to any AI provider.
4. **Given** a candidate in `PENDING` manual entry, **When** they provide their details through chat, **Then** profile completion proceeds through the normal OpenCode-backed onboarding workflow.

---

### User Story 3 — Grounding Stays Funded, Fail-Loud, and Independent (Priority: P2)

As the Atlas operator running job discovery and market intelligence, I want Google Search Grounding to remain available as the fallback behind Exa using its dedicated funded key, so that live-web coverage does not depend on Exa alone — while a missing or unusable grounding key produces an explicit error instead of a placeholder credential that silently degrades results.

**Why this priority**: Grounding is the one Gemini capability that is explicitly retained. Its credential handling must become stricter than today, because the general-purpose completion key that used to mask a missing grounding key is being removed.

**Independent Test**: Run a discovery sweep with both Exa and grounding configured and confirm the grounding leg works on the funded key. Then remove the grounding key in a production-like environment and confirm a clear configuration error is raised (not a request signed with a placeholder), while the Exa-only path remains usable. In test mode, confirm the mock path still works.

**Acceptance Scenarios**:

1. **Given** a configured `GEMINI_GROUNDING_API_KEY`, **When** Exa results are insufficient and the grounding leg runs, **Then** the grounded query succeeds and citations are returned as today.
2. **Given** no grounding key and a production-like environment, **When** the grounding leg is invoked, **Then** the system raises a clear, actionable configuration error naming the missing variable, and does not send a request with a placeholder or borrowed completion key.
3. **Given** no grounding key and a test environment, **When** the grounding leg is invoked, **Then** the test mock path is used and the suite does not require live credentials.
4. **Given** the grounding key is present but its credit is exhausted or the provider is unavailable, **When** discovery runs, **Then** the existing circuit-breaker behaviour opens the grounding leg, discovery continues on Exa, and the condition is logged for the operator.
5. **Given** the active completion provider or model changes, **When** grounding runs, **Then** its model and credential resolution are unaffected by the completion provider selection.

---

### User Story 4 — A Leaner, Terraform-Owned Secret Surface and Truthful Documentation (Priority: P3)

As the Atlas operator, I want the retired completion credential removed through Terraform in the correct order and every environment template, deployment manifest, test, and governance document to describe the final architecture, so that the deployment returns to the six-secret boundary without recreating a billable secret and without stale instructions that would re-introduce Gemini completion.

**Why this priority**: The secret removal is operationally risky and documentation drift was a known trap in the previous cycle. It is lower priority than the behavioural changes but mandatory before the feature is complete.

**Independent Test**: Inspect Terraform state and Secret Manager and confirm the retired secret is destroyed (not recreated) and exactly six app secrets remain. Search the repository for claims that Gemini performs completion, OCR, or backup failover and confirm zero product-facing matches. Read the governance LLM section and confirm it states the final architecture.

**Acceptance Scenarios**:

1. **Given** the code change is merged and verified, **When** the retired completion credential is removed from the Terraform secret inventory and applied, **Then** Terraform performs a clean destroy of that secret and does not recreate it, and the deploy manifest binds only the remaining six secrets.
2. **Given** the code change is deployed without the retired credential, **When** a completion request and a grounding request run, **Then** both succeed using their respective OpenCode and grounding credentials.
3. **Given** the repository after the change, **When** an operator reads the governance LLM section, environment template, deployment guide, routing contracts, data model, and quickstart, **Then** each states that OpenCode Go is the sole completion runtime, Gemini is retained exclusively for Google Search Grounding as Exa's fallback, and scanned PDFs resolve to `PENDING` manual entry.
4. **Given** the repository after the change, **When** the unit, integration, end-to-end, and prompt-evaluation suites run, **Then** they pass with two-tier completion assertions, error-surfacing behaviour, no OCR suite, and an updated required-environment matrix.

---

### Edge Cases

- **Both OpenCode tiers fail during a streamed chat turn**: the candidate sees one clear error; the partial stream is terminated cleanly; no Google completion request is made and no conversation state is corrupted.
- **Both OpenCode tiers fail during a background sweep**: the run records the failure for the operator and stops that unit of work; it does not silently switch providers or leave a job listing half-scored.
- **A legacy completion credential is still set locally or in a stale deployment**: it is ignored for completion; the system does not warn-and-fallback to Gemini.
- **Local PDF text is exactly at, just above, or just below the configured threshold**: the threshold remains the single decision boundary between "proceed" and "PENDING"; there is no OCR tier behind it.
- **A PDF parses to whitespace or an empty string**: treated as unreadable → `PENDING` with the manual-entry message.
- **A PDF is malformed and the local parser throws**: treated as unreadable → `PENDING`; the parser is still cleaned up and the upload does not 5xx.
- **Grounding key is absent in production**: the grounding leg fails loudly with an actionable configuration error; Exa-only discovery remains usable.
- **Grounding credit is exhausted**: circuit breaker opens the grounding leg, Exa continues, and the operator sees a logged condition.
- **Legacy Gemini test-harness mode is selected in production**: the system does not silently obtain a completion credential from a retired or borrowed key; it produces a clear error unless a compatible credential is explicitly supplied.
- **Secret removal is attempted out of order (e.g., deleting while a Terraform state still manages it)**: the documented sequence must prevent this, because deletion while state exists causes Terraform to recreate the billable secret. This project's Terraform is a blueprint with no live state, so the live container is deleted directly only after the binding is removed.
- **Developer tooling still references the retired completion path**: the tooling is removed or repointed so no script can exercise a retired credential.

---

## Requirements _(mandatory)_

### Functional Requirements

**Completion runtime**

- **FR-001**: All completion workloads — conversational coaching, structured profile extraction, job scoring, resume tailoring, Application Simulator critiques, and Market Pulse synthesis — MUST execute exclusively on the OpenCode Go primary and fallback models defined by environment configuration.
- **FR-002**: When the OpenCode primary and fallback tiers both fail, the system MUST surface a single clear, user-readable error that identifies the completion runtime and the failing models; it MUST NOT attempt any Google/Gemini completion request.
- **FR-003**: The system MUST NOT require, read, or accept the retired general-purpose Gemini credential for completion. The credential MUST be removed from runtime validation, application configuration, deployment manifests, and the secret inventory.
- **FR-004**: `GEMINI_PRIMARY_MODEL` and `GEMINI_FALLBACK_MODEL` MUST be optional. Their absence MUST NOT block startup and MUST NOT re-enable Gemini completion; any remaining internal use MUST NOT create a completion tier.
- **FR-005**: The resolved provider configuration MUST no longer expose Gemini backup completion models. The model catalog exposed to the client MUST be derived from server configuration (OpenCode primary, OpenCode fallback, and the grounding model) and MUST NOT require a live Gemini model-list call; the client model picker MUST present only those configured models.
- **FR-006**: Retired Gemini completion code paths MUST be removed rather than left dormant, including the multimodal inline-data forced-route and any "Gemini backup" tier construction.

**Resume extraction**

- **FR-007**: PDF resume extraction MUST be local-only. When the local text layer is readable and meets the configured minimum, extraction MUST proceed with zero AI calls.
- **FR-008**: When a PDF is scanned/image-only, falls below the configured minimum readable text, parses to empty/whitespace, or fails local parsing, the system MUST skip OCR, return an empty extraction, and place the profile in `PENDING` manual entry with a clear user-facing warning.
- **FR-009**: An unreadable PDF upload MUST return a successful response (not a 5xx), MUST leave the candidate in the onboarding flow, and MUST NOT send a multimodal document payload to any AI provider.
- **FR-010**: The `PENDING` manual-entry path MUST allow the candidate to complete their profile through the normal OpenCode-backed onboarding conversation. The loss of automatic transcription for scanned PDFs is an accepted UX regression and MUST be recorded as such.
- **FR-011**: The minimum-readable-text threshold MUST remain a single, configurable decision boundary exposed as `RESUME_MIN_TEXT_CHARS` (default unchanged). `RESUME_OCR_MIN_CHARS` MUST still be honoured as a legacy alias for one release so existing deployments do not break, and the legacy name MUST be removed afterwards.

**Google Search Grounding (retained)**

- **FR-012**: Google Search Grounding MUST remain available as the funded fallback behind Exa, including the grounding client/provider, the grounded search entry point, its circuit-breaker leg, the Gemini execution primitive, and the forced-Gemini route used for grounded search.
- **FR-013**: Grounding credentials MUST resolve only from `GEMINI_GROUNDING_API_KEY`. In test mode a mock is permitted; in any other environment a missing key MUST produce a clear, actionable configuration error naming the missing variable. A placeholder key or a borrowed completion key MUST NEVER be used silently in production.
- **FR-014**: Grounding model and credential resolution MUST be independent of completion provider selection and completion model configuration.
- **FR-015**: When the grounding key is present but unusable (credit exhausted, provider unavailable), the existing circuit-breaker behaviour MUST open the grounding leg, allow Exa-only discovery to continue, and log the condition for the operator.
- **FR-016**: The `LLM_PROVIDER=gemini` mode MUST remain available only as a test-harness/legacy mode with its existing two-tier shape, so that existing workflow and agent test mocks continue to work. It MUST remain selectable in every environment but MUST log a prominent deprecation warning whenever selected outside the test environment, and it MUST NOT fail startup. It MUST NOT cause a Gemini completion credential to be required for normal operation.
- **FR-017**: A documented revisit note MUST capture the conditions under which Google Search Grounding can be retired (for example, when Exa demonstrably matches or exceeds grounding coverage and citation quality) and the fact that the grounding key is funded by a separate account with roughly $20 of credit.

**Secrets & deployment**

- **FR-018**: Removal of the retired completion credential MUST unbind it from the running service before deleting the container: code merged and verified → live binding removed through the deploy manifest → the live project's Terraform state verified → **if state exists**, the credential is removed from the Terraform inventory and a clean destroy is applied; **if no state exists** (this repository's Terraform is a portability blueprint and was never applied to production), the retired container is deleted directly with `gcloud secrets delete` → the credential is absent from the deploy secret binding list and the inventory returns to six → a live grounding sweep is verified on the funded key. Direct deletion is permitted only when no Terraform state manages the secret; if Terraform state is ever adopted, the Terraform-owned destroy sequence MUST be used to avoid recreation.
- **FR-019**: The production secret inventory MUST return to exactly six secrets, and deployment manifests MUST bind only those six.
- **FR-020**: The final architecture MUST be reflected consistently in governance guidance, environment templates, deployment documentation, routing contracts, data model, quickstart, and changelog. No product-facing document may state that Gemini performs completion, OCR, or backup failover.

**Tests & verification**

- **FR-021**: The unit and integration suites MUST reflect the two-tier completion chain, assert that a double OpenCode failure surfaces an error (rather than "degrades to Gemini backup"), remove the OCR-specific resume suite, and update the required-environment matrix so a missing retired credential does not fail tests.
- **FR-022**: The end-to-end and prompt-evaluation suites MUST pass against the retained architecture, and the feature MUST pass the repository's pre-PR gate (lint, unit/integration, end-to-end, prompt evaluation, convergence check, evidence collection, reality check).
- **FR-023**: Developer tooling and smoke scripts that exercise Gemini completion or scanned-PDF OCR MUST be removed or repointed so that no script depends on a retired credential or removed code path.

### Key Entities

- **CompletionRuntimeConfiguration**: The active completion provider, primary model, fallback model, endpoint, and credentials. After this feature it describes only OpenCode Go; it no longer carries Gemini backup completion models or a retired general-purpose credential.
- **GroundingConfiguration**: The credential and model used exclusively for Google Search Grounding. Independent of completion configuration, funded separately, and fail-loud when unconfigured outside test mode.
- **DocumentExtractionResult**: The outcome of resume extraction, now limited to local text extraction, plain text, or `PENDING` manual entry. The previous OCR method is retired.
- **SecretInventory**: The set of production credentials managed by Terraform and bound at deploy time. Target state: six secrets, with the retired completion credential destroyed once and never recreated.

---

## Success Criteria _(mandatory)_

### Measurable Outcomes

- **SC-001**: Across a full day of chat, structured extraction, job sweeps, simulator runs, and market synthesis, **zero** completion requests reach a Google/Gemini completion endpoint, verified by operational telemetry.
- **SC-002**: **100%** of scanned, below-threshold, empty, and malformed PDF uploads complete with a successful response and a `PENDING` profile plus a clear manual-entry message; **zero** 5xx responses and **zero** multimodal document requests for these cases.
- **SC-003**: When both OpenCode tiers are forced to fail, **100%** of exercised completion paths surface one clear error and **zero** Google completion attempts occur.
- **SC-004**: A production-like deployment starts and serves completion plus grounding with exactly **six** secrets configured; **zero** references to the retired completion credential remain in Terraform, deploy manifests, environment templates, or product documentation.
- **SC-005**: A missing grounding key outside test mode produces an explicit configuration error in **100%** of grounding invocations, with **zero** requests signed by a placeholder or borrowed key.
- **SC-006**: The retired credential is removed from the live project with **zero recreations**: the deploy unbinds it, the container is deleted, and the inventory is exactly six. If Terraform state is adopted, the destroy is exactly **one** clean destroy with zero recreations.
- **SC-007**: All quality gates pass together: lint clean, unit/integration green, end-to-end green, prompt evaluation at **100%** passing assertions (or a documented external-quota gap tracked as a follow-up).
- **SC-008**: A repository documentation audit finds **zero** statements claiming Gemini performs completion, scanned-PDF OCR, or backup failover, and confirms the governance LLM section states the final architecture.

---

## Assumptions

- The single-user, personal-tool deployment model still applies; a brief maintenance window during secret removal is acceptable and does not need zero-downtime orchestration.
- OpenCode Go's primary plus fallback tiers provide adequate availability for this workload; a third cross-provider completion tier is not required.
- Scanned/image-only PDF resumes are rare enough that `PENDING` manual entry is an acceptable regression, and the candidate can recover through the existing conversational onboarding flow.
- Exa remains the primary live-web discovery provider; Google Search Grounding remains a funded fallback on a separate Google account with roughly $20 of credit that the operator will top up as needed.
- The general-purpose `GOOGLE_API_KEY` is not a supported production credential after this change; only `GEMINI_GROUNDING_API_KEY` may authenticate retained Gemini usage.
- Terraform is the source of truth for secret lifecycle; Secret Manager payloads are populated out of band as today.
- Existing test mocks that pin `LLM_PROVIDER=gemini` and inject an explicit Gemini key remain valid for the legacy harness; they do not represent a production completion path.
- The legacy harness supplies any required Gemini key explicitly through call configuration; no product code reads the retired environment variable.
- The client model picker lists only the server-configured completion and grounding models; it no longer offers a live Gemini model catalog.
- `LLM_PROVIDER=gemini` remains selectable in every environment with a production deprecation warning rather than being rejected at startup.
- No new OCR provider (local or hosted) is introduced by this feature.
- No visual redesign beyond whatever the model-picker clarification requires.

## Dependencies

- AGY-295 (merged) supplied the hybrid provider architecture, the OpenCode Go gateway, the grounding/OCR paths, and the test harness this feature simplifies.
- A funded `GEMINI_GROUNDING_API_KEY` must already exist in Secret Manager before the retired credential is destroyed, so grounding survives the cutover.
- Terraform state and GCP project access are required for the sequenced secret removal.

## Out of Scope

- Removing or replacing Google Search Grounding.
- Changing Exa integration, query construction, or discovery ranking.
- Changing OpenCode Go gateway behaviour, model catalog, or telemetry beyond removing the Gemini fallback tiers.
- Adding a replacement OCR provider or a new document-processing vendor.
- Multi-tenant or enterprise credential-management changes.
- Editing the merged AGY-295 feature artifacts (Flow-Forward: this feature owns a new directory).
