# Contract: Artemis Job Pipeline API

**Base Path**: `/api/jobs`  
**Server Router**: `src/server/api/routes.jobs.ts`  
**Service Layer**: `src/server/api/jobTrackerService.ts`  
**Authentication**: Firebase ID Token (`Authorization: Bearer <ID_TOKEN>`) or `x-scheduler-secret` (for `/api/jobs/discover`)

---

## 1. Endpoints

### 1.1 Fetch Tracked Jobs
- **Method**: `GET /api/jobs`
- **Query Parameters**:
  - `includeMismatches` (optional, boolean, default `true`): If `true`, returns all discovered listings including those with `verdict === 'mismatch'` (`indefensible_mismatch` or substantive score `< 45`). If `false`, excludes only confirmed mismatches; listings that were never screened (`simulation` absent) remain included and are counted in `pendingResimulationCount`.
  - `includeArchived` (optional, boolean, default `false`): If `true`, includes jobs in the `archived` stage.
  - `stage` (optional, `PipelineStage`): Filter by stage (`inbox`, `saved`, `applied`, `interviewing`, `offer`, `archived`).
  - `verdict` (optional, `SimulationVerdict`): Filter by verdict (`direct_match`, `adjacent_match`, `stretch`, `mismatch`).
- **Response**: `200 OK`
```json
{
  "jobs": [
    {
      "identityHash": "a1b2c3d4e5f6...",
      "company": "DataStream Networks",
      "title": "Staff Platform Engineer",
      "normalizedTitle": "Staff Platform Engineer",
      "level": "staff",
      "applicationUrl": "https://jobs.datastream.com/positions/staff-platform-101",
      "presentationStatus": "PRESENTED",
      "stage": "inbox",
      "isUnread": true,
      "needsResimulation": false,
      "simulation": {
        "jobId": "a1b2c3d4e5f6...",
        "verdict": "direct_match",
        "evaluationMode": "full_jev",
        "needsResimulation": false,
        "substantiveScore": 88,
        "functionalDepthLevel": 3,
        "verdictRationale": "Direct match: Candidate background and seniority directly satisfy core requirements.",
        "boardPlacementReason": "Put on your board because your distributed streaming and cloud orchestration track record directly matches this platform role.",
        "dimensionalBreakdown": {
          "roleAlignmentPoints": 50,
          "functionalDepthPoints": 38,
          "locationStatus": "pass",
          "compensationStatus": "pass"
        },
        "atsScreenDiagnosis": {
          "isVulnerable": false,
          "missingKeywords": ["Flink", "Kafka Streams"],
          "analogousBridges": ["Go Distributed Systems -> Java Streaming"],
          "guidance": "Each is on the CV only if it is true of your work; where it is, name it on the line that shows it, because a screen searches the exact word."
        },
        "tailoringPunchlist": [
          {
            "id": "punch_1",
            "stepNumber": 1,
            "title": "Address ATS Screening Terms",
            "description": "Highlight distributed streaming patterns in previous orchestration bullets.",
            "suggestedContent": "Architected low-latency event-driven streaming ingestion pipelines processing 40k ops/sec."
          },
          {
            "id": "punch_2",
            "stepNumber": 2,
            "title": "Lead with Scale Metrics in Summary",
            "description": "Emphasize infrastructure scale and cloud cost savings.",
            "suggestedContent": "Senior Platform Engineer with 8+ years scaling distributed cloud systems across AWS and GCP."
          }
        ],
        "cvVersionHash": "sha256_cv_v1",
        "simulatedAt": "2026-10-14T11:00:00.000Z",
        "simulationVersion": "1.0.0"
      },
      "simulationProgress": {
        "completedPunchlistIds": ["punch_1"],
        "updatedAt": "2026-10-14T11:15:00.000Z"
      },
      "retrievedAt": "2026-10-14T11:00:00.000Z",
      "verifiedAt": "2026-10-14T11:00:01.000Z"
    }
  ],
  "total": 14,
  "totalCount": 14,
  "qualifyingCount": 10,
  "mismatchCount": 3,
  "pendingResimulationCount": 1
}
```

### 1.2 Toggle Punchlist Item Completed State
- **Method**: `PATCH /api/jobs/:identityHash/punchlist`
- **Body**:
```json
{
  "punchlistId": "punch_1",
  "completed": true
}
```
- **Response**: `200 OK`
```json
{
  "identityHash": "a1b2c3d4e5f6...",
  "simulationProgress": {
    "completedPunchlistIds": ["punch_1"],
    "updatedAt": "2026-10-14T11:15:00.000Z"
  }
}
```
- **Errors**:
  - `400 Bad Request`: request body fails Zod validation; the listing's `simulation.verdict` is `mismatch`; or `punchlistId` is not present in the listing's `simulation.tailoringPunchlist`.
  - `404 Not Found`: listing with `:identityHash` does not exist for the authenticated user.

### 1.3 Re-simulate Job With Updated CV
- **Method**: `POST /api/jobs/:identityHash/resimulate`
- **Response**: `200 OK`
```json
{
  "identityHash": "a1b2c3d4e5f6...",
  "simulation": {
    "jobId": "a1b2c3d4e5f6...",
    "verdict": "direct_match",
    "evaluationMode": "full_jev",
    "needsResimulation": false,
    "substantiveScore": 92,
    "functionalDepthLevel": 4,
    "cvVersionHash": "sha256_cv_v2",
    "simulatedAt": "2026-10-14T12:00:00.000Z",
    "simulationVersion": "1.0.0"
  },
  "simulationProgress": {
    "completedPunchlistIds": [],
    "updatedAt": "2026-10-14T12:00:00.000Z"
  }
}
```

### 1.4 Update Job Stage & Notes
- **Method**: `PATCH /api/jobs/:identityHash`
- **Body** (`TrackedJobApplicationPatchSchema`):
```json
{
  "stage": "applied",
  "userNotes": "Submitted application via referral on Oct 14."
}
```
- **Response**: `200 OK`

### 1.5 Archive / Dismiss Job Listing
- **Method**: `POST /api/jobs/:identityHash/archive`
- **Body** (`ArchiveFeedbackSchema`):
```json
{
  "reasonChips": ["company", "comp"],
  "note": "Candidate prefers developer tools over financial services.",
  "updateMemory": true,
  "permanentDelete": false
}
```
- **Response**: `200 OK`

### 1.6 Trigger Autonomous / On-Demand Job Discovery
- **Method**: `POST /api/jobs/discover`
- **Body**:
```json
{
  "candidateId": "user_123",
  "forceRun": true
}
```
- **Response**: `200 OK` (returns `executionRecord` with `jobsDiscoveredCount`, `jobsPersistedCount`, and shift-left simulation diagnostics)

---

## 2. Error Responses

- `400 Bad Request`: Zod validation failure on request payload; on `PATCH /api/jobs/:identityHash/punchlist`, also returned when the listing's verdict is `mismatch` or the `punchlistId` does not belong to the listing's `simulation.tailoringPunchlist`.
- `401 Unauthorized`: Missing or expired Firebase ID token or invalid scheduler secret.
- `404 Not Found`: Listing with `:identityHash` does not exist for the authenticated user.
- `409 Conflict`: Discovery run already in progress (`ACTIVE_LOCK_HELD`).
- `500 Internal Server Error`: Backend persistence or downstream service error.
