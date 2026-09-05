# Pheme REST API Contracts

**Location**: Integrated into `src/server/api/routes.ts` (directly or mounted via sub-router).  
**Authentication**: All endpoints require standard `requireAuth` session validation.  
**Multi-Tenant Isolation**: Candidate ID is resolved strictly from session context (`req.user.uid`).

---

## 1. GET /api/market-intel/briefing
Returns active ambient market signals for the candidate's dashboard briefing card (constrained to ≤5 items) and latest sweep provenance.

- **Request**:
  - Headers: `Authorization: Bearer <token>`
- **Response `200 OK`**:
  ```json
  {
    "signals": [
      {
        "id": "sig-stripe-velocity-101",
        "targetEntity": "Stripe",
        "statement": "Stripe expanding Austin infrastructure platform team by 15 roles following recent FinOps consolidation.",
        "strategicImplication": "Highlight Kubernetes cost attribution and multi-region routing experience in interview screens.",
        "sourceUrl": "https://stripe.com/blog/infrastructure-scaling-2026",
        "sourceTitle": "Scaling Stripe Infrastructure in 2026",
        "sourceTier": "primary",
        "confidence": "high",
        "retrievedAt": "2026-09-02T14:30:00Z",
        "status": "active"
      }
    ],
    "provenance": {
      "lastSweepDate": "2026-09-02T14:30:00Z",
      "evaluatedCount": 4,
      "passedGateCount": 1,
      "provenanceMessage": "4 candidate signals evaluated, 1 passed relevance gate"
    },
    "isSparseProfile": false
  }
  ```

---

## 2. POST /api/market-intel/signals/:signalId/dismiss
Dismisses a signal from the active briefing card, records dismissal feedback, and logs dismissal telemetry for precision tracking (FR-005 / SC-007).

- **Request Body**:
  ```json
  {
    "reason": "irrelevant" // "irrelevant" | "outdated" | "already_known" | "other",
    "notes": "Not targeting frontend roles at Stripe"
  }
  ```
- **Response `200 OK`**:
  ```json
  {
    "success": true,
    "signalId": "sig-stripe-velocity-101",
    "status": "dismissed"
  }
  ```

---

## 3. POST /api/market-intel/signals/:signalId/save-to-prep
Routes a signal into the candidate's target company interview context notes and marks it saved.

- **Request Body**: Empty `{}`
- **Response `200 OK`**:
  ```json
  {
    "success": true,
    "signalId": "sig-stripe-velocity-101",
    "status": "saved_to_prep",
    "savedToCompany": "Stripe"
  }
  ```

---

## 4. POST /api/market-intel/distill
In-chat endpoint for ingesting a public article URL or raw text excerpt. Ingests full document in a single pass, returning 2–5 structured takeaways mapped to target profile entities.

- **Request Body**:
  ```json
  {
    "url": "https://example.com/court-ruling-workday-bias",
    "textExcerpt": null
  }
  ```
- **Response `200 OK`**:
  ```json
  {
    "success": true,
    "insightId": "ins-88392",
    "title": "Martinez v. Workday Class Action Summary",
    "takeaways": [
      {
        "insight": "Screening algorithm penalizes narrative resume sections lacking explicit skill taxonomy anchors.",
        "tacticalApplication": "Use strict [Action Verb] + [Skill/Tool] + [Metric] structure in the first 3 bullet points of most recent role.",
        "appliesToCompanies": ["Workday ATS Users"],
        "appliesToRoles": ["All"]
      }
    ],
    "confidence": "high"
  }
  ```
- **Response `422 Unprocessable Entity` (Paywalled / Dead URL)**:
  ```json
  {
    "success": false,
    "code": "PAYWALLED_OR_INACCESSIBLE",
    "error": "Unable to access content from this URL. Please copy and paste the article text directly into chat."
  }
  ```

---

