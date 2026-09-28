# User Acceptance Testing (UAT) Plan: Lean Native-First Jev Integration (ADR-009)

**Feature:** TypeSafe AI Jev System 1 Decision Engine & Qualification Pipeline  
**Architecture Document:** [`docs/adr/009-jev-scoring-engine.md`](file:///Users/nicholasng/Documents/Aotearoa/AG-beta/docs/adr/009-jev-scoring-engine.md)  
**Technical Walkthrough:** [`walkthrough.md`](file:///Users/nicholasng/Documents/Aotearoa/AG-beta/walkthrough.md)  
**Target Environments:** Staging / Local Development  
**Version:** 1.0  
**Date:** September 28, 2026  

---

## 1. Executive Summary & Purpose

The purpose of this User Acceptance Testing (UAT) plan is to provide a structured, end-to-end verification protocol for certifying the **Lean Native-First Jev Integration (ADR-009)**.

Under this release, Atlas shifts candidate qualification from high-latency, quota-constrained LLM prompt scoring (Gemini 3.8 Flash) to **TypeSafe AI's Jev model (`jev-1.13.0`)** as a fast (~1.2s), deterministic **System 1 gatekeeper**. Gemini is retained strictly as an asynchronous **System 2 qualitative narrative writer** (`companyMarketContext`, `advisorTake`) for qualifying roles.

### Core Acceptance Criteria
- [ ] **Pure Verdict Gate:** Qualification is governed strictly by Jev's native verdict (`exceptional_direct_hire` or `defensible_adjacent_hire`). Numeric composite scores never override a stretch or mismatch verdict.
- [ ] **Zero Database Bloat:** Unqualified and rejected jobs are dropped in-memory. Zero `DISMISSED` tombstone documents are written to Cloud Firestore.
- [ ] **Transferable Skills Underwriting:** Adjacent roles with transferable competencies are preserved and surfaced with clear badges.
- [ ] **Intra-Run Deduplication & Yield:** Repetitive listings and stale/dead links are filtered without self-suppressing valid candidate matches.
- [ ] **UI Presentation Integrity:** Kanban cards display tier badges ("Direct Match", "Defensible Adjacent") and filter chips operate without UI layout regressions.
- [ ] **Fault Isolation:** Missing API keys or network timeouts degrade safely to `UNSCORED` with telemetry and zero false-positive passes.

---

## 2. Test Environment Setup & Prerequisites

Before starting the UAT scenarios, ensure the following prerequisites are met:

### Environment Configuration
Verify your `.env` (or Staging Secret Manager) contains:
```env
# Required for Jev System 1 Underwriting
JEV_API_KEY=your-valid-typesafe-api-key
JEV_MODEL=jev-1.13.0

# Required for Gemini System 2 Qualitative Narratives
GEMINI_API_KEY=your-valid-gemini-key

# Service Port
PORT=3000
```

### Starting the Application
```bash
npm run dev
```
Confirm the server starts and Vite serves the client at `http://localhost:5173` (or staging URL).

### Test Personas
Ensure a candidate profile exists with a populated resume and search brief (e.g., Staff Technical Program Manager profile, or use the Onboarding flow to create one).

---

## 3. Test Scenarios

---

### Scenario 1: Direct Match Qualification & System 2 Narrative Enrichment

**Objective:** Verify that a candidate with direct functional and seniority alignment qualifies via `exceptional_direct_hire`, receives qualitative Gemini market narratives, and renders as a top-tier match on the Kanban board.

| Step | Action | Expected Result | Pass / Fail |
|---|---|---|---|
| 1.1 | Open Atlas at `/jobs`. Ensure candidate has a Staff/Lead TPM profile. | The Kanban pipeline displays the "Inbox", "Saved", and "Applied" columns. | [ ] |
| 1.2 | Click **"Run Artemis Scan"** (or execute `POST /api/jobs/discover` with a direct match listing). | Artemis scan executes. Jev evaluates candidate fit against discovered jobs. | [ ] |
| 1.3 | Inspect newly presented listing in the **Inbox** column. | Card displays: <ul><li>Job title & company</li><li>Tier badge: **"Direct Match"** (emerald/blue styling)</li><li>Composite score: **80–100%**</li></ul> | [ ] |
| 1.4 | Click the job card to open the drawer details. | Drawer opens smoothly: <ul><li>**Candidate Background Fit:** Shows "Direct match: Background and seniority directly satisfy primary responsibilities..." (20/20 pts)</li><li>**Company & Market Context:** Rendered with funding, industry signals</li><li>**Advisor Take:** Qualitative advice bullet points explaining fit</li></ul> | [ ] |
| 1.5 | Check Firestore: `user_profiles/{candidateId}/job_listings/{hash}`. | Document exists with: <ul><li>`scoringDetails.isQualified: true`</li><li>`scoringDetails.jev.defensibility: "exceptional_direct_hire"`</li><li>`presentationStatus: "PENDING_PRESENTATION"`</li></ul> | [ ] |

---

### Scenario 2: Transferable Skills & Adjacent Role Qualification

**Objective:** Verify that a candidate applying for an adjacent functional role (e.g., TPM applying for a Technical Product Manager or Engineering Delivery Lead role) qualifies via `defensible_adjacent_hire` rather than being dropped by strict title matching.

| Step | Action | Expected Result | Pass / Fail |
|---|---|---|---|
| 2.1 | Ensure discovered jobs include an adjacent listing (e.g., Product Operations / Technical Delivery Manager). | Listing is ingested into the discovery pipeline. | [ ] |
| 2.2 | Inspect the resulting card in the **Inbox** column. | Card qualifies and renders: <ul><li>Tier badge: **"Defensible Adjacent"** (indigo/purple styling)</li><li>Composite score: **65–85%**</li><li>Does NOT require legacy OR-gate hacks to qualify</li></ul> | [ ] |
| 2.3 | Open card details and view `roleAlignment`. | Dimension reflects display mapping: <ul><li>Score: **8 / 20 pts**</li><li>Rationale identifies transferable skills and adaptation domain (e.g., `domain_or_context_adaptation`)</li></ul> | [ ] |
| 2.4 | Verify Gemini narrative generation. | `advisorTake` specifically addresses bridgeable gaps and transition talking points for recruiter screens. | [ ] |

---

### Scenario 3: Anti-OR-Gate Verification (Strict Rejection of Stretch Roles)

**Objective:** Verify that a candidate with high compensation, location, and cultural scores who is fundamentally a `moderate_stretch_hire` (e.g., Mid-level TPM applying for VP of Engineering) is **strictly rejected**, proving the composite score cannot override the native verdict.

| Step | Action | Expected Result | Pass / Fail |
|---|---|---|---|
| 3.1 | Inject or scrape a stretch job offering perfect remote location and competitive pay ($250k+). | Jev System 1 evaluates the role as `moderate_stretch_hire` due to seniority/scope disparity. | [ ] |
| 3.2 | Check `scoringDetails` computation. | Even if location (20/20), comp (20/20), and culture (20/20) yield composite > 70%: <ul><li>`scoringDetails.isQualified` is strictly **`false`**</li><li>`presentationStatus` is **`DISMISSED`** in memory</li></ul> | [ ] |
| 3.3 | Verify System 2 behavior. | Gemini is **NOT** invoked for this listing (saving LLM quota and avoiding hallucinations). | [ ] |
| 3.4 | Inspect Kanban board. | The stretch job **never appears** in the Inbox column. | [ ] |

---

### Scenario 4: Discipline Mismatch & Zero Firestore Reject Tombstones

**Objective:** Verify that completely mismatched listings (e.g., Nurse or Electrician jobs for an engineer) are rejected and **never written to Cloud Firestore**, preventing database bloat.

| Step | Action | Expected Result | Pass / Fail |
|---|---|---|---|
| 4.1 | Execute discovery sweep that ingests mismatched jobs. | Jev classifies fit as `indefensible_mismatch`. Listing fails qualification (`isQualified: false`). | [ ] |
| 4.2 | Inspect Firestore database collection `user_profiles/{candidateId}/job_listings`. | Verify: <ul><li>No new document is created for the mismatched job.</li><li>Zero documents with `presentationStatus: "DISMISSED"` exist in Firestore.</li><li>Only validated qualifying jobs exist in the collection.</li></ul> | [ ] |
| 4.3 | Check server logs during execution. | Log confirms: `[JobFinderRunner]` filtered non-qualifiers in memory; final batch write contains only qualifying listings. | [ ] |

---

### Scenario 5: Kanban Filtering & Tier-Authoritative Chips

**Objective:** Verify that the UI filter controls correctly segregate jobs based on Jev defensibility tiers without breaking on legacy listings.

| Step | Action | Expected Result | Pass / Fail |
|---|---|---|---|
| 5.1 | On `/jobs`, ensure the board contains a mix of "Direct Match" and "Defensible Adjacent" cards. | Both card types display their respective tier badges. | [ ] |
| 5.2 | Click the **"High Match"** filter chip in the filter bar. | Filter applies tier-authoritative logic: <ul><li>Cards with `exceptional_direct_hire` or `defensible_adjacent_hire` remain visible.</li><li>Sub-threshold listings are hidden.</li><li>Card counts in column headers update reactively.</li></ul> | [ ] |
| 5.3 | View legacy mock cards (e.g. jobs created before ADR-009 without `jev` block). | Legacy cards gracefully fall back to `compositeScore >= 80` without throwing `undefined` errors. | [ ] |
| 5.4 | Deselect filter chip. | Full board view restores with smooth Framer Motion transitions. | [ ] |

---

### Scenario 6: Intra-Run Deduplication & Link Health Validation

**Objective:** Verify that redundant URLs, duplicate company/title pairs, and dead links are safely suppressed during a multi-iteration discovery sweep without dropping valid candidates.

| Step | Action | Expected Result | Pass / Fail |
|---|---|---|---|
| 6.1 | Trigger discovery with multiple search queries that return overlapping listings. | Ingestion gathers candidate listings across iterations. | [ ] |
| 6.2 | Observe runner loop behavior. | <ul><li>Non-qualifiers are added to `seen*InRun` immediately to prevent re-evaluation.</li><li>Qualifiers undergo link reachability check.</li><li>Valid listings are added to `accumulatedValidatedListings`.</li></ul> | [ ] |
| 6.3 | Verify qualifying candidates are not self-suppressed. | Valid qualifying listings successfully persist to Firestore and appear in the Inbox (self-suppression bug remains absent). | [ ] |
| 6.4 | Check link pre-validation. | Any dead links (404/expired) or generic career landing page redirects are logged as discarded and not shown to the candidate. | [ ] |

---

### Scenario 7: Fault Isolation & Graceful Degradation on Jev Outage

**Objective:** Verify system resilience when the Jev API is unreachable, times out, or receives an invalid API key.

| Step | Action | Expected Result | Pass / Fail |
|---|---|---|---|
| 7.1 | Temporarily set `JEV_API_KEY=invalid-test-key` in local environment and restart server. | Server starts normally. | [ ] |
| 7.2 | Trigger `POST /api/jobs/discover`. | Discovery sweep executes safely without crashing: <ul><li>Jev 401 response is caught hermetically.</li><li>Listings receive `scoringStatus: "UNSCORED"`.</li><li>Zero unverified jobs are persisted.</li></ul> | [ ] |
| 7.3 | Inspect the execution record in Firestore (`user_profiles/{candidateId}/agent_executions/{id}`). | Execution attempt records: <ul><li>`status: "SUCCESS"` (pipeline completed gracefully)</li><li>`unscoredCount > 0`</li><li>`isDegraded: true`</li><li>`degradedReasons: ["JEV_UNAVAILABLE"]`</li><li>`zeroYield: true`</li></ul> | [ ] |
| 7.4 | Restore valid `JEV_API_KEY` and verify subsequent scan succeeds. | Pipeline resumes normal qualification and persistence. | [ ] |

---

## 4. API & Data Verification Cheat Sheet

### Trigger Discovery via cURL
```bash
curl -X POST http://localhost:3000/api/jobs/discover \
  -H "Authorization: Bearer valid-mock-token" \
  -H "Content-Type: application/json" \
  -d '{
    "maxIterations": 1,
    "maxYield": 5
  }'
```

### Expected Response Format
```json
{
  "success": true,
  "data": {
    "candidateId": "candidate-real-tpm",
    "date": "2026-09-28",
    "jobsDiscoveredCount": 15,
    "jobsQualifyingCount": 3,
    "jobsPersistedCount": 3,
    "unscoredCount": 0,
    "zeroYield": false
  }
}
```

### Inspecting Execution Attempt Telemetry
```bash
# Check Firestore document for execution telemetry
curl -s http://localhost:3000/api/jobs/pipeline-status \
  -H "Authorization: Bearer valid-mock-token"
```

---

## 5. Acceptance Decision & Sign-Off Gate

| Area | Reviewer | Recommendation | Date | Signature |
|---|---|---|---|---|
| **Core Architecture & Pure Verdict** | Software Architect | [ ] ACCEPT &nbsp; [ ] REJECT | | |
| **Backend & Persistence Engine** | Backend Engineer | [ ] ACCEPT &nbsp; [ ] REJECT | | |
| **UI Presentation & Filters** | Frontend Engineer | [ ] ACCEPT &nbsp; [ ] REJECT | | |
| **Product & Candidate Experience** | Product Owner | [ ] ACCEPT &nbsp; [ ] REJECT | | |

### Release Decision:
- [ ] **GO (Ready for Production):** All 7 scenarios passed. Zero critical defects. Zero tombstone documents in Firestore.
- [ ] **NO-GO (Requires Remediation):** Blocker defects identified. See notes below.

**Tester Notes & Defect Log:**
```text
[Record any observations, edge-case discrepancies, or performance anomalies here]
```
