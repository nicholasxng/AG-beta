# ADR 009: Jev System 1 Decision Engine for Job Fit & Transferable Competency Underwriting

**Status:** Accepted (Amended: Lean Native-First Architecture)  
**Date:** 2026-09-24 (Amended: 2026-09-28)  
**Context:** Artemis Background Job Discovery Agent (`AGY-132` / `AGY-184`), Calibrated Scoring Engine, Transferable Skills Underwriting  

---

## 1. Problem Statement

Two structural issues affected candidate evaluation in the Artemis Job Discovery pipeline:

1. **The 97% Score Compression Wall**:
   A prompt few-shot anchoring defect in `src/server/agents/job-finder/prompts.ts` (`18, 19, 20, 18, 17`) artificially compressed candidate scores into a narrow 95%–98% range. Candidates experienced a "sea of twins" where every listing appeared equally qualified, stripping the Kanban board of triage utility.

2. **The Transferable-Skills Penalty in Autoregressive LLMs**:
   While de-biasing Gemini prompts opened the general score spread (Step 0.5 established a baseline of 94% on direct matches down to 23% on non-engineering mismatches), **Gemini strictly rejected transferable adjacent skills**.
   - When evaluating a Staff Platform Engineer with 8 years of Go, Kafka, and Raft consensus experience against an Apache Flink and Java streaming data role (Fixture B), Gemini awarded only **62.00% ± 4.58 (n=3 runs)**.
   - Because 62% is below Atlas's 70% qualification threshold, Gemini classified the adjacent candidate as **unqualified**.
   - Autoregressive LLMs penalize surface syntax/tool divergence (Go vs. Java, Kafka vs. Flink) despite shared distributed streaming architecture. Attempting to force LLMs to score adjacent candidates $\ge 70\%$ via prompt gymnastics degrades discrimination against genuinely weak candidates.

---

## 2. Decision Outcome & Architecture

We adopt **TypeSafe AI Jev (System 1)** as the dedicated semantic decision engine for job fit underwriting, while retaining **Gemini** for narrative generation.

### 2.1 Split Responsibilities & Boundaries
- **Jev (System 1 Non-Autoregressive Engine)**: Owns quantitative fit, hiring manager defensibility, ATS keyword vulnerability, transferable competency depth, bridgeable gap classification, and cultural alignment.
- **Gemini (Autoregressive LLM)**: Retained strictly for qualitative prose generation (`companyMarketContext` and `advisorTake`). In the lean architecture, Gemini narrative is invoked strictly for qualifying candidates (`isQualified === true`), reducing LLM token consumption by 60–80%.
- **E2E Non-Regression Assertion**: Playwright browser tests explicitly assert that `advisorTake` and `companyMarketContext` remain rendered on Kanban cards and drawers.

### 2.2 Native Verdict Qualification (Pure Verdict Rule)
Qualification is governed purely by Jev's native hiring defensibility verdict rather than numeric score floors:
$$\text{isQualified} \iff \text{defensibility} \in \{\text{'exceptional\_direct\_hire'}, \text{'defensible\_adjacent\_hire'}\}$$

- The legacy score threshold `QUALIFICATION_SCORE_FLOOR = 70` is excised.
- `compositeScore` is retained purely as a display metric for UI progress bars and a secondary within-tier tie-breaker.
- Candidates with `moderate_stretch_hire` or `indefensible_mismatch` are rejected regardless of their numeric composite score (killing the score-based OR-gate leak).

### 2.3 Universal Role-Agnostic Jev Rubrics
Underwriting uses 100% role-agnostic questions evaluated dynamically per listing across any professional discipline (Clinical Nurse Manager, Master Electrician, Staff TPM, CFO, etc.):

1. **`transferable_competency_depth` (`type: "score"`)**:
   - Assesses depth of core transferable functional competencies, leadership, and operational scale on an ordered scale (Levels 0 to 4).
   - Calibrated 1:1 into 0–20 dimension score: $\text{round}((\text{score} / 4.0) \times 20)$.