## 5. POST /api/market-intel/missions
Commissions an asynchronous research mission (e.g. from an exploratory chat inquiry or direct dashboard request).

- **Request Body**:
  ```json
  {
    "prompt": "What tools are infrastructure TPMs using for FinOps lately?"
  }
  ```
- **Response `202 Accepted`**:
  ```json
  {
    "success": true,
    "missionId": "msn-finops-991",
    "status": "queued",
    "acknowledgedMessage": "Pheme is researching FinOps tooling standards for Infrastructure TPM roles. Your dossier will be ready shortly."
  }
  ```

---

## 6. GET /api/market-intel/missions/:missionId
Polls or retrieves the status and compiled dossier for a research mission.

- **Response `200 OK` (Completed)**:
  ```json
  {
    "missionId": "msn-finops-991",
    "status": "completed",
    "completedAt": "2026-09-03T19:25:00Z",
    "dossier": {
      "id": "dos-finops-991",
      "topicOrEntity": "Infrastructure TPM FinOps Tooling",
      "executiveSummary": "FinOps practices have transitioned from manual spreadsheet tagging to automated Kubernetes cost attribution...",
      "sections": {
        "standard": {
          "heading": "Industry Standard",
          "summary": "Kubecost and CloudZero dominate container cost allocation...",
          "bulletPoints": ["Standard practice requires daily anomaly detection..."]
        },
        "modernEdge": {
          "heading": "Modern Differentiators",
          "summary": "Leading TPMs demonstrate automated rightsizing pipelines...",
          "bulletPoints": ["Integration with Karpenter / Spot fleets..."]
        },
        "traps": {
          "heading": "Dated Habits & Red Flags",
          "summary": "Relying on quarterly retrospective tagging audits is now considered dated...",
          "bulletPoints": ["Never cite manual spreadsheet tracking in system design interviews..."]
        },
        "positioningPlaybook": {
          "heading": "Candidate Positioning Playbook",
          "summary": "Pitch your past experience around unit cost per transaction...",
          "bulletPoints": ["Frame cost optimization as a reliability & throughput metric..."]
        }
      },
      "citations": [
        {
          "title": "FinOps Foundation 2026 State of Cloud Cost",
          "url": "https://data.finops.org/report-2026",
          "tier": "primary"
        }
      ],
      "overallConfidence": "high"
    }
  }
  ```

---

## 7. POST /api/market-intel/missions/:missionId/feedback
Records usefulness ratings (1–5) and downstream actions for SC-006 compliance.

- **Request Body**:
  ```json
  {
    "usefulnessRating": 5,
    "actionType": "resume_edit",
    "description": "Added Kubecost attribution bullets to Senior TPM section of resume."
  }
  ```
- **Response `200 OK`**:
  ```json
  {
    "success": true,
    "recordedAt": "2026-09-03T19:30:00Z"
  }
  ```

---

## 8. POST /api/market-intel/sweep
Dual-channel endpoint (matching `POST /api/jobs/discover` pattern in `routes.ts`) for triggering ambient intelligence sweeps via either external Cloud Scheduler cron or manual candidate UI click ("Run Sweep").

- **Authentication Channels** (either accepted):
  1. **Scheduler Channel**: Header `x-scheduler-secret: <SCHEDULER_SECRET>` (Cloud Scheduler cron jobs)
  2. **Candidate Channel**: Header `Authorization: Bearer <token>` (Web UI manual sweep for authenticated candidate)
- **Request Body**:
  ```json
  {
    "cadence": "weekly" // "weekly" (companies) | "monthly" (topics)
  }
  ```
- **Response `200 OK`**:
  ```json
  {
    "success": true,
    "cadence": "weekly",
    "evaluatedCount": 4,
    "passedGateCount": 1,
    "persistedCount": 1,
    "signals": [...]
  }
  ```
- **Error Responses**:
  - `401 Unauthorized`: Missing or invalid credentials (neither valid secret nor valid token provided).
