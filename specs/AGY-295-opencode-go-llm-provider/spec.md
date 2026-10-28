# Feature Specification: AGY-295 — Migrate Primary LLM Provider to OpenCode Go with Environment-Driven Model Configuration

**Feature Branch**: `015-opencode-go-llm-provider`

**JIRA Epic**: [`AGY-295`](https://nicholas-ng.atlassian.net/browse/AGY-295)

**Created**: 2026-10-26

**Status**: Draft

**Input**: User description: "change the atlas LLM provider from google to opencode go."

---

## User Scenarios & Testing _(mandatory)_

### User Story 1 - Uninterrupted Conversational Onboarding & Career Coaching (Priority: P1)

As a candidate interacting with the Atlas Account Partner during onboarding and career coaching, I want all conversational turns, completeness evaluations, and profile synthesis to run through the configured OpenCode Go subscription provider rather than a daily-capped free tier, so that I can complete full multi-turn interviews and coaching sessions without hitting daily quota blocks.

**Why this priority**: The onboarding and coaching conversation is the primary entry point to Atlas and executes multiple AI evaluations per user message. Moving this workload to the subscription-backed provider immediately removes the daily request cap that blocks user onboarding.

**Independent Test**: Can be fully tested by initiating an onboarding interview, uploading a resume, and completing a multi-turn coaching conversation; verifies that the entire interview completes end-to-end without quota exhaustion errors and maintains conversational context across turns.

**Acceptance Scenarios**:

1. **Given** an authenticated candidate starting or continuing an onboarding or coaching conversation, **When** the assistant evaluates user input or generates a response, **Then** the request is processed by the configured primary model on OpenCode Go and streams the reply back to the candidate.
2. **Given** an ongoing multi-turn conversation in the same thread, **When** subsequent messages are exchanged, **Then** the system preserves session continuity with the provider so repeated conversation context benefits from upstream caching rather than counting as brand-new uncached context each turn.
3. **Given** a transient failure, rate limit, or regional availability restriction on the configured primary model, **When** the system retries, **Then** it automatically fails over to the configured fallback model—and if the primary provider is unreachable, degrades gracefully to the secondary backup provider—without losing conversation state.

---

### User Story 2 - Fast Local PDF Resume Text Extraction with OCR Safety Net (Priority: P1)

As a candidate uploading a PDF resume during onboarding, I want the system to extract embedded text directly from the PDF before sending my resume content to the AI agent—only invoking optical character recognition (OCR) when a PDF is a scanned image with no readable text layer—so that resume uploads finish in seconds rather than hanging for several minutes.

**Why this priority**: Standard digital PDFs already contain readable text, and OpenCode Go text models expect extracted text rather than raw PDF binaries. Extracting text locally first eliminates multi-minute AI transcription delays while keeping an OCR fallback for scanned documents.

**Independent Test**: Can be tested by uploading both a standard digital PDF resume and a scanned image-only PDF resume; verifies that digital PDFs extract text in under 1 second with zero external AI transcription calls, while scanned PDFs automatically fall back to OCR extraction and populate the candidate profile.

**Acceptance Scenarios**:

1. **Given** a candidate uploading a standard digital PDF resume containing embedded text, **When** the upload is processed, **Then** the system extracts the text directly in under 1 second without calling an external AI model for transcription and passes the text into the profile extraction workflow.
2. **Given** a candidate uploading a scanned image PDF where direct text extraction returns insufficient readable text, **When** the upload is processed, **Then** the system automatically falls back to multimodal OCR extraction with minimal latency overhead and hands the extracted text off to the profile extraction workflow.
3. **Given** a corrupted or unreadable PDF where both direct extraction and OCR fallback fail, **When** the upload completes, **Then** the system places the profile into a pending manual-entry state and prompts the user in chat without failing the upload.

---

### User Story 3 - High-Capacity Job Evaluation, Application Simulation & Market Intelligence (Priority: P2)

As a candidate using job discovery, the Application Simulator, resume tailoring, and Market Pulse intelligence, I want all general text generation and structured evaluation tasks to run on OpenCode Go while keeping live web-search grounding on the search-capable provider only when real-time web citations are needed, so that batch job evaluations and on-demand simulations run reliably without exhausting daily limits.

**Why this priority**: Job scoring, application simulator punchlists, and market intelligence summaries require multiple AI evaluations per run. Routing these through the subscription provider ensures high-volume reliability while preserving live web search only where required.

**Independent Test**: Can be tested by running a job discovery sweep and an on-demand application simulation; verifies that job scoring, simulator critiques, and tailoring punchlists execute through OpenCode Go while live web-search discovery queries continue returning grounded web results.

**Acceptance Scenarios**:

1. **Given** a job scoring, resume tailoring, Application Simulator critique, or Market Pulse synthesis task that does not require live web search, **When** executed, **Then** the system processes the evaluation using the configured OpenCode Go model tier.
2. **Given** an evaluation that requires structured data output (such as candidate profile extraction or application simulator punchlists), **When** returned by the provider, **Then** the output is normalized and validated cleanly against the expected structure even if the model wraps its output in formatting blocks.
3. **Given** a discovery or market-intelligence task that requires live web search and grounded citations, **When** executed, **Then** the system routes that specific query to the web-search-capable provider and returns verified web links.

---

### User Story 4 - Externalized Environment Configuration, Operational Visibility & Governance Alignment (Priority: P3)

As the application owner deploying Atlas across local development and cloud environments, I want all provider credentials, endpoints, primary/fallback model selections, and OCR fallback thresholds to be controlled entirely through environment variables—and reflected accurately across project governance documentation and deployment manifests—so that I can swap models or rotate providers at any time without modifying application code or violating repository guardrails.

**Why this priority**: AI model catalogs, pricing, and allowances evolve rapidly. Externalizing model identifiers and provider settings into environment configuration prevents vendor or model lock-in inside the codebase, while updating project documentation and deployment manifests ensures repository guardrails and cloud deployments stay aligned with the hybrid provider architecture.

**Independent Test**: Can be verified by changing the configured primary and fallback model identifiers in the environment configuration and observing via operational logs that subsequent requests immediately use the updated models without code changes, while deployment manifests and repository guidelines reflect the environment-driven provider setup.

**Acceptance Scenarios**:

1. **Given** the application starting in local development or cloud production, **When** configuration is loaded, **Then** the system reads the OpenCode Go credentials, base endpoint, primary model, fallback model, and OCR character threshold from environment variables.
2. **Given** any AI request completing through OpenCode Go, **When** logged, **Then** operational logs record the active provider, configured model name, response time, and reported subscription allowance usage without exposing secret keys.
3. **Given** repository governance documentation, environment templates, and cloud deployment manifests, **When** inspected after the migration, **Then** they accurately document the environment-driven OpenCode Go primary provider and backup/grounding provider variables rather than declaring exclusive single-provider usage.

---

### Edge Cases

- **Missing or Unconfigured Provider Variables**: If OpenCode Go credentials or model variables are not yet set in an environment, the system logs a clear configuration notice identifying the missing variables and falls back to the secondary provider if available.
- **Provider Workspace Region or Privacy Restrictions**: If the user's OpenCode Go workspace settings block a selected model due to regional privacy settings, the system automatically fails over to the configured fallback model and logs an actionable message indicating which workspace privacy setting needs adjustment.
- **Scanned or Unreadable PDF Uploads**: If a PDF contains no embedded text layer, the system automatically delegates to the OCR fallback; if both fail, the user is guided into conversational profile completion without an application crash.
- **Background Scheduled Runs**: When background jobs (such as daily job discovery or market intelligence sweeps) run outside an interactive user chat, the system still associates requests with a consistent session identifier per run so conversation routing consistency and prompt caching are preserved.
- **Formatted Structured Responses**: If an open-weight model wraps structured output in markdown formatting blocks, the system strips the wrapper cleanly before parsing so downstream features never fail on formatting artifacts.

---

## Requirements _(mandatory)_

### Functional Requirements

- **FR-001**: System MUST route all standard conversational, structured-extraction, job-scoring, resume-tailoring, simulator, and market-synthesis AI requests to OpenCode Go using primary and fallback models defined purely via environment configuration.
- **FR-002**: System MUST externalize all provider credentials, endpoint URLs, model identifiers (primary model, fallback model, and search-grounding model), and OCR fallback thresholds into environment variables so models and thresholds can be changed via `.env` or cloud environment configuration without code changes.
- **FR-003**: System MUST include consistent session identification and client identification metadata on OpenCode Go requests to maintain conversation routing consistency and enable multi-turn prompt caching.
- **FR-004**: System MUST extract text from uploaded PDF resumes locally first, and MUST only invoke external multimodal OCR (configured for minimal latency) when direct PDF extraction yields insufficient readable text (below a configurable character threshold, defaulting to 150 characters) or fails.
- **FR-005**: System MUST retain the web-search-capable provider for queries that require live web search grounding and as a secondary backup if the primary provider is unavailable.
- **FR-006**: System MUST support both real-time token streaming and structured data generation across the configured OpenCode Go models, including automatic retry, model failover, and response sanitization.
- **FR-007**: System MUST log provider usage and allowance consumption metrics returned by OpenCode Go for operational visibility.
- **FR-008**: Project governance documentation, architectural guidelines, environment templates, and cloud deployment manifests MUST be updated to align with the environment-driven OpenCode Go primary provider and web-search/OCR backup provider architecture, replacing any legacy constraint that the system exclusively uses a single provider.

### Key Entities

- **ProviderConfiguration**: Externalized runtime settings specifying active provider credentials, endpoint URLs, primary/fallback model identifiers, and OCR character thresholds injected via environment variables.
- **SessionContext**: Conversation or background-job correlation identifier sent with provider requests to maintain routing consistency and prompt-cache continuity.
- **DocumentExtractionResult**: The extracted plain-text resume content along with metadata indicating whether the text was resolved locally from the PDF or via OCR fallback.
- **AllowanceUsageRecord**: Operational telemetry capturing which configured model served a request, how long it took, and how much subscription allowance was consumed.

---

## Success Criteria _(mandatory)_

### Measurable Outcomes

- **SC-001**: Standard digital PDF resume uploads complete text extraction in under **1 second** (p95) with **0** external AI transcription calls, reducing total end-to-end resume upload and profile ingestion time from 4–8 minutes to under **15 seconds** (p95).
- **SC-002**: Candidates can complete a full 10-turn onboarding interview, profile synthesis, and 20+ job simulations in a single day with **0** daily free-tier quota exhaustion errors.
- **SC-003**: Switching the active primary or fallback AI model requires **0** code changes—updating only environment variables in `.env` or cloud infrastructure configuration takes effect immediately upon service restart/redeploy.
- **SC-004**: When the configured primary model experiences a transient error or regional restriction, the system fails over to the configured fallback model within **500ms** without interrupting the user's workflow.
- **SC-005**: Multi-turn conversations reuse cached context on consecutive turns within the same session rather than billing full uncached context on every turn.
- **SC-006**: All unit, integration, and end-to-end (E2E) test suites pass alongside the prompt evaluation suite (existing tests may be updated to re-point provider mocks, with zero behavioral regressions).

---

## Assumptions

- The operator has an active OpenCode Go subscription and will provide the API key and desired model names via `.env` locally and cloud environment variables in production.
- The existing Google API key remains configured in the environment to handle live web-search grounding queries and backup OCR for scanned image PDFs.
- Resume file uploads are scoped strictly to PDF documents for this feature (`application/pdf`).
