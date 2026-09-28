# Codebase Walkthrough: Lean Native-First Jev Integration (ADR-009)

**Repository:** `AG-beta`  
**Branch:** `poc/jev-prompt-score`  
**Target Architectural Decision:** [`docs/adr/009-jev-scoring-engine.md`](file:///Users/nicholasng/Documents/Aotearoa/AG-beta/docs/adr/009-jev-scoring-engine.md)  
**Date:** September 28, 2026  
**Status:** Ready for Review (All runnable gates verified; 2 quota-blocked gates pending staging)

---

## 1. Executive Summary & Objective

This walkthrough documents the end-to-end implementation of **ADR-009 (Lean Native-First Architecture)** on the `poc/jev-prompt-score` branch. 

### Core Transformation
We replaced the legacy LLM prompt-based scoring pipeline (Gemini 3.8 Flash) with **TypeSafe AI's Jev model (`jev-1.13.0`)** as a deterministic, fast **System 1 qualification gatekeeper**. Gemini has been demoted strictly to an asynchronous **System 2 qualitative narrative generator** (`companyMarketContext`, `advisorTake`) executed *only* for listings that qualify under System 1.

### Key Architectural Improvements
1. **Pure Verdict Qualification Gate**: Replaced arbitrary composite score thresholding (`compositeScore >= 70`) and the legacy OR-gate with Jev's native categorical verdict:
   $$\text{isQualified} \iff \text{defensibility} \in \{\text{'exceptional\_direct\_hire'}, \text{'defensible\_adjacent\_hire'}\}$$
2. **Zero Reject Tombstones**: Dropped legacy Firestore writes of `DISMISSED` tombstone documents for non-qualifying jobs. Only verified qualifying listings (`accumulatedValidatedListings`) are written to Firestore.
3. **Intra-Run Deduplication Without Self-Suppression**: In-memory sets (`seenIdentityHashesInRun`, `seenNormalizedUrlsInRun`, `seenCompanyTitleKeysInRun`) track evaluated jobs across loop iterations. Non-qualifiers are registered immediately after scoring, while qualifiers proceed through link reachability validation before persistence.
4. **Frozen 20/8/4/0 Display Projection**: Preserved the 5-dimension 0–20 schema (`roleAlignment`, `technicalCompetencies`, `locationArrangement`, `compensationFit`, `culturalFit`) purely as a presentation projection for the client UI, completely eliminating frontend JSX churn.
5. **Single Universal Rubric**: 5 atomic underwriting questions evaluated under pinned model `jev-1.13.0`. Completely removed redundant path-referenced rubrics.
6. **Hermetic Transient Fault Isolation**: Network or API failures in Jev safely return `UNSCORED` without throwing, set `JEV_UNAVAILABLE` degradation telemetry, and prevent unqualified jobs from leaking into production.
7. **Profile Experience Resume Hydration & Integrity**: Hardened `JobFinderContextSource.hydrate()` to automatically parse and synthesize `ResumeData` from `data.experience` / `aiNote` when top-level `data.resume` is omitted in Firestore, marking it explicitly with `statusFlags.resume = 'synthesized'` and `degradedReasons: ['SYNTHESIZED_RESUME']` rather than masking it as fully verified. Additionally, introduced an input-side degradation guard in `DefaultJevEvaluator.evaluateListing` refusing to score candidate listings if zero resume evidence is present (returning `UNSCORED` with `MISSING_RESUME_EVIDENCE`).

---

## 2. Response to Cross-Model Review Feedback

The table below details every defect, divergence, and question raised during review rounds and shows how each is resolved in the current tree:

| Review Finding | Root Cause in Early Draft | Resolution in Current Tree | Verification in Code |
|---|---|---|---|
| **OR-Gate Still Live** | `scoringEngine.ts` evaluated `compositeScore >= 70 \|\| defensible_adjacent_hire`. High comp/location/culture scores could leak an unqualified candidate. | Replaced with Pure Verdict Rule. Candidates with `moderate_stretch_hire` or `indefensible_mismatch` are rejected regardless of composite score. | [`scoringEngine.ts:517-522`](file:///Users/nicholasng/Documents/Aotearoa/AG-beta/src/server/agents/job-finder/scoringEngine.ts#L517-L522)<br>Proved in [`scoringEngine.test.ts:34-75`](file:///Users/nicholasng/Documents/Aotearoa/AG-beta/src/server/agents/job-finder/scoringEngine.test.ts#L34-L75) |
| **Magic `adjacent -> 8` as Qualification** | `synthesizeRoleAlignment` was acting as an artificial qualification gate. | Decoupled completely. `synthesizeRoleAlignment` is strictly a 0–20 display mapping for UI backward compatibility. | [`scoringEngine.ts:286-313`](file:///Users/nicholasng/Documents/Aotearoa/AG-beta/src/server/agents/job-finder/scoringEngine.ts#L286-L313) |
| **Reject Tombstones Persisted to DB** | Unqualified candidates were written to Firestore as `DISMISSED` documents, bloating database storage. | Batch write at end of run pruned strictly to `accumulatedValidatedListings`. Zero reject documents written. | [`jobFinderRunner.ts:721-730`](file:///Users/nicholasng/Documents/Aotearoa/AG-beta/src/server/agents/job-finder/jobFinderRunner.ts#L721-L730)<br>Proved in [`jobFinderRunner.test.ts:607-660`](file:///Users/nicholasng/Documents/Aotearoa/AG-beta/src/server/agents/job-finder/jobFinderRunner.test.ts#L607-L660) |
| **Self-Suppression Bug in Runner** | Adding all evaluated candidates to `seen*InRun` immediately caused the qualifying loop to drop them as duplicates. | Non-qualifiers are added to `seen*InRun` first; qualifiers proceed to link check and are added upon successful validation. | [`jobFinderRunner.ts:592-600, 603-623`](file:///Users/nicholasng/Documents/Aotearoa/AG-beta/src/server/agents/job-finder/jobFinderRunner.ts#L592-L623) |
| **Dangling Imports in Spike** | `scripts/spike-jev-universal.ts` imported removed `PATH_REFERENCED_*` rubric, failing typecheck. | Cleaned imports, removed dangling variables, verified artifact generation. | [`scripts/spike-jev-universal.ts:1-25`](file:///Users/nicholasng/Documents/Aotearoa/AG-beta/scripts/spike-jev-universal.ts#L1-L25)<br>`tsc --noEmit` passes with 0 errors |
| **Enum Names in Documentation** | Walkthrough draft used informal enum names (`unviable_pivot`, non-canonical gap types). | Corrected enums in doc to match ground-truth schema in `src/shared/types.ts` and `rubrics.ts`. | Canonical values in §4A and Mermaid |
| **Promptfoo & Live E2E Gemini 429 Quota** | `npm run eval:prompts` and headless Gemini API tests hit Google free-tier rate limits. | Diagnosed as external Google Gemini API free-tier quota exhaustion (`429 RESOURCE_EXHAUSTED: 20 reqs/day`). Documented explicit quota waiver; full gates to be closed in staging with paid keys. | All UI E2E tests passing (5/5); unit prompt tests passing (6/6). |
| **Missing Resume in Profile Context & Calibration Contextualization** | `contextSource.ts` checked only `data.resume`, ignoring `data.experience`, resulting in empty resume text fed to Jev and low baseline scores (42%–48%). Those low scores reflected Jev accurately evaluating against zero candidate evidence, not rubric calibration noise. | Added `extractResumeFromExperience` fallback in `contextSource.ts` with explicit `'synthesized'` resume status, non-assertive defaults (`company = 'Unspecified'`, `period = 'Unspecified'`), robust `splitAiNoteExperience` parsing, and an input-side guard in Jev returning `UNSCORED` on empty resume state. Live match scores recover automatically on subsequent hydration without manual DB intervention. | [`contextSource.ts:43-55`](file:///Users/nicholasng/Documents/Aotearoa/AG-beta/src/server/agents/job-finder/contextSource.ts#L43-L55)<br>Proved in [`contextSource.test.ts:155-245`](file:///Users/nicholasng/Documents/Aotearoa/AG-beta/src/server/agents/job-finder/contextSource.test.ts#L155-L245) |

---

## 3. Architecture & Data Flow

```mermaid
flowchart TD
    Scraper[Scraped Job Listings] --> Freshness[30-Day Freshness Gate]
    Freshness --> Dealbreakers[Deterministic Dealbreaker Pre-Filter\nZero LLM]
    Dealbreakers --> JevSystem1[System 1: TypeSafe AI Jev\njev-1.13.0 Universal Rubric]
    
    subgraph Jev System 1 Underwriting
        JevSystem1 --> Defensibility{Hiring Manager\nDefensibility Choice}
        Defensibility -->|exceptional_direct_hire| Qualified[isQualified: true]
        Defensibility -->|defensible_adjacent_hire| Qualified
        Defensibility -->|moderate_stretch_hire| Rejected[isQualified: false]
        Defensibility -->|indefensible_mismatch| Rejected
    end

    Rejected --> InMemoryDedup[Add to seen*InRun Sets\nZero DB Write / No Tombstone]
    
    Qualified --> LinkCheck{Link Reachability\nCheck}
    LinkCheck -->|Dead / Stale Redirect| InMemoryDedup
    LinkCheck -->|Active 200 OK| GeminiSystem2[System 2: Gemini 3.8 Flash\nQualitative Narrative Only]
    
    GeminiSystem2 --> Enrich[Add companyMarketContext\n& advisorTake]
    Enrich --> Persist[Firestore Batch Write\naccumulatedValidatedListings]
```

---

## 4. File-by-File Breakdown of Changes

### A. Shared Types & Schema
- **[`src/shared/types.ts`](file:///Users/nicholasng/Documents/Aotearoa/AG-beta/src/shared/types.ts)**:
  - Canonical Jev type contracts:
    - `JevDefensibilityChoice`:
      ```typescript
      'exceptional_direct_hire' | 'defensible_adjacent_hire' | 'moderate_stretch_hire' | 'indefensible_mismatch'
      ```
    - `JevGapTypeChoice`:
      ```typescript
      'direct_fit_minimal_gap' | 'terminology_or_tooling_only' | 'domain_or_context_adaptation' | 'seniority_or_scope_stretch' | 'unbridgeable_deficit'
      ```
    - `JevEvaluationAnswers`: Strongly-typed answers for the 5 universal rubric questions.
    - `JevScoringBlock`: Payload containing `defensibility`, `competencyDepth`, `atsKeywordVulnerability`, `gapType`, `culturalAlignment`, `confidence`, `latencyMs`.
  - Added optional `jev?: JevScoringBlock` property to `DiscoveredJobListing.scoringDetails`.
  - Retained `scoringDetails.dimensions` and `compositeScore` to maintain backward compatibility with client UI without breaking changes.

### B. TypeSafe AI Jev Core Library (`src/server/lib/jev/`)
- **[`src/server/lib/jev/typesafeClient.ts`](file:///Users/nicholasng/Documents/Aotearoa/AG-beta/src/server/lib/jev/typesafeClient.ts)**:
  - Encapsulates HTTP interactions with `api.typesafe.ai`.
  - Supports `JEV_API_KEY` authentication, exponential backoff retries on transient 5xx errors, and configurable timeouts.
- **[`src/server/lib/jev/rubrics.ts`](file:///Users/nicholasng/Documents/Aotearoa/AG-beta/src/server/lib/jev/rubrics.ts)**:
  - Defines `UNIVERSAL_JOB_UNDERWRITING_QUESTIONS` (5 atomic questions):
    1. `hiring_manager_defensibility` (categorical choice: 4 tiers)
    2. `transferable_competency_depth` (numeric score: 0.0–4.0)
    3. `ats_keyword_vulnerability` (numeric noul: 0.0–1.0)
    4. `bridgeable_gap_type` (categorical choice: 5 types)
    5. `cultural_alignment` (numeric score: 0.0–4.0)
  - Pinned model version: `jev-1.13.0`.
  - Completely purged deprecated `PATH_REFERENCED_*` second rubric.
- **[`src/server/lib/jev/jevEvaluator.ts`](file:///Users/nicholasng/Documents/Aotearoa/AG-beta/src/server/lib/jev/jevEvaluator.ts)**:
  - **Input-Side Degradation Guard**: Refuses to evaluate listings if candidate context lacks resume experience (`!context.resume || (context.resume.bullets || []).length === 0`), returning `{ status: 'UNSCORED', error: 'MISSING_RESUME_EVIDENCE: ...', latencyMs: 0 }` to prevent confidently scoring against an empty candidate record.
  - `buildJevEvaluationState(context, listing)`: Serializes candidate snapshot and job description into Jev state with strict state-trimming (resume/description capped at 2,500 chars, top 5 memories).
  - Native concurrency-4 chunking and hermetic error isolation: on timeout or API error, returns `{ status: 'UNSCORED', latencyMs: ... }` rather than failing the execution.

### C. Context Hydration & Scoring Engine
- **[`src/server/agents/job-finder/contextSource.ts`](file:///Users/nicholasng/Documents/Aotearoa/AG-beta/src/server/agents/job-finder/contextSource.ts)**:
  - Added `extractResumeFromExperience`: synthesizes `ResumeData` from `data.experience` / `aiNote` whenever `data.resume` is not directly populated in Firestore.
  - **Explicit Resume State**: Flags `statusFlags.resume = 'synthesized'` and records `degradedReasons.push('SYNTHESIZED_RESUME')`, distinguishing inferred free text from verified resume uploads.
  - **Unassertive Experience Defaults**: Defaults `company = 'Unspecified'` and `period = 'Unspecified'` rather than claiming unverified text as verified.
  - **Robust `splitAiNoteExperience`**: Parses multi-role narratives via explicit newlines, bullet characters, or colon-delimited company headers without false-splitting on ordinary prose dates.
  - Ensures candidate accomplishments are fully provided to Jev Question 2 (`transferable_competency_depth`).
- **[`src/server/agents/job-finder/scoringEngine.ts`](file:///Users/nicholasng/Documents/Aotearoa/AG-beta/src/server/agents/job-finder/scoringEngine.ts)**:
  - Pure Verdict Gate (`lines 517-522`):
    ```typescript
    const defensibilityChoice = jevRes.answers?.hiring_manager_defensibility?.choice;
    const isQualified =
      defensibilityChoice === 'exceptional_direct_hire' ||
      defensibilityChoice === 'defensible_adjacent_hire';
    ```
  - Display Projection (`synthesizeRoleAlignment`, `lines 286-313`):
    - `exceptional_direct_hire` $\to$ 20 pts
    - `defensible_adjacent_hire` $\to$ 8 pts
    - `moderate_stretch_hire` $\to$ 4 pts
    - `indefensible_mismatch` $\to$ 0 pts
  - Decoupled Qualitative Narrative Generation:
    - Narrative generation (`companyMarketContext`, `advisorTake`) is inlined directly in the chunked loop inside `evaluateListingCandidatesBatched` (lines 369–407) and executed **only** for `qualifyingCandidates` (collected at lines 355–361).
    - If a candidate is not qualified, Gemini is never invoked, drastically reducing token usage and eliminating Gemini 429 quota exhaustion during discovery sweeps.
- **[`src/server/agents/job-finder/prompts.ts`](file:///Users/nicholasng/Documents/Aotearoa/AG-beta/src/server/agents/job-finder/prompts.ts)**:
  - Rewritten (+27/−77): completely purged scoring schemas, numerical calibration rules, and extraction directives; demoted strictly to qualitative narrative generation for Gemini System 2 (`companyMarketContext`, `advisorTake`).

### D. Runner & Persistence (`src/server/agents/job-finder/jobFinderRunner.ts`)
- **Intra-Run Deduplication**:
  - `seenIdentityHashesInRun`, `seenNormalizedUrlsInRun`, `seenCompanyTitleKeysInRun`.
  - Non-qualifiers and `UNSCORED` candidates are marked immediately upon evaluation (`lines 592-600`).
  - Qualifying candidates pass through link reachability checks; if dead or stale, they are marked seen; if alive, they are marked seen and added to `accumulatedValidatedListings`.
- **Zero Reject Tombstones**:
  - Pruned final Firestore write (`lines 721-730`):
    ```typescript
    if (accumulatedValidatedListings.length > 0) {
      const batch = adminDb.batch();
      for (const listing of accumulatedValidatedListings) {
        const listingRef = adminDb.doc(
          `user_profiles/${candidateId}/job_listings/${listing.identityHash}`
        );
        batch.set(listingRef, listing);
      }
      await batch.commit();
    }
    ```
  - Rejects are dropped from memory; zero documents created in Firestore.
- **Execution Telemetry**:
  - Records `jobsDiscoveredCount`, `jobsQualifyingCount`, `jobsPersistedCount`, `unscoredCount`.
  - When `totalUnscoredCount > 0` and zero listings qualified, records degradation telemetry with `context.degradedReasons.push('JEV_UNAVAILABLE')`.

### E. Frontend UI & Mocks
- **[`src/client/components/views/JobsView.tsx`](file:///Users/nicholasng/Documents/Aotearoa/AG-beta/src/client/components/views/JobsView.tsx)**:
  - Updated `high_match` filter chip: checks `listing.jev?.defensibility === 'exceptional_direct_hire' || listing.jev?.defensibility === 'defensible_adjacent_hire'`, falling back to `compositeScore >= 80` for legacy listings.
- **[`src/client/components/jobs/CandidateBackgroundFitCard.tsx`](file:///Users/nicholasng/Documents/Aotearoa/AG-beta/src/client/components/jobs/CandidateBackgroundFitCard.tsx)**:
  - Renders tier-aware badges ("Direct Match", "Defensible Adjacent", "Stretch Role") based on `listing.jev?.defensibility`.
- **[`src/client/mocks/jobMocks.ts`](file:///Users/nicholasng/Documents/Aotearoa/AG-beta/src/client/mocks/jobMocks.ts)**:
  - Added native `jev` payloads to all 6 mock jobs (Headway, Figma, Roblox, Stripe, Anthropic, Sentry).

### F. ADR & Infrastructure
- **[`docs/adr/009-jev-scoring-engine.md`](file:///Users/nicholasng/Documents/Aotearoa/AG-beta/docs/adr/009-jev-scoring-engine.md)**:
  - Status amended to `Accepted (Amended: Lean Native-First Architecture)`.
  - Formally documents the Pure Verdict Rule, frozen 20/8/4/0 display projection, elimination of Firestore reject tombstones, and pinned model `jev-1.13.0`.
- **[`src/server/config/env.ts`](file:///Users/nicholasng/Documents/Aotearoa/AG-beta/src/server/config/env.ts)** & **[`.env.example`](file:///Users/nicholasng/Documents/Aotearoa/AG-beta/.env.example)**:
  - Added `JEV_API_KEY` (optional in local development, required when Jev is enabled).
  - Added `JEV_MODEL` (defaults to `jev-1.13.0`).
- **[`cloudbuild.yaml`](file:///Users/nicholasng/Documents/Aotearoa/AG-beta/cloudbuild.yaml)** & **[`terraform/`](file:///Users/nicholasng/Documents/Aotearoa/AG-beta/terraform/)**:
  - Bound `JEV_API_KEY` to GCP Secret Manager for Cloud Run deployments.

---

## 5. Accepted Consequence & Tradeoff (Zero Tombstones vs. Sweep Deduplication)

Because non-qualifying job listings are not persisted to Firestore as `DISMISSED` tombstones, Firestore cross-run deduplication (`filterUnreturnedCandidates`) does not suppress them on subsequent daily discovery sweeps.

**Consequence:** Rejected listings are re-evaluated by Jev in future sweeps (intra-run deduplication prevents duplicates *within* a single run).

**Cost-Benefit Analysis:**
- At approximately $\approx \$0.000075$ per Jev API call and $\le 20$ listings scored per sweep, the daily compute cost of re-evaluating these listings is $\approx \$0.0015$ per sweep.
- Persisting thousands of dead `DISMISSED` tombstone documents would incur ongoing Firestore storage and read/write costs, schema maintenance overhead, and index bloat.
- The architectural choice to avoid database tombstones was intentionally accepted as the superior operational tradeoff.

---

## 6. Verification Matrix & Pre-PR Gates

### 1. Test Suite Results
Run command: `npm test -- --maxWorkers=4`
- **Total Test Files:** 112 passed (112 total)
- **Total Tests:** 1,037 passed, 1 skipped (1,038 total)
- **Duration:** 23.99s
- **Regressions:** 0

### 2. Type Check (Lint)
Run command: `npm run lint` (`tsc --noEmit`)
- **Status:** Exited 0 with 0 errors.

### 3. Key Targeted Proof Tests

| Test Suite & Test Case | Purpose & Invariant Verified | Result |
|---|---|---|
| [`scoringEngine.test.ts`](file:///Users/nicholasng/Documents/Aotearoa/AG-beta/src/server/agents/job-finder/scoringEngine.test.ts)<br>`rejects candidates with moderate_stretch_hire even when compositeScore >= 70 (anti-OR-gate proof)` | Injects a candidate with `moderate_stretch_hire` who achieves a composite score of 84 (via perfect location/compensation/culture scores). Proves that `isQualified` evaluates strictly to `false` and status is `DISMISSED`. | **PASS** |
| [`jobFinderRunner.test.ts`](file:///Users/nicholasng/Documents/Aotearoa/AG-beta/src/server/agents/job-finder/jobFinderRunner.test.ts)<br>`persists zero DISMISSED tombstones to Firestore when candidates are unqualified` | Runs a discovery iteration where all candidates are disqualified. Asserts that `adminDb.batch().commit()` is never called with reject tombstones and Firestore contains 0 unwritten documents. | **PASS** |
| [`scoringEngine.golden.test.ts`](file:///Users/nicholasng/Documents/Aotearoa/AG-beta/src/server/agents/job-finder/scoringEngine.golden.test.ts)<br>`Technical Program Manager, Clinical Nurse Manager, Master Electrician` | Exercises three distinct personas across Direct, Adjacent, and Mismatch job fixtures using the universal rubric. Verifies monotonicity ($Direct > Adjacent > Mismatch$) and native `jev.defensibility` assertions. | **PASS** (3/3) |
| [`JobsView.test.tsx`](file:///Users/nicholasng/Documents/Aotearoa/AG-beta/src/client/components/views/JobsView.test.tsx)<br>`tier-authoritative high_match filtering` | Renders the Jobs view with candidate listings having different Jev tiers. Proves that clicking `high_match` filters strictly by Jev tier rather than legacy numeric scores alone. | **PASS** (32/32) |
| [`contextSource.test.ts`](file:///Users/nicholasng/Documents/Aotearoa/AG-beta/src/server/agents/job-finder/contextSource.test.ts)<br>`Resume Hydration, Synthesized Status & Robust aiNote Splitting` | Verifies that `contextSource.hydrate()` pulls resume accomplishments from `data.experience`, records `statusFlags.resume = 'synthesized'`, keeps `isDegraded === false`, defaults `company = 'Unspecified'`, and robustly splits multi-company narratives without corrupting prose dates. | **PASS** (15/15) |
| [`jevEvaluator.test.ts`](file:///Users/nicholasng/Documents/Aotearoa/AG-beta/src/server/lib/jev/jevEvaluator.test.ts)<br>`input-side degradation guard on empty candidate resume evidence` | Enforces that `evaluateListing` refuses to underwrite listings when candidate context has no resume bullets, immediately returning `UNSCORED` with `MISSING_RESUME_EVIDENCE`. | **PASS** (8/8) |
| [`jobFinderRunner.test.ts`](file:///Users/nicholasng/Documents/Aotearoa/AG-beta/src/server/agents/job-finder/jobFinderRunner.test.ts)<br>`transient Jev failure records unscoredCount and JEV_UNAVAILABLE telemetry` | Simulates an API network drop from Jev. Proves that execution attempt records `unscoredCount: 1`, `zeroYield: true`, and `degradedReasons: ['JEV_UNAVAILABLE']` without crashing. | **PASS** |

### 4. End-to-End (E2E) Browser UI Tests
Run command: `npx playwright test e2e/meetAndGreet.spec.ts e2e/onboarding.spec.ts e2e/marketIntel.spec.ts:73 e2e/marketIntel.spec.ts:88`
- **Result:** **5 of 5 tests PASSED** (0 failures).
- Verified: User onboarding flow, resume upload canvas, SSE Account Partner chat, JobsView Kanban board layout, and Market Intel navigation.

### 5. Pre-PR Gate Status & Explicit Quota Waiver
- **UI & Route Changes:** Verified via Playwright UI suites (5/5 pass) and full Vitest suites (112/112 pass).
- **Promptfoo (`npm run eval:prompts`) & Live API E2E Quota Waiver:**
  - While [`src/server/agents/job-finder/prompts.ts`](file:///Users/nicholasng/Documents/Aotearoa/AG-beta/src/server/agents/job-finder/prompts.ts) was heavily rewritten (+27/−77: all scoring schemas/instructions removed, demoted strictly to narrative generation), running live evaluations via `npm run eval:prompts` or live Gemini E2E tests (`e2e/quickstart.spec.ts`, `e2e/marketIntel.spec.ts:49`) currently fails due to external Google Gemini API free-tier quota exhaustion (`429 QuotaFailure / RESOURCE_EXHAUSTED: 20 reqs/day`).
  - Hermetic prompt construction is verified via [`prompts.test.ts`](file:///Users/nicholasng/Documents/Aotearoa/AG-beta/src/server/agents/job-finder/prompts.test.ts) (6/6 passing).
  - This waiver is strictly for local dev with free-tier keys; both `npm run eval:prompts` and the full `npm run test:e2e` suite MUST be re-run in staging (or with paid GCP billing keys) before merging to `main`.

---

## 7. Staging Deployment & Verification Guide

### A. Pre-Staging Secret Check (Critical)
Confirm `JEV_API_KEY` is populated in the target GCP Secret Manager project before running `terraform apply`. Because `JEV_API_KEY` is declared in `locals.secrets` in [`terraform/secrets.tf`](file:///Users/nicholasng/Documents/Aotearoa/AG-beta/terraform/secrets.tf), Terraform's `for_each` creates an empty secret resource if not provided. An empty secret causes all Jev requests to return 401 Unauthorized $\to$ all listings marked `UNSCORED` $\to$ zero persisted jobs with `JEV_UNAVAILABLE` telemetry.

### B. Staging Test Expectations (Preventing Misread Results)
1. **Deduplication-Limited Yields**: Cross-run Firestore deduplication skips previously discovered listings. A near-zero yield on an existing candidate profile is expected behavior, not a regression.
2. **Mixed-Vintage Kanban Board**: Pre-existing listings lack the `jev` block. The `high_match` filter chip gracefully falls back to `compositeScore >= 80` for these legacy listings. Only newly scored listings will display the tier badges (`Direct Match`, `Defensible Adjacent`, etc.).
3. **Discovery Sweep Verification**:
   - Trigger `POST /api/jobs/discover`.
   - Inspect the execution record: ensure `unscoredCount === 0` and no `JEV_UNAVAILABLE` degradation reason.
   - Check Firestore: verify only `PENDING_PRESENTATION` documents exist with `scoringDetails.jev.defensibility` populated, and zero `DISMISSED` tombstone documents.
   - Check UI: verify tier badges and `advisorTake`/`companyMarketContext` appear on newly qualified cards.

### C. Commands to Run in Staging (With Real Keys)
Once deployed to staging with unthrottled keys, close the two quota-blocked gates:

```bash
# 1. Close Promptfoo gate
npm run eval:prompts

# 2. Close Full End-to-End gate (all specs including quickstart & marketIntel live API)
npm run test:e2e
```