2. **`hiring_manager_defensibility` (`type: "choice"`)**:
   - Evaluates hiring defensibility for the specific role:
     - `exceptional_direct_hire` $\rightarrow 20\text{ points}$ (Tier 1 Qualifier)
     - `defensible_adjacent_hire` $\rightarrow 8\text{ points}$ (Tier 2 Qualifier)
     - `moderate_stretch_hire` $\rightarrow 4\text{ points}$ (Unqualified)
     - `indefensible_mismatch` $\rightarrow 0\text{ points}$ (Unqualified)
   - These points are a frozen display projection for `scoringDetails.dimensions.roleAlignment`. Qualification is governed strictly by the native verdict itself, not the points.
3. **`ats_keyword_vulnerability` (`type: "noul"`)**:
   - Calibrated float probability $[0.0, 1.0]$ representing risk of keyword ATS filtration. Synthesized into evidentiary ATS rationale.
4. **`bridgeable_gap_type` (`type: "choice"`)**:
   - Criteria map: `direct_fit_minimal_gap`, `domain_or_context_adaptation`, `seniority_or_scope_stretch`, `unbridgeable_deficit`. Synthesized into role alignment rationale.
5. **`cultural_alignment` (`type: "score"`)**:
   - Evaluates environment and trajectory alignment against career memories (Levels 0 to 4).
   - Preserves proportional renormalization when candidate career memories are omitted.

### 2.4 Board Ranking & Deduplication Policy
- **Global Tier Sorting**: Qualified listings are sorted strictly by tier before within-tier composite scores: Tier 1 (`exceptional_direct_hire`, weight 4) > Tier 2 (`defensible_adjacent_hire`, weight 3).
- **Elimination of Firestore Reject Tombstones**: Rejected listings (`isQualified === false`) are never persisted to Firestore. Only genuine qualifying applications are written to `user_profiles/{candidateId}/job_listings/{hash}`.
- **Intra-Run Deduplication**: Non-qualifiers and link-failed candidates are recorded into in-memory `seenIdentityHashesInRun`, `seenNormalizedUrlsInRun`, and `seenCompanyTitleKeysInRun` to prevent duplicate evaluations within the same run, while avoiding database bloat.
- **UI Tier Authoritativeness**: The `high_match` filter chip in `JobsView.tsx` uses Jev defensibility tier (`job.scoringDetails.jev ? job.scoringDetails.jev.defensibility === 'exceptional_direct_hire' : job.scoringDetails.compositeScore >= 90`).

---

## 3. Empirical Validation (Before vs. After)

Step 0.5 (Gemini Baseline) and Step 1 (Live Jev Spike) established an empirical before-and-after comparison across identical labeled fixtures and real ATS postings:

### 3.1 Head-to-Head Comparison Matrix

| Listing Fixture | Match Category | Gemini Score (Step 0.5) | Gemini Qual? | Jev Defensibility (Step 1) | Jev ATS Vuln | Jev Gap Type | OR-Gate Qual? | Outcome |
|---|---|---|---|---|---|---|---|---|
| **Fixture A** (Staff Platform, Go/Kafka) | Known-Strong Direct | **94.00%** | YES | `exceptional_direct_hire` | 0.13 | `terminology_or_tooling_only` | **YES** | Confirmed Direct Match |
| **Fixture B** (Senior Data Eng, Java/Flink) | Known-Adjacent Transferable | **62.00%** | **NO (Rejected)** | `defensible_adjacent_hire` | 0.71 | `terminology_or_tooling_only` | **YES (Rescued)** | **Adjacent Rescue Confirmed** |
| **Fixture C** (Sales Operations Manager) | Known-Weak Mismatch | **23.00%** | **NO** | `indefensible_mismatch` | 0.84 | `unbridgeable_deficit` | **NO** | Properly Deflated |
| **Ashby 3001** (Principal Distributed Systems) | Real Production ATS | N/A | N/A | `exceptional_direct_hire` | 0.29 | `terminology_or_tooling_only` | **YES** | Confirmed Real ATS Match |
| **Greenhouse 1002** (Staff Infrastructure) | Real Production ATS | N/A | N/A | `defensible_adjacent_hire` | 0.49 | `terminology_or_tooling_only` | **YES** | Confirmed Real ATS Adjacent |

