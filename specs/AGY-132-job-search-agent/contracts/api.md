# Interface & API Contracts: AGY-132 — Atlas Background Job Finder Agent

**Feature Branch**: `008-job-search-agent`  
**JIRA Epic**: [AGY-132](https://nicholas-ng.atlassian.net/browse/AGY-132)  
**Spec**: [spec.md](../spec.md)  
**Data Model**: [data-model.md](../data-model.md)

---

## 1. Discovery Source Adapters (`JobSourceAdapter`)

All discovery channels implement the `JobSourceAdapter` interface to normalize external payloads into `ListingCandidate` objects.

```typescript
export interface JobSourceAdapter {
  readonly provider: 'greenhouse' | 'lever' | 'ashby' | 'google_search' | 'exa';
  
  fetchCandidates(params: {
    targetCompany?: { name: string; boardToken: string; atsProvider: string };
    searchBriefQuery?: { titles: string[]; skills: string[]; locations: string[]; sectors: string[] };
    fetchClient?: typeof fetch;
  }): Promise<{
    candidates: ListingCandidate[];
    status: 'SUCCESS' | 'RATE_LIMITED' | 'ERROR';
    errorMessage?: string;
  }>;
}
```

### Channel 1: Direct ATS Endpoints (JSON Only, No Scraping)
- **Greenhouse**: `GET https://boards-api.greenhouse.io/v1/boards/{board_token}/jobs?content=true`
  - Ingestion Mapping:
    - `id` $\rightarrow$ `reqId`
    - `title` $\rightarrow$ `title`
    - `location.name` $\rightarrow$ `location`
    - `absolute_url` $\rightarrow$ `applicationUrl`
    - `updated_at` $\rightarrow$ `sourceModifiedAt` (`publishedAt: null`)
- **Lever**: `GET https://api.lever.co/v0/postings/{company}?mode=json`
  - Ingestion Mapping:
    - `id` $\rightarrow$ `reqId`
    - `text` $\rightarrow$ `title`
    - `categories.location` $\rightarrow$ `location`
    - `hostedUrl` $\rightarrow$ `applicationUrl`
    - `createdAt` $\rightarrow$ `publishedAt`
    - `salaryRange` $\rightarrow$ `publishedSalary`
- **Ashby**: `GET https://api.ashbyhq.com/posting-api/job-board/{organization}`
  - Ingestion Mapping:
    - `jobPostingId` $\rightarrow$ `reqId`
    - `title` $\rightarrow$ `title`
    - `locationName` $\rightarrow$ `location`
    - `jobUrl` $\rightarrow$ `applicationUrl`
    - `publishedAt` $\rightarrow$ `publishedAt`
    - `compensation` $\rightarrow$ `publishedSalary`

### Channel 2: Neural & Search-Grounded Discovery
- **Exa Neural Search (`ExaAdapter` — Primary)**:
  - `POST https://api.exa.ai/search`
  - Config: `type: "neural"`, `category: "job posting"`, `includeDomains: ["boards.greenhouse.io", "jobs.lever.co", "jobs.ashbyhq.com", "jobs.gem.com", "careers.workable.com"]`, `startPublishedDate: 30 days ago`.
  - Ingestion Mapping:
    - `id` $\rightarrow$ `reqId`
    - `title` $\rightarrow$ `title`
    - `url` $\rightarrow$ `applicationUrl`
    - `publishedDate` $\rightarrow$ `publishedAt`
    - `text` $\rightarrow$ `descriptionText`
- **Google Search Grounding (`GoogleSearchProvider` — Fallback)**:
  - Uses `@google/genai` with `tools: [{ google_search: {} }]`.
  - Sanitized Prompt Input: Built strictly from Search Brief `exampleRoleTitles`, `wantsToWorkWith`, `location.mustHave`, and `targetSectors.ideal`. Zero candidate PII.
  - Output: Extracted listings parsed and validated against `ListingCandidateZodSchema`.

---

## 2. Batched Scoring Structured Output Contract

Surviving listings after the deterministic dealbreaker gate are evaluated in a single batched call (`temperature: 0`):

```typescript
export interface BatchedScoringRequest {
  candidateContext: {
    targetTitles: string[];
    skills: string[];
    locations: string[];
    salaryFloor?: string;
    careerTrajectoryNotes?: string[];
    resumeSummary?: string;
  };
  listings: Array<{
    tempId: string; // Index or identityHash
    company: string;
    title: string;
    location: string;
    publishedSalary?: string;
    descriptionText: string;
  }>;
}

export interface BatchedScoringResponse {
  evaluations: Array<{
    tempId: string;
    companyMarketContext?: {
      category?: string;       // e.g. "AI Cloud / GPU Orchestration"
      fundingContext?: string; // e.g. "Raised $305M Series B ($3.3B valuation)"
      hiringSignal?: string;   // e.g. "Scaling 0-to-1 product delivery team post-Series B"
    };
    advisorTake?: string[];    // 3 personalized synthesis bullets comparing candidate memories to role
    roleAlignment: { score: number; rationale: string; evidenceFieldRefs: string[] };
    technicalCompetencies: { score: number; rationale: string; evidenceFieldRefs: string[] };
    locationArrangement: { score: number; rationale: string; evidenceFieldRefs: string[] };
    compensationFit: { score: number; rationale: string; evidenceFieldRefs: string[] };
    culturalFit: { score: number; rationale: string; evidenceFieldRefs: string[] };
  }>;
}
```

---

## 3. Link Checker Extended Taxonomy Contract

Extends [`src/server/lib/link_checker.ts`](file:///Users/nicholasng/.gemini/antigravity/worktrees/AG-beta/atlas_background_job_finder/src/server/lib/link_checker.ts):

```typescript
export type LinkValidationResult = 
  | { disposition: 'ALIVE'; finalUrl: string; statusCode: number }
  | { disposition: 'CHALLENGE_PAGE'; finalUrl: string; statusCode: 403 | 503; provider: 'cloudflare' | 'datadome' | 'other' }
  | { disposition: 'DEAD_ENDPOINT'; reason: '404' | '410' | 'DNS_FAILURE' | 'MALFORMED_URL' | 'SSRF_BLOCKED' }
  | { disposition: 'REDIRECTED_OR_STALE'; reason: 'GENERIC_CAREERS_PAGE' | 'TITLE_NOT_PRESENT' | 'COMPANY_NOT_PRESENT'; finalUrl: string }
  | { disposition: 'RATE_LIMITED'; retryAfterSeconds?: number }
  | { disposition: 'TRANSIENT_FAILURE'; error: string; attempt: number };
```

---

## 4. Agent Kit Reusable Framework Interfaces (`_agent-kit`)

Located at `src/server/agents/_agent-kit/`:

```typescript
export interface ContextSource<TContext> {
  hydrate(candidateId: string): Promise<TContext>;
}

export interface KnowledgeReturn<TResult> {
  success: boolean;
  data?: TResult;
  diagnostics?: Record<string, unknown>;
  error?: string;
}

export interface BaseAgentConfig {
  agentId: string;
  version: string;
  lockTtlMs?: number; // default 30 * 60 * 1000 (30 mins)
}

export interface AgentRunner<TContext, TResult> {
  run(candidateId: string, options?: { forceRun?: boolean }): Promise<KnowledgeReturn<TResult>>;
}
```

### Execution & Lease Records

```typescript
export interface LeaseLock {
  lockedBy: string; // run instance ID
  acquiredAt: string; // ISO 8601
  expiresAt: string; // ISO 8601
  agentId: string;
  candidateId: string;
}

export interface ExecutionAttempt {
  attemptNumber: number;
  startedAt: string;
  completedAt: string;
  status: 'SUCCESS' | 'PARTIAL' | 'FAILED';
  jobsDiscoveredCount: number;
  jobsQualifyingCount: number;
  jobsPersistedCount: number;
  sourcesQueried: string[];
  stageFailureReasons: string[];
  diagnostics?: Record<string, unknown>;
}

export interface ExecutionRecord {
  date: string; // YYYY-MM-DD
  candidateId: string;
  agentId: string;
  agentVersion: string;
  lastExecutedAt: string;
  status: 'SUCCESS' | 'PARTIAL' | 'FAILED';
  jobsDiscoveredCount: number;
  jobsQualifyingCount: number;
  jobsPersistedCount: number;
  sourcesQueried: string[];
  contextSourceFlags: {
    searchBrief: 'present' | 'missing' | 'failed';
    memories: 'present' | 'missing' | 'failed';
    resume: 'present' | 'missing' | 'failed';
  };
  piiAssertionPassed: boolean;
  attempts: ExecutionAttempt[];
  diagnostics?: Record<string, unknown>;
}
```

---

## 5. REST HTTP Trigger Contract

Single route exposed on the Express backend supporting dual-channel authentication (user UI on-demand + Cloud Scheduler automated trigger):

```text
POST /api/jobs/discover
Authorization: Bearer <ID_TOKEN>   OR   X-Scheduler-Secret: <SECRET>
Content-Type: application/json

Request Body:
{
  "candidateId": "string (optional; defaults to authenticated user / admin UID)",
  "forceRun": false
}
```

### Authentication Channels
1. **User UI / Interactive Trigger**: Pass `Authorization: Bearer <ID_TOKEN>` (verified via `requireAuth`). The `candidateId` defaults to `req.user.uid`.
2. **Cloud Scheduler / Google Cloud Run (Sweep Mode)**: Pass `X-Scheduler-Secret: <SECRET>` (matching `process.env.SCHEDULER_SECRET`). When `candidateId` is omitted, the endpoint executes an automated sweep across all active accounts possessing a `searchBrief`.
3. **Localhost Execution**: In-process scheduling runs directly via `server.ts` timer loop and does not require HTTP requests or Cloud Scheduler. In local mock mode (`isMockEnv()`), the route accepts requests without tokens for testing.

### Parameter Semantics
- `candidateId` (optional string): Target candidate UID.
  - When provided: Executes single-candidate discovery.
  - When omitted under scheduler authentication (`X-Scheduler-Secret`): Triggers a multi-candidate account sweep across all active user profiles with a `searchBrief`.
- `forceRun` (optional boolean, default `false`):
  - `false`: Normal scheduled trigger. Skips execution if discovery already succeeded within the preceding 24 hours.
  - `true`: On-demand bypass of the 24-hour daily execution guard. Executes immediately. **Note**: Does NOT bypass active unexpired lease locks; an active run in progress will still return `409 Conflict` to prevent write collision.

### Responses

#### 200 OK — Single Candidate Mode
```json
{
  "success": true,
  "executionRecord": {
    "date": "2026-08-23",
    "status": "SUCCESS",
    "jobsDiscoveredCount": 12,
    "jobsPersistedCount": 5,
    "contextSourceFlags": {
      "searchBrief": "present",
      "memories": "present",
      "resume": "present"
    },
    "piiAssertionPassed": true
  }
}
```

#### 200 OK — Multi-Candidate Sweep Mode
```json
{
  "success": true,
  "mode": "SWEEP",
  "sweptCount": 2,
  "totalJobsPersisted": 10,
  "results": [
    {
      "candidateId": "4FZaufkuBCNyIM2c6bMlEjg414w1",
      "status": "SUCCESS",
      "jobsPersistedCount": 5
    },
    {
      "candidateId": "test-candidate-uid",
      "status": "SUCCESS",
      "jobsPersistedCount": 5
    }
  ]
}
```

#### 409 Conflict (Lease Lock Active)
```json
{
  "success": false,
  "error": "Discovery run already in progress for this candidate",
  "leaseExpiresAt": "2026-08-22T17:35:00Z"
}
```
