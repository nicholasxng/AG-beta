# Quickstart & Validation Guide: AGY-132 — Atlas Background Job Finder Agent

**Feature Branch**: `008-job-search-agent`  
**JIRA Epic**: [AGY-132](https://nicholas-ng.atlassian.net/browse/AGY-132)  
**Spec**: [spec.md](./spec.md)  
**Data Model**: [data-model.md](./data-model.md)  
**Contracts**: [contracts/api.md](./contracts/api.md)

---

## 1. Prerequisites & Environment Setup

Ensure environment variables are configured in `.env` (or mock mode during tests):

```bash
# Core LLM API Key (Required for live runs; mocked during Vitest)
GEMINI_API_KEY=your_gemini_api_key
GEMINI_PRIMARY_MODEL=gemini-2.5-flash
GEMINI_FALLBACK_MODEL=gemini-2.5-flash

# Optional ATS & Discovery Knobs
JOB_DISCOVERY_DAILY_HOUR_UTC=10
JOB_DISCOVERY_MAX_YIELD=10
JOB_DISCOVERY_SCORE_THRESHOLD=70

# Exa Neural Search (Primary Channel 2 discovery)
EXA_API_KEY=your_exa_api_key

# Dev Boot Sweep Gate (Prevent unprompted sweeps on dev boot; default: false)
ENABLE_DEV_BOOT_SWEEP=false

# Cloud Scheduler & Trigger Auth Knobs
SCHEDULER_SECRET=your_cloud_scheduler_shared_secret
ADMIN_UID=default-candidate
```

---

## 2. Running Automated Quality Gates

Execute the full suite of automated tests and lint checks:

```bash
# 1. Type check and lint validation
npm run lint

# 2. Run unit and integration tests (including MSW golden fixture tests and drift pins)
npm test

# 3. Targeted test execution for Job Finder
npx vitest run src/server/agents/job-finder/
```

---

## 3. Core Validation Scenarios

### Scenario A: Full-Context Scheduled Discovery Run (Happy Path)
- **Objective**: Verify that when a candidate has a complete Search Brief, resume, and career memories, up to 5 qualifying listings are discovered, scored across all 5 dimensions, and persisted with `presentationStatus: 'PENDING_PRESENTATION'`.
- **Validation Command**:
  ```bash
  npx vitest run src/server/agents/job-finder/jobFinderRunner.test.ts -t "executes full discovery cycle"
  ```
- **Expected Outcome**:
  - `DiscoveredJobListing` records written to `user_profiles/{uid}/job_listings/`.
  - All 5 scoring dimensions populated.
  - Zero user-facing chat messages or notifications generated.
  - `ExecutionRecord` written with `status: 'SUCCESS'` and `listingsFound: 5`.

### Scenario B: Degraded Context & Proportional Renormalization
- **Objective**: Verify that when a candidate has no resume and no career memories, the scoring engine proportionally drops missing dimensions, normalizes the score, and persists a `renormalizationLog`.
- **Validation Command**:
  ```bash
  npx vitest run src/server/agents/job-finder/scoringEngine.test.ts -t "renormalizes when resume and memories are absent"
  ```
- **Expected Outcome**:
  - `scoringDetails.renormalizationLog` contains entries for dropped dimensions.
  - Overall score is calculated on available criteria without penalty.
  - Qualifying listings with score $\ge 70$ are successfully stored.

### Scenario C: Strict Cross-Lifecycle Deduplication
- **Objective**: Verify that previously recorded jobs (across `PENDING_PRESENTATION`, `PRESENTED`, `DISMISSED`, `APPLIED`) are discarded during discovery, resulting in 0% repeats.
- **Validation Command**:
  ```bash
  npx vitest run src/server/agents/job-finder/canonicalIdentity.test.ts -t "rejects seen canonical identities"
  ```
- **Expected Outcome**:
  - Exact match on `identityHash` skips persistence.
  - Only genuinely new listings are saved.

### Scenario D: Dead Link Filtering, Stale Redirects & Challenge Page Handling
- **Objective**: Verify that HTTP 404/410/DNS failures and stale search redirects (generic careers page or missing title/company) are discarded before scoring, while anti-bot challenge pages (Cloudflare 403/503) are preserved as active.
- **Validation Command**:
  ```bash
  npx vitest run src/server/lib/link_checker.test.ts -t "classifies link dispositions correctly"
  ```
- **Expected Outcome**:
  - `DEAD_ENDPOINT` and `REDIRECTED_OR_STALE` listings filtered out.
  - `CHALLENGE_PAGE` listings accepted into scoring.

### Scenario E: Lease Lock Concurrency & Crash Self-Healing
- **Objective**: Verify that overlapping runs are rejected with 409 conflict, and a simulated mid-run crash auto-heals when `expiresAt` (TTL) passes.
- **Validation Command**:
  ```bash
  npx vitest run src/server/agents/_agent-kit/leaseLock.test.ts -t "recovers expired lease lock"
  ```
- **Expected Outcome**:
  - Active lock blocks concurrent execution.
  - Expired lock ($> 30\text{ min}$) is overwritten by the next run.

---

## 4. Manual Smoke Testing (Local CLI)

Standalone tsx smoke runners are provided for developer verification against mock/live sources:

```bash
# 1. Run local Exa neural discovery smoke test (live Exa API + link check + Gemini scoring)
npm run smoke:exa

# 2. Run legacy job discovery smoke test with mock candidate
npx tsx scripts/smoke-job-finder.ts --candidateId test-user-123 --mock
```
