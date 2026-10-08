# Contract: Artemis Job Pipeline API

**Base Path**: `/api/jobs`  
**Authentication**: Firebase ID Token (`Authorization: Bearer <ID_TOKEN>`)

---

## 1. Endpoints

### 1.1 Fetch Tracked Jobs
- **Method**: `GET /api/jobs`
- **Query Parameters**:
  - `includeNonMatches` (optional, boolean, default `true`): If `true`, returns all discovered listings including those scored `< 60`. If `false`, returns only qualifying listings (`isQualified === true`).
  - `stage` (optional, `PipelineStage`): Filter by stage (`inbox`, `applied`, `interviewing`, `offered`, `archived`).
  - `minScore` (optional, number): Filter by minimum composite score (0–100).
- **Response**: `200 OK`
```json
{
  "jobs": [
    {
      "identityHash": "a1b2c3d4e5f6...",
      "title": "Staff Platform Engineer",
      "company": "DataStream Networks",
      "stage": "inbox",
      "isUnread": true,
      "scoringDetails": {
        "compositeScore": 88,
        "matchTier": "high_match",
        "isQualified": true,
        "dimensions": {
          "roleAlignment": {
            "score": 50,
            "weightUsed": 50,
            "rationale": "Direct match: Background and seniority directly satisfy primary responsibilities and core qualifications."
          },
          "technicalCompetencies": {
            "score": 38,
            "weightUsed": 50,
            "rationale": "Transferable competency depth: Level 3.85/4.0 based on verified experience and track record."
          }
        },
        "jev": {
          "defensibility": "exceptional_direct_hire",
          "competencyDepth": 3.85,
          "atsKeywordVulnerability": 0.18,
          "gapType": "direct_fit_minimal_gap"
        }
      },
      "companyMarketContext": {
        "category": "Data Infrastructure",
        "fundingContext": "Series B ($42M)"
      },
      "advisorTake": [
        "Strong platform architecture alignment from previous orchestration experience.",
        "Team operates with high deployment autonomy, matching candidate working preferences.",
        "Comp satisfies target expectation range without negotiation stretch."
      ],
      "retrievedAt": "2026-10-07T11:00:00.000Z"
    }
  ],
  "totalCount": 14,
  "qualifiedCount": 11,
  "unqualifiedCount": 3
}
```

### 1.2 Update Job Stage & Notes
- **Method**: `PATCH /api/jobs/:identityHash`
- **Body**:
```json
{
  "stage": "applied",
  "notes": "Submitted application via referral on Oct 7."
}
```
- **Response**: `200 OK`

### 1.3 Archive / Dismiss Job Listing
- **Method**: `POST /api/jobs/:identityHash/archive`
- **Body**:
```json
{
  "reason": "Not interested in fintech / compensation below floor",
  "notes": "Candidate prefers developer tools over financial services."
}
```
- **Response**: `200 OK`

---

## 2. Error Responses

- `401 Unauthorized`: Missing or expired Firebase ID token.
- `404 Not Found`: Listing with `:identityHash` does not exist for the authenticated user.
- `500 Internal Server Error`: Backend persistence or downstream service error.
