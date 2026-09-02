# Data Model: AGY-132 — Atlas Background Job Finder Agent

**Feature Branch**: `008-job-search-agent`  
**JIRA Epic**: [AGY-132](https://nicholas-ng.atlassian.net/browse/AGY-132)  
**Spec**: [spec.md](./spec.md)  
**Research**: [research.md](./research.md)

---

## 1. Firestore Document Storage Paths

```text
user_profiles/
  └── {candidateId}/
        ├── (root profile doc with searchBrief, readinessScore, etc.)
        │
        ├── job_listings/
        │     └── {identityHash}             <-- DiscoveredJobListing (Permanent history / Dedup store)
        │
        ├── executions/
        │     └── {scheduledRunDateUTC}      <-- ExecutionRecord (e.g. "2026-08-22")
        │
        └── runs/
              └── lock                       <-- LeaseLock (Auto-expiring 30min TTL lease)
```

### 1.1. Candidate Sweep Query Pattern (AGY-184)
For automated daily sweeps across all active candidate accounts (e.g. triggered by Cloud Scheduler daily cron):
- **Collection**: `user_profiles`
- **Query Filter**: Documents where `searchBrief` is defined and contains target role criteria or career preferences.
- **Sequential Processing**: Discovered candidate IDs (`candidateId`) are iterated sequentially with independent lease lock acquisition, isolated context hydration, and dedicated execution attempt logging.

---

## 2. Core Entities

### 2.1. `DiscoveredJobListing` (Client + Server Shared Contract)
- **Location**: Defined in [`src/shared/types.ts`](file:///Users/nicholasng/.gemini/antigravity/worktrees/AG-beta/atlas_background_job_finder/src/shared/types.ts)
- **Purpose**: Represents a curated job discovery stored for presentation by Atlas.

```typescript
export interface DimensionScore {
  score: number; // 0-20
  weightUsed: number; // 20 when active, 0 when dropped
  rationale: string; // Evidentiary explanation
  evidenceFieldRefs: string[]; // Specific snapshot fields cited (e.g. 'candidate.resume.bullets[2]')
}

export interface RenormalizationEntry {
  dimension: string;
  reason: 'MISSING_SALARY' | 'MISSING_RESUME' | 'MISSING_MEMORIES' | 'UNSCOREABLE';
  priorSumWeight: number;
  newSumWeight: number;
}

export interface DiscoveredJobListing {
  identityHash: string; // SHA-256 hex of canonical identity
  candidateId: string;
  title: string;
  normalizedTitle: string;
  company: string;
  location: {
    city?: string;
    state?: string;
    country?: string;
    isRemote: boolean;
    arrangement?: 'remote' | 'hybrid' | 'onsite';
  };
  level: 'senior' | 'staff' | 'principal' | 'lead' | 'junior' | 'mid' | 'unspecified';
  applicationUrl: string; // Cleaned direct URL (stripped of utm_*, ref, gh_src)
  canonicalUrl: string;
  reqId?: string;
  source: {
    type: 'DIRECT_ATS' | 'SEARCH_GROUNDED';
    atsProvider?: 'greenhouse' | 'lever' | 'ashby';
    sourcePlatform: string;
  };
  publishedSalary?: {
    raw: string;
    min?: number;
    max?: number;
    currency?: string;
    period?: 'year' | 'month' | 'hour';
  };
  publishedAt: string | null; // ISO 8601 string if extractable, null if omitted
  sourceModifiedAt?: string | null; // ISO 8601 string if source provides update/modification date (e.g. Greenhouse updated_at)
  verifiedAt: string; // ISO 8601 string when link liveness passed
  retrievedAt: string; // ISO 8601 string when discovery executed
  presentationStatus: 'PENDING_PRESENTATION' | 'PRESENTED' | 'DISMISSED' | 'APPLIED';
  descriptionText: string; // Captured text snippet persisted for presentation context
  companyMarketContext?: {
    category?: string; // e.g. "AI Cloud / GPU Orchestration"
    fundingContext?: string; // e.g. "Raised $305M Series B ($3.3B valuation)"
    hiringSignal?: string; // e.g. "Scaling 0-to-1 product delivery team post-Series B"
  };
  advisorTake?: string[]; // 3 personalized synthesis bullet points for the opportunity card
  scoringDetails: {
    compositeScore: number; // 0–100 Normalized Composite Score
    rawSumScore: number;
    rawSumWeight: number;
    dimensions: {
      roleAlignment: DimensionScore;
      technicalCompetencies: DimensionScore;
      locationArrangement: DimensionScore;
      compensationFit: DimensionScore;
      culturalFit: DimensionScore;
    };
    dealbreakerVectorApplied: string[];
    isQualified: boolean;
    renormalizationLog: RenormalizationEntry[];
  };
}
```

#### Seniority Level Token Mapping Invariant
The canonical identity normalizer extracts lexical tokens from the title and maps them to the `level` enum deterministically:
| Extracted Token(s) | Normalized `level` Enum Value | Notes |
|---|---|---|
| `sr`, `senior`, `iv` | `'senior'` | Standard SWE IV / Senior ladder |
| `staff` | `'staff'` | |
| `principal` | `'principal'` | |
| `lead` | `'lead'` | |
| `junior`, `jr`, `entry`, `i`, `associate` | `'junior'` | |
| `mid`, `ii`, `iii`, `intermediate` | `'mid'` | |
| (no seniority token matched) | `'unspecified'` | Default fallback |

*(Note: Exact regex boundaries and edge tokens are pinned against real ATS golden fixtures in `canonicalIdentity.test.ts`).*

### 2.2. `CandidateContextSnapshot` (Server-Only Immutable Payload)
- **Location**: `src/server/agents/job-finder/types.ts`
- **Purpose**: Input payload assembled by supervisor / contextSource at run start. Defaulting: When `candidateId` is omitted, defaults to the authenticated `req.user.uid` (or fallback admin UID in mock/test mode).

```typescript
export interface CandidateContextSnapshot {
  candidateId: string;
  snapshotTimestamp: string; // ISO 8601
  searchBrief: SearchBrief; // Full canonical 8-block SearchBrief type from src/shared/types.ts
  careerMemories: Array<{
    id: string;
    memory: string;
    category?: string; // e.g. 'Dealbreaker'
    sentiment?: 'positive' | 'negative' | 'neutral';
    confidence?: number; // A8: dealbreakers require sentiment=negative && confidence>=0.7
  }>;
  resume: ResumeData | null;
  statusFlags: {
    searchBrief: 'present' | 'missing' | 'failed';
    memories: 'present' | 'missing' | 'failed';
    resume: 'present' | 'missing' | 'failed';
  };
  isDegraded?: boolean;
  degradedReasons?: string[];
}
```

### 2.3. `ExecutionRecord` (Server-Only Diagnostics & Telemetry)
- **Path**: `user_profiles/{candidateId}/executions/{date}`
- **Purpose**: Single audit doc per day tracking discovery yield, adapters queried, PII assertions, attempt history, and failures.
- **Rollup Semantics**: Top-level fields (`status`, `lastExecutedAt`, `jobsDiscoveredCount`, `jobsQualifyingCount`, `jobsPersistedCount`, `sourcesQueried`, `contextSourceFlags`, `piiAssertionPassed`, `diagnostics`) reflect the **latest attempt's** state for direct querying. The `attempts: Array<ExecutionAttempt>` field retains the complete chronological history of every attempt on that date to prevent FAILED-record drift.

```typescript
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
  date: string; // e.g. "2026-08-23" (UTC)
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
  attempts: ExecutionAttempt[]; // Additive attempt history: prevents FAILED-record drift upon retry
  diagnostics?: Record<string, unknown>;
}
```

### 2.4. `LeaseLock` (Distributed Concurrency Control)
- **Path**: `user_profiles/{candidateId}/runs/lock`
- **Purpose**: Prevents overlapping discovery runs while ensuring automatic self-healing upon crashes.

```typescript
export interface LeaseLock {
  lockedBy: string; // Run instance ID (e.g. run-uuid)
  acquiredAt: string; // ISO 8601
  expiresAt: string; // ISO 8601 (acquiredAt + 30 minutes)
  agentId: string;
  candidateId: string;
}
```

### 2.5. `ListingCandidate` (Adapter Ingestion Boundary)
- **Location**: `src/server/agents/job-finder/types.ts`
- **Purpose**: Raw parsed job prior to link validation, deduplication, and scoring.

```typescript
export interface ListingCandidate {
  title: string;
  normalizedTitle?: string;
  company: string;
  url: string;
  canonicalUrl?: string;
  reqId?: string;
  location: {
    city?: string;
    state?: string;
    country?: string;
    isRemote: boolean;
    arrangement?: 'remote' | 'hybrid' | 'onsite';
  };
  level?: SeniorityLevel;
  publishedAt: string | null;
  sourceModifiedAt?: string | null;
  retrievedAt: string;
  descriptionText: string;
  publishedSalary?: {
    raw: string;
    min?: number;
    max?: number;
    currency?: string;
    period?: 'year' | 'month' | 'hour';
  };
  source: {
    type: 'DIRECT_ATS' | 'SEARCH_GROUNDED';
    atsProvider?: 'greenhouse' | 'lever' | 'ashby';
    sourcePlatform: string;
  };
}
```

---

## 3. Lifecycle State Machine & Deduplication Flow

```mermaid
stateDiagram-v2
    [*] --> Ingestion: ATS JSON or Google Search Grounding
    Ingestion --> ListingCandidate: Parse & Normalize
    ListingCandidate --> FreshnessFilter: 30-Day Freshness Gate (FR-009 / A7)
    FreshnessFilter --> Discarded: Stale (publishedAt > 30d)
    FreshnessFilter --> LinkValidation: checkLinkStatus (Dated <= 30d or Undated Prov. Fresh)
    LinkValidation --> Discarded: DEAD_ENDPOINT / REDIRECTED_OR_STALE
    LinkValidation --> Deduplication: ALIVE or CHALLENGE_PAGE
    Deduplication --> Discarded: Doc exists in user_profiles/{uid}/job_listings/{hash}
    Deduplication --> DealbreakerFilter: Deterministic Check (Zero LLM)
    DealbreakerFilter --> Discarded: Dealbreaker Violated
    DealbreakerFilter --> BatchedLLMScoring: Surviving Listings (Temp 0)
    BatchedLLMScoring --> Discarded: Score < 70/100
    BatchedLLMScoring --> Top5Selection: Rank by Score
    Top5Selection --> FirestoreTransaction: Write PENDING_PRESENTATION
    FirestoreTransaction --> [*]: Persisted
```

### State Transitions
1. **Creation**: The background Job Agent writes `DiscoveredJobListing` with `presentationStatus: 'PENDING_PRESENTATION'`.
2. **Presentation (Future Feature)**: Atlas reads `PENDING_PRESENTATION` listings and transitions them to `PRESENTED`.
3. **Candidate Interaction (Future Feature)**: Candidate actions transition them to `DISMISSED` or `APPLIED`.
4. **Deduplication Invariant**: The existence check in Firestore matches against the document key `identityHash` regardless of `presentationStatus`, ensuring **0% repeat deliveries across all historical states**.
