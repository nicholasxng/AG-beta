# ADR 009: Jev System 1 Decision Engine for Job Fit & Transferable Competency Underwriting

**Status:** Accepted  
**Date:** 2026-09-24  
**Context:** Artemis Background Job Discovery Agent (`AGY-204`), Calibrated Scoring Engine, Transferable Skills Underwriting  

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
- **Jev (System 1 Non-Autoregressive Engine)**: Owns quantitative fit, hiring manager defensibility, ATS keyword vulnerability, and transferable competency depth.
- **Gemini (Autoregressive LLM)**: Retained strictly for qualitative prose generation (`companyMarketContext` and `advisorTake`). These fields are live in `KanbanCard.tsx:123-151`, `JobDetailDrawer.tsx:184-205`, and `AdvisorTakeCard.tsx`.
- **E2E Non-Regression Assertion**: Playwright browser tests must explicitly assert that `advisorTake` and `companyMarketContext` remain rendered on Kanban cards and drawers.

### 2.2 Qualification OR-Gate
Candidate qualification is formally decoupled from pure score thresholds via an OR-gate:
$$\text{isQualified} \iff (\text{compositeScore} \ge 70) \lor (\text{hiring\_manager\_defensibility} = \text{'defensible\_adjacent\_hire'})$$

### 2.3 The Four Core Jev Rubrics
Requests dispatched to `POST https://api.typesafe.ai/v1/systemone` evaluate four formal questions:

1. **`transferable_competency_depth` (`type: "score"`)**:
   - Evaluates depth of architectural mastery on an ordered scale (Levels 0 to 4).
   - Returns continuous score, confidence, and level probability distribution.
2. **`hiring_manager_defensibility` (`type: "choice"`)**:
   - Grounded criteria map:
     - `exceptional_direct_hire`: Exact primary stack and domain match with verified production track record.
     - `defensible_adjacent_hire`: Deep conceptual mastery of distributed state/streaming with adjacent language/tooling.
     - `moderate_stretch_hire`: Tangentially related background requiring significant ramp-up in core paradigms.
     - `indefensible_mismatch`: Non-technical or fundamentally mismatched domain/level.
3. **`ats_keyword_vulnerability` (`type: "noul"`)**:
   - Returns calibrated float probability $[0.0, 1.0]$ representing the likelihood that keyword-based ATS filters will reject the candidate due to missing surface keywords.
   - Thresholded in application logic via `ATS_KEYWORD_VULNERABILITY_THRESHOLD = 0.65`.
4. **`bridgeable_gap_type` (`type: "choice"`)**:
   - Criteria map: `syntax_or_tooling_only`, `architectural_or_paradigm_shift`, `domain_knowledge_gap`, `unbridgeable_deficit`.

### 2.4 Board Ranking Coherence Policy
To prevent rescued adjacent hires from being submerged at the bottom of the Kanban board beneath low-scoring direct matches:
- **Primary Order:** `isQualified` descending (all qualified listings sort above unqualified).
- **Within Qualified Partition:** Defensible adjacent hires receive high-prominence `Defensible Pivot` card badging and sort coherently into the active triage feed alongside high-fit direct roles.

---

## 3. Empirical Validation (Before vs. After)

Step 0.5 (Gemini Baseline) and Step 1 (Live Jev Spike) established an empirical before-and-after comparison across identical labeled fixtures and real ATS postings:

### 3.1 Head-to-Head Comparison Matrix

| Listing Fixture | Match Category | Gemini Score (Step 0.5) | Gemini Qual? | Jev Defensibility (Step 1) | Jev ATS Vuln | Jev Gap Type | OR-Gate Qual? | Outcome |
|---|---|---|---|---|---|---|---|---|
| **Fixture A** (Staff Platform, Go/Kafka) | Known-Strong Direct | **94.00%** | YES | `exceptional_direct_hire` | 0.13 | `syntax_or_tooling_only` | **YES** | Confirmed Direct Match |
| **Fixture B** (Senior Data Eng, Java/Flink) | Known-Adjacent Transferable | **62.00%** | **NO (Rejected)** | `defensible_adjacent_hire` | 0.71 | `syntax_or_tooling_only` | **YES (Rescued)** | **Adjacent Rescue Confirmed** |
| **Fixture C** (Sales Operations Manager) | Known-Weak Mismatch | **23.00%** | **NO** | `indefensible_mismatch` | 0.84 | `unbridgeable_deficit` | **NO** | Properly Deflated |
| **Ashby 3001** (Principal Distributed Systems) | Real Production ATS | N/A | N/A | `exceptional_direct_hire` | 0.29 | `syntax_or_tooling_only` | **YES** | Confirmed Real ATS Match |
| **Greenhouse 1002** (Staff Infrastructure) | Real Production ATS | N/A | N/A | `defensible_adjacent_hire` | 0.49 | `syntax_or_tooling_only` | **YES** | Confirmed Real ATS Adjacent |

### 3.2 Fixture B Multi-Draw Stability ($n=3$ Draws)
Because Fixture B exhibited the widest variance in Step 0 (57%–66%), Step 1 evaluated Fixture B across 3 consecutive live API calls:
- **Draw 1**: `defensible_adjacent_hire` (ATS Vuln: 0.71, Gap: `syntax_or_tooling_only`, Latency: 132ms)
- **Draw 2**: `defensible_adjacent_hire` (ATS Vuln: 0.70, Gap: `syntax_or_tooling_only`, Latency: 105ms)
- **Draw 3**: `defensible_adjacent_hire` (ATS Vuln: 0.72, Gap: `syntax_or_tooling_only`, Latency: 140ms)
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
   - Production calls pin `model: "jev-1.13"`.
   - Local development and test spikes permit `model: "jev-latest"`.
2. **Concurrency Pool & Per-Listing Isolation**:
   - Evaluations execute as **one request per listing** dispatched via a worker pool of **4 concurrent workers**.
   - Timeout budget: **1,500 ms per listing**.
   - Total discovery sweep time: ~1.5s for 20 candidates.
   - **Failure Isolation**: A network timeout or schema error on 1 listing only affects that individual candidate.
3. **Zero-Overwrite Fallback & Schema Definition**:
   In `src/shared/types.ts`:
   ```typescript
   export const ScoringStatusSchema = z.enum(['SCORED_JEV', 'SCORED_GEMINI', 'UNSCORED']);
   export const ScoringProvenanceSchema = z.enum(['jev', 'gemini_fallback', 'legacy']);
   ```
   - On timeout or HTTP 429: listing degrades strictly to `scoringStatus = 'UNSCORED'`, `compositeScore = 0`, and `isQualified = false`.
   - Never overwrite with silent, uncalibrated Gemini fallbacks.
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
