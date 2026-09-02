# Research: AGY-132 — Atlas Background Job Finder Agent

**Feature Branch**: `008-job-search-agent`  
**JIRA Epic**: [AGY-132](https://nicholas-ng.atlassian.net/browse/AGY-132)  
**Date**: 2026-08-22  
**Spec**: [spec.md](./spec.md)

---

## Pre-Resolved Architecture Decisions (A1–A10 & K1–K3)

The following decisions were pre-resolved from expert architectural review of this exact codebase and ratified for Phase 0 research.

### Decision A1: Supervisor Topology
- **Decision**: Atlas is the supervisor graph (today aliased as `SupervisorWorkflow = AccountPartnerWorkflow`). Do NOT extend `AccountPartner`'s graph, and do NOT build a dynamic agent registry (that path was previously evaluated and torn down as over-engineering). The job agent is an autonomous unit with its own State schema, compiled as a standalone subgraph that is supervisor-composable but NOT wired into Atlas's graph this feature. It is invoked headlessly via triggers (local interval + HTTP route) only; Atlas reads results through the shared store, not through a graph edge. Use a plain pipeline for the agent's internal work; no `interruptBefore`, no checkpointer dependency for this run.
- **Rationale**: Pre-resolved expert review. Single-responsibility boundaries preserve developer velocity and prevent polluting the interactive chat checkpointer state with asynchronous background discovery tasks.
- **Alternatives Considered**: 
  - *Extending AccountPartnerWorkflow graph directly*: Rejected because background execution does not share interactive turn-by-turn chat state or need human-in-the-loop interrupts.
  - *Dynamic runtime agent registry (AGY-113)*: Rejected as premature over-engineering for a single-user system.

### Decision A2: Discovery Agentic Loop
- **Decision**: Discovery operates as a multi-step agentic loop rather than a single static query: `generate query → fetch results → evaluate coverage → refine query → search again`, until a hard budget is exhausted (max iterations, total outbound-query cap, and a stop condition such as "no new qualifying candidates in N iterations"). Record the loop's execution trace in the run execution record.
- **Rationale**: Pre-resolved expert review. A single search query rarely yields 5 qualifying listings across diverse target sectors; iterative refinement enables coverage adaptation without infinite loops.
- **Alternatives Considered**:
  - *Single static query batch*: Low yield on niche titles or narrow locations.
  - *Unbounded crawler/spider*: High token/network cost, ToS violation risks, and low signal-to-noise ratio.

### Decision A3: Headless & Deployment-Agnostic Runner
- **Decision**: Implement a single core runner function: `runJobDiscovery(candidateId)`. Provide thin triggers only:
  1. **Localhost In-Process Trigger**: Local in-process daily interval plus on-boot catch-up if >24h since last run, registered beside `setupEventListeners()` in `server.ts` under the existing `NODE_ENV !== 'test' && process.env.VITEST !== 'true'` guard. This executes directly in-process without requiring external cron daemons or HTTP auth.
  2. **HTTP API Trigger (`POST /api/jobs/discover`)**: A dual-authenticated Express route supporting both:
     - User UI On-Demand Invocation: Authenticated via standard `Authorization: Bearer <ID_TOKEN>` (Firebase ID Token via `requireAuth`).
     - Cloud Scheduler / Automated Invocation: Authenticated via `X-Scheduler-Secret: <SECRET>` (pre-shared secret matching `process.env.SCHEDULER_SECRET`), allowing Cloud Scheduler on GCP Cloud Run to trigger runs headlessly without minting user tokens.
- **Rationale**: Pre-resolved expert review. Local vs. cloud is strictly a deployment concern, not a code fork. The runner logic is 100% identical in both runtime environments.
- **Alternatives Considered**:
  - *Dedicated cron microservice / Redis BullMQ queue*: Overkill for single-user localhost deployment.
  - *Client-driven background fetch (browser-triggered)*: Fails when browser is closed, violating `FR-004` and `SC-007`.

### Decision A4: Multi-Channel Discovery & Adapter Normalization
- **Decision**: Implement a multi-channel discovery architecture normalizing into a single `ListingCandidate` Zod schema via a `JobSourceAdapter` interface:
  - **Channel 1 (Direct ATS JSON APIs, no HTML scraping)**:
    - Greenhouse: `https://boards-api.greenhouse.io/v1/boards/{board_token}/jobs?content=true`
    - Lever: `https://api.lever.co/v0/postings/{company}?mode=json`
    - Ashby: `https://api.ashbyhq.com/posting-api/job-board/{organization}`
    - Search Brief gains a per-company `{atsProvider, boardToken}` mapping in `targetCompanies`.
  - **Channel 2 (Neural & Search-Grounded Discovery)**:
    - **Primary**: Exa Neural Search (`exaAdapter.ts`) querying ATS domains (`boards.greenhouse.io`, `jobs.lever.co`, `jobs.ashbyhq.com`, `jobs.gem.com`, `careers.workable.com`) with strict 30-day publish date filtering and automatic text extraction (~$0.005/search).
    - **Fallback**: `@google/genai` with `google_search` grounding tool behind a narrow `SearchProvider` interface.
  - **Market Context & Hiring Signal Extraction**:
    - During batched evaluation, Gemini extracts company market category, funding stage, and specific hiring signals into `companyMarketContext`, alongside 3 personalized synthesis bullets in `advisorTake`.
- **Rationale**: Pre-resolved expert review and verified live POC. Direct ATS JSON endpoints provide structured, high-freshness postings with zero scraping fragility for named dream companies. Exa Neural Search provides semantic recall across the entire universe of ATS subdomains with direct requisition URLs, eliminating aggregator spam and stale Google search snippets.
- **Alternatives Considered**:
  - *General HTML web scrapers / Puppeteer*: Brittle, anti-bot challenge prone, maintenance heavy.
  - *Third-party job search APIs (RapidAPI, SerpApi)*: High cost, rate limits, and returns generic aggregator portals.
  - *Exa Agent API ($0.38/run)*: Evaluated and replaced with Raw Exa Search ($0.005/search) + local Gemini 3.7 Flash extraction to stay 100% within free tier quotas while producing identical structured intelligence.

### Decision A5: PII-Safe Outbound Queries
- **Decision**: Outbound search queries MUST be constructed exclusively from sanitized Search Brief parameters (target titles, technical/domain skills, industry sectors, locations). A deterministic pre-flight assertion MUST reject queries containing candidate name, email, phone number, current employer strings, or private memory verbatims. The assertion check result is recorded in the execution record.
- **Rationale**: Pre-resolved expert review. Prevents accidental transmission of sensitive candidate identity data to public search engines (`FR-008`, `SC-005`).
- **Alternatives Considered**:
  - *Passing raw resume/memory text to Search LLM*: Severe privacy violation risks leaking candidate identity.

### Decision A6: Deterministic Canonical Identity & Deduplication
- **Decision**: Canonical identity is purely lexical and deterministic:
  `identityHash = sha256(lowercase(company) + "|" + normalizedTitle + "|" + level + "|" + lowercase(city) + "|" + isRemote + "|" + (reqId || canonicalUrl))`
  - Title normalization uses deterministic lexical abbreviation expansion (e.g. `Sr.` $\rightarrow$ `senior`, `TPM` $\rightarrow$ `technical program manager`, `SWE` $\rightarrow$ `software engineer`).
  - Seniority tokens are extracted and mapped deterministically into the `level` enum:
    - `sr`, `senior`, `iv` $\rightarrow$ `'senior'` (e.g. SWE IV is senior on standard ladders)
    - `staff` $\rightarrow$ `'staff'`
    - `principal` $\rightarrow$ `'principal'`
    - `lead` $\rightarrow$ `'lead'`
    - `junior`, `jr`, `entry`, `i`, `associate` $\rightarrow$ `'junior'`
    - `mid`, `ii`, `iii`, `intermediate` $\rightarrow$ `'mid'`
    - absent / unmapped $\rightarrow$ `'unspecified'`
    - *(Note: Heuristics are verified against real ATS golden fixtures in `canonicalIdentity.test.ts`).*
  - Tracking parameters (`utm_*`, `ref`, `gh_src`, etc.) are stripped from URLs.
  - NO semantic embedding similarity matching is performed for deduplication.
- **Rationale**: Pre-resolved expert review. Exact deterministic hashing provides instantaneous $O(1)$ Firestore document key lookup without relational compound indexes or vector search costs.
- **Accepted Tradeoff (False-Negative Risk)**: A reworded repost across different ATS platforms that omits reqId and uses non-standard synonyms may slip through deduplication once. This is an explicit, accepted tradeoff to avoid false-positive discards of legitimate distinct requisitions.

### Decision A7: Freshness, Provenance & Verification Timestamps
- **Decision**: Discovered listings maintain separate, unambiguous timestamp and provenance fields:
  - `publishedAt` (nullable string / ISO 8601 timestamp): Represents the original publication / creation date. Extracted ONLY when source provides true creation/publish metadata (e.g. Lever `createdAt`, Ashby `publishedAt`). Set to `null` if omitted or if source only tracks modification/update dates.
  - `sourceModifiedAt` (nullable string / ISO 8601 timestamp): Captures source-provided modification/update timestamps (e.g. Greenhouse `updated_at`). Must NOT be conflated with `publishedAt`.
  - `retrievedAt` (string / ISO 8601 timestamp): Exact timestamp when the discovery agent ingested the listing.
  - `verifiedAt` (string / ISO 8601 timestamp): Exact timestamp when link liveness verification succeeded.
  - **Freshness & Provenance Rules**:
    - **Dated Listings** (`publishedAt` is present): Listings with `publishedAt` older than 30 days are rejected. Liveness verification (`verifiedAt`) MUST NOT substitute for publish date checks on dated postings.
    - **Undated Listings** (`publishedAt` is `null`, including Greenhouse listings where only `sourceModifiedAt` is available, and undated search grounding results): Accepted as provisionally fresh if and only if (a) `retrievedAt` is within the active discovery run, (b) `verifiedAt` is within the run window, and (c) direct link reachability verification passes (`ALIVE` or `CHALLENGE_PAGE`). Any source modification timestamp (e.g. Greenhouse `updated_at`) is preserved in `sourceModifiedAt` for audit provenance without contaminating `publishedAt`.
- **Rationale**: Pre-resolved expert review. Preserves freshness and provenance integrity without falsely rejecting valid ATS feeds (like Greenhouse) that omit explicit publish dates or misrepresenting modification dates as publication dates.
- **Alternatives Considered**:
  - *Discarding all undated listings*: Would discard >60% of search-grounded results and all Greenhouse listings.
  - *Treating any live link as fresh*: Would allow multi-year-old active evergreen postings to bypass the freshness filter.
  - *Mapping Greenhouse `updated_at` to `publishedAt`*: Falsely classifies edits/re-indexes as new publication dates or rejects old requisitions updated recently.

### Decision A8: Hybrid Two-Tier Scoring & Renormalization
- **Decision**: Scoring uses a strict two-tier architecture:
  1. **Tier 1 (Deterministic Dealbreaker Pre-Filter)**: Zero LLM cost. Compiled from Search Brief `exclusions`, `notAFit` signals, location/commute dealbreakers, compensation floor scalars, and Mem0 Memory Graph facts (`category == 'Dealbreaker' && sentiment == 'negative' && confidence >= 0.7`). Any dealbreaker violation immediately drops the listing.
  2. **Tier 2 (Batched LLM Evaluation, Temperature 0)**: Batched structured-output calls in sub-chunks of 5 candidates ($\lceil n / 5 \rceil$) evaluating all Tier-1 surviving listings across 5 equal-weight dimensions (20 points each):
     - `roleFit` (0–20)
     - `technicalFit` (0–20)
     - `locationFit` (0–20)
     - `compensationFit` (0–20)
     - `culturalFit` (0–20)
  3. **Proportional Renormalization**: When a dimension is unscoreable (e.g. salary omitted by employer, or candidate has no resume/memories), that dimension is dropped and the total score is renormalized to a 0–100 scale:  
     $$\text{CompositeScore} = \frac{\sum_{i \in \text{available}} \text{Score}_i}{\sum_{i \in \text{available}} \text{Weight}_i} \times 100$$
     where $\text{Weight}_i = 20$ for each available dimension (e.g. if 4 dimensions are available, $\sum \text{Weight}_i = 80$, and a raw sum of 64 yields $\frac{64}{80} \times 100 = 80/100$).
  4. **Persistence Requirements**: Persist `perDimension {score, weightUsed, rationale, evidenceFieldRefs[]}`, `renormalizationLog[]`, and `dealbreakerVectorApplied`. Rationale text may only reference fields present in the captured snapshot data. Qualification bar: Composite Score $\ge 70/100$ and zero dealbreaker violations.
- **Rationale**: Pre-resolved expert review. Balances deterministic efficiency with semantic nuance while preventing missing data from unfairly penalizing candidate match scores.
- **Alternatives Considered**:
  - *Per-listing sequential LLM calls*: High latency, high token cost, susceptible to LLM drift.
  - *Purely deterministic keyword scoring*: Fails to evaluate nuanced career trajectory and cultural alignment.

### Decision A9: Extended Link Validation Taxonomy & Guardrails
- **Decision**: Extend `src/server/lib/link_checker.ts` (`checkLinkStatus`, `isLinkTrulyActive`) without duplicating logic. Enforce a closed taxonomy:
  - `DEAD_ENDPOINT` (HTTP 404, 410, DNS resolution failure) $\rightarrow$ Discard.
  - `CHALLENGE_PAGE` (Cloudflare / anti-bot body fingerprints with 403/503) $\rightarrow$ Treated as ALIVE.
  - `RATE_LIMITED` (HTTP 429) $\rightarrow$ Honor `Retry-After` header, pause provider for remainder of run.
  - `TRANSIENT` (HTTP 5xx, socket timeout) $\rightarrow$ Max 2 retries with exponential jitter.
  - `REDIRECTED_OR_STALE` (resolved final URL lands on a generic careers homepage / index, or the title/company no longer appear in the resolved page) $\rightarrow$ Discard. This addresses the known MVP failure where a search-grounded link resolves to a 404 (already `DEAD_ENDPOINT`) or silently to the company's generic careers page.
  - **Guardrail defaults**: 10s socket timeout, max 30 outbound link checks per run, circuit breaker tripping after 3 consecutive failures for a given provider.
- **Scope note**: The `REDIRECTED_OR_STALE` disposition applies a cheap deterministic final-URL domain + title/company string-presence check. It is NOT scam detection — no reputation scoring, no aggregator blocklists. Legitimacy for Channel 1 (direct ATS feeds) is inherited from the feed (boards only list active postings); this disposition is the guard for Channel 2 (search-grounded), where links commonly resolve to 404s or generic careers pages.
- **Rationale**: Pre-resolved expert review. Prevents false-positive rejection of valid career sites behind Cloudflare while guarding against infinite hangs and SSRF risks.
- **Alternatives Considered**:
  - *Simple HEAD request only*: Fails on modern SPAs that return 405/403 to HEAD requests.

### Decision A10: Firestore Data Model, Lease Lock & Additive Execution Audit
- **Decision**: 
  - Listings persisted at `user_profiles/{uid}/job_listings/{identityHash}` using Firestore transactions (`create` if absent). Cross-state deduplication is performed via document existence check. History is never deleted (no TTL on listings).
  - Presentation status set to `PENDING_PRESENTATION` upon creation.
  - Execution records stored at `user_profiles/{uid}/executions/{scheduledRunDateUTC}` (e.g. `2026-08-22`). To prevent FAILED-record drift and audit erasure during retries or multiple triggers on the same calendar day:
    - The document maintains an additive `attempts: Array<ExecutionAttempt>` history array.
    - If Attempt 1 fails mid-run, it writes an attempt entry with `status: 'FAILED'`, records `stageFailureReasons`, and updates top-level `status: 'FAILED'`.
    - If a subsequent retry runs on that same calendar day, it increments `attemptCount`, appends Attempt 2 to `attempts[]`, and updates the top-level status accordingly (e.g. to `SUCCESS`).
    - Prior failure records, diagnostics, and failure reasons are NEVER overwritten or erased, preserving complete auditability and satisfying automated drift pins.
  - Distributed Lease Lock stored at `user_profiles/{uid}/runs/lock` with `leaseExpiresAt = now + 30 minutes`. Acquired via transaction, released in a `finally` block. If a node crashes mid-execution, the lock self-heals after 30 minutes without administrative intervention.
- **Rationale**: Pre-resolved expert review. Guarantees idempotent writes, strict deduplication, zero unhandled concurrency deadlocks, and zero loss of failure telemetry.
- **Alternatives Considered**:
  - *Blind document overwrite on retries*: Causes FAILED-record drift and erases failure diagnostics.
  - *TTL-based deletion of seen jobs*: Would cause previously seen jobs to re-surface as "new" after TTL expiry, directly violating `SC-003`.
  - *Redis Distributed Lock*: Requires running extra infrastructure for a single-user system.

---

## Agent Kit Deliverable Decisions (K1–K3)

### Decision K1: Reusable Agent Kit Architecture (`src/server/agents/_agent-kit/`)
- **Decision**: Establish `src/server/agents/_agent-kit/` containing:
  1. Base agent factory (`createAgentRunner`).
  2. Three core lifecycle interfaces:
     - `ContextSource`: Hydration interface (Search Brief, Mem0 memories, stored resume).
     - `AgentRunner`: Domain-specific execution loop.
     - `KnowledgeReturn`: Typed write-back interface with provenance, confidence, source, and timestamps.
  3. Shared infrastructure: Lease lock manager, execution record writer, environment config loaders, and Zod contract validators.
- **Rationale**: Pre-resolved expert review. Establishes the reference implementation for future specialist agents (e.g. Resume Writer, Interview Coach) without building an over-engineered runtime multi-agent registry.

### Decision K2: Declarative Agent Authoring
- **Decision**: Adding a future specialist agent must reduce to: creating a new folder under `src/server/agents/<name>/`, defining prompt directives and one Zod output contract, implementing the runner loop, and registering a trigger.
- **Rationale**: Pre-resolved expert review. Optimizes for developer velocity and codebase consistency.

### Decision K3: 008 Scope Boundary for KnowledgeReturn
- **Decision**: For Feature 008, `KnowledgeReturn` strictly persists `DiscoveredJobListing` records to Firestore under `user_profiles/{uid}/job_listings/`. Memory write-back (e.g. extracting market trends into Mem0) is explicitly out of scope for this feature.
- **Rationale**: Pre-resolved expert review. Maintains surgical feature scope.

---

## Known Deviations & Notes

- **Deviation 1 (Branch Numbering)**: Branch and specification name `008-job-search-agent` deviates from repo convention `specs/AGY-*`. Per directives, this deviation is acknowledged as a future rename target and we proceed under `008-job-search-agent`.