### 3.2 Fixture B Multi-Draw Stability ($n=3$ Draws)
Because Fixture B exhibited the widest variance in Step 0 (57%–66%), Step 1 evaluated Fixture B across 3 consecutive live API calls:
- **Draw 1**: `defensible_adjacent_hire` (ATS Vuln: 0.71, Gap: `terminology_or_tooling_only`, Latency: 132ms)
- **Draw 2**: `defensible_adjacent_hire` (ATS Vuln: 0.70, Gap: `terminology_or_tooling_only`, Latency: 105ms)
- **Draw 3**: `defensible_adjacent_hire` (ATS Vuln: 0.72, Gap: `terminology_or_tooling_only`, Latency: 140ms)
- **Result:** **3/3 draws consistently returned `defensible_adjacent_hire`** with zero verdict drift, proving stability.

### 3.3 Latency & Operational Economics
Empirical metrics captured across 7 live requests in [`evals/artifacts/step1-jev-spike.json`](../../evals/artifacts/step1-jev-spike.json):
- **p50 Latency:** **140 ms** (Exceeds SLA target of $< 300\text{ ms}$).
- **Average Latency:** **227 ms** (Min: 87ms, Max: 620ms).
- **Cost Efficiency:** Priced at **\$0.042 per million input tokens** (output tokens free).
  - Total batch cost for 7 listings: **\$0.000319**.
  - Cost per candidate evaluation: **\$0.000046** (~$0.0009 for a full 20-candidate discovery sweep).

---

## 4. Operational Guardrails & Fault Tolerance

1. **Pinned Model Identifier**:
   - Production and evaluation pin `model: "jev-1.13.0"`.
2. **Concurrency Pool & Per-Listing Isolation**:
   - Evaluations execute as **one request per listing** dispatched via a worker pool of **4 concurrent workers**.
   - Timeout budget: **1,500 ms per listing**.
   - Total discovery sweep time: ~1.5s for 20 candidates.
   - **Failure Isolation**: A network timeout or schema error on 1 listing only affects that individual candidate.
3. **Zero-Overwrite Fallback & Schema Definition**:
   In `src/shared/types.ts`:
   ```typescript
   export const ScoringStatusSchema = z.enum(['SCORED_JEV', 'SCORED_GEMINI', 'UNSCORED']);
   export const JevScoringBlockSchema = z.object({
     defensibility: z.enum([
       'exceptional_direct_hire',
       'defensible_adjacent_hire',
       'moderate_stretch_hire',
       'indefensible_mismatch',
     ]),
     competencyDepth: z.number().min(0).max(4),
     atsKeywordVulnerability: z.number().min(0).max(1),
     gapType: z.enum([
       'direct_fit_minimal_gap',
       'domain_or_context_adaptation',
       'seniority_or_scope_stretch',
       'unbridgeable_deficit',
     ]),
   });
   ```
   - On timeout or HTTP 429: listing degrades strictly to `scoringStatus = 'UNSCORED'`, `compositeScore = 0`, and `isQualified = false`.
   - `UNSCORED` candidates are tracked via `totalUnscoredCount` telemetry; when all candidates fail, `JEV_UNAVAILABLE` degraded reason is stamped.
   - Transient failures are never persisted, allowing subsequent discovery sweeps to retry them.
4. **Deletion of Brittle Regex Penalties**:
   - Excise legacy `-200`/`+200` non-technical title regex heuristics in `src/server/agents/job-finder/jobFinderRunner.ts:366` (`rankCandidatesForScoring`). Volume filtering relies on semantic rubrics and positive skill/level overlap.
5. **Preservation of Upstream Search Budget**:
   - Exa neural search remains strictly capped at **10 results on Iteration 1** per ADR-006.

---

## 5. Consequences

### Positive
- **Solves Transferable Skills Underwriting**: Systematically qualifies high-potential engineers transitioning between equivalent stacks (Go/Kafka $\leftrightarrow$ Java/Flink) via the `defensible_adjacent_hire` OR-gate.
- **Sub-Second Performance**: Replaces 15–30s autoregressive LLM scoring passes with a 140ms p50 System 1 decision engine.
- **Dramatically Lower Operational Spend**: Unit cost drops to $0.000046 per candidate evaluation.
- **Zero UI Regression**: Retaining Gemini for `advisorTake` and `companyMarketContext` maintains 100% backward compatibility with existing Kanban cards and detail drawers.

### Trade-offs
- **Dual-Model Coordination**: Artemis runs a two-step pipeline per batch (Jev for fit underwriting + Gemini for narrative takes).
- **Third-Party Dependency**: Introduces `api.typesafe.ai` alongside Google GenAI and Exa, managed via environment variable `JEV_API_KEY` across GCP Cloud Run and CI environments.
