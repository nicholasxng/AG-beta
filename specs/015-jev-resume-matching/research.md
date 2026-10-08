# Research & Architecture Decisions: Jev-Powered Job-to-Resume Matching

**Feature**: `015-jev-resume-matching`  
**Date**: 2026-10-07  
**Status**: Approved

## Executive Summary

This document establishes the architecture for incorporating TypeSafe AI Jev ("System 1" structured decision engine) into Atlas's autonomous job discovery and matching pipeline. Grounded in the TypeSafe AI candidate screening model demonstrated in `console.typesafe.ai/playground`, this architecture operationalizes calibrated multi-primitive diagnostics (`score`, `noul`, and `choice`) to evaluate candidate fit, recognize analogous and transferable skills, compute an objective 0–100 composite match score, persist both qualifying and non-qualifying opportunities, and power redesigned job cards in Artemis.

---

## 1. TypeSafe AI Jev Architectural Integration

### 1.1 Decision Model Characteristics & Primitives
As observed in the TypeSafe Playground (`console.typesafe.ai/playground`), Jev is a high-speed, cost-effective decision engine running at ~60–140ms latency that takes an arbitrary JSON `state` and evaluates structured `questions` returning typed values with calibrated probabilities:

1. **`type: "score"` (Calibrated Ordinal Scale)**:
   - Evaluates depth or seniority against defined ordinal levels (e.g., 0 to 5) with concrete, non-overlapping criteria definitions per level.
   - Example from Playground: `technical_depth` (Level 0: no code, to Level 5: deep specialist/OSS maintainer) scored with 100% confidence on Level 4 ("Owns whole systems and makes architecture tradeoffs").
   - *Atlas Application*: `transferable_competency_depth` (0–5) and `cultural_alignment` (0–4).

2. **`type: "choice"` (Categorical Classification)**:
   - Selects from a closed set of mutually exclusive criteria options, outputting the chosen category and calibrated probability distribution across all alternatives.
   - Example from Playground: `career_progression` (`steady_growth` 84%, `job_hopping` 15%), `primary_talent_profile` (`full_stack_engineer` 84%, `frontend_engineer` 16%).
   - *Atlas Application*: `hiring_manager_defensibility` (`exceptional_direct_hire`, `defensible_adjacent_hire`, `moderate_stretch_hire`, `indefensible_mismatch`) and `analogous_skill_equivalency` (`direct_stack_alignment`, `analogous_transferable_match`, `domain_adaptation`, `seniority_scope_stretch`, `unbridgeable_deficit`).

3. **`type: "noul"` (Calibrated Truth Probability)**:
   - Evaluates a focused factual question against the state, returning float probabilities for `true` and `false`.
   - Example from Playground: `mentorship_demonstrated` (99% true), `llm_experience` (96% false), `certifications_opensource` (89% true).
   - *Atlas Application*: `ats_keyword_vulnerability`, `core_must_haves_satisfied`, and `analogous_skills_viable`.

### 1.2 Pipeline Architecture: Dual-Engine Orchestration
To optimize speed, cost, and narrative quality:
- **Jev (`@typesafe-ai/sdk`)**: Acts as the authoritative Underwriter and Decision Layer (~140ms p50). It underwrites qualification, evaluates analogous skill equivalencies, assigns defensibility tiers, and calculates the 0–100 score.
- **Gemini (`@google/genai`)**: Acts as the Synthesizer and Narrative Layer. Runs asynchronously or in batches to generate qualitative commentary: `advisorTake` (3 concise bullet points) and `companyMarketContext` (category, funding stage, hiring signal).

```text
  [Discovered Job Listing] + [Candidate Context Snapshot]
                             │
                             ├───────────────────────────────────────┐
                             │                                       │
                             ▼                                       ▼
                  ┌──────────────────────┐               ┌──────────────────────┐
                  │ Jev System 1 Engine  │               │ Gemini 3.6/3.7 Flash │
                  │  (TypeSafe AI SDK)   │               │   (GenAI SDK / LLM)  │
                  └──────────┬───────────┘               └──────────┬───────────┘
                             │                                       │
                    [Multi-Primitive]                       [Narrative Synthesis]
                    - Defensibility                         - Advisor Take (3 bullets)
                    - Competency Depth                      - Market Context & Funding
                    - Analogous Skill Tag
                    - ATS Vulnerability
                             │                                       │
                             └───────────────────┬───────────────────┘
                                                 │
                                                 ▼
                                     ┌───────────────────────┐
                                     │ Composite Match Score │
                                     │  (0-100 Normalized)   │
                                     └───────────┬───────────┘
                                                 │
                                                 ▼
                                     ┌───────────────────────┐
                                     │  Firestore Collection │
                                     │ (All Evaluated Jobs)  │
                                     └───────────────────────┘
```

---

## 2. Research Decisions & Alternatives Considered

### Decision 1: Universal Calibrated Rubrics vs. Dynamic LLM Prompting
- **Decision**: Implement a universal, role-agnostic diagnostic rubric set (`UNIVERSAL_JOB_UNDERWRITING_QUESTIONS`) in TypeScript that applies across all professions and career levels.
- **Rationale**: Dynamic LLM prompt generation introduces latency, non-deterministic phrasing, and hallucination risks. A fixed, carefully calibrated rubric set ensures zero verbiage drift, sub-150ms execution, and predictable scoring across millions of tokens.
- **Alternatives Considered**:
  - *Dynamic Gemini prompt generation*: Slower (3–5 seconds), expensive, and susceptible to variable scoring standards across runs.
  - *Regex/keyword scoring*: Extremely brittle, fails on modern title variations, and cannot recognize analogous skills.

### Decision 2: 0–100 Composite Score Formulation
- **Decision**: Synthesize the 0–100 score strictly from substantive dimensions:
  $$\text{Score} = \text{DefensibilityPoints} + \text{CompetencyDepthPoints}$$
  Where:
  - `hiring_manager_defensibility`:
    - `exceptional_direct_hire`: 50 points
    - `defensible_adjacent_hire`: 35 points
    - `moderate_stretch_hire`: 20 points
    - `indefensible_mismatch`: 0 points
  - `transferable_competency_depth` (Level 0–4):
    $$\text{CompetencyDepthPoints} = \text{round}\left(\frac{\text{depth}}{4.0} \times 50\right)$$
  - Logistical attributes (location, salary) act as hard dealbreaker filters or neutral information, not score penalties.
- **Rationale**: In real-world recruiting, an adjacent candidate (e.g. Go backend engineer applying to a Java/Flink backend role) with deep system design skills should score in the ~75–85 range ("Defensible Adjacent"), qualifying them for a screen. Combining 35 defensibility points + 40–50 depth points lands them exactly in this band.
- **Alternatives Considered**:
  - *5-dimension equal 20% weighting*: Dilutes core competency with missing salary or location nuances, unfairly penalizing strong candidates.

### Decision 3: Non-Match Visibility & Storage Policy
- **Decision**: Persist all evaluated jobs to Firestore (`user_profiles/{uid}/job_listings/{hash}`), tagging non-qualifying listings (`isQualified = false` or score `< 60`) with `matchTier: 'low_match'`. Render them in the Artemis Kanban/Inbox with a persistent view toggle ("Show All" vs "Qualified Only").
- **Rationale**: Fulfills the user's explicit requirement: *"or not and we want to see those too"*. Giving candidates full transparency into rejected listings builds trust and allows manual overrides, while the filter toggle prevents pipeline clutter.
- **Alternatives Considered**:
  - *Separate Firestore collections*: Creates synchronization complexity and dual pagination endpoints.
  - *In-memory only rejection display*: Non-matches vanish upon page refresh.

### Decision 4: Artemis Job Card UX Redesign
- **Decision**: Redesign `KanbanCard.tsx`, `JobListItem.tsx`, and `JobDetailDrawer.tsx` following the Azure Minimalist system:
  - **Match Score Pill**: High-contrast indicator (`≥80%` Emerald, `60–79%` Blue, `<60%` Cool Slate).
  - **Analogous Skill Tag**: E.g., `⇄ Transferable Stack: Go → Java/Flink`.
  - **ATS Risk Alert**: Visible badge when `ats_keyword_vulnerability > 0.60`.
  - **Drawer Diagnostic Panel**: Complete interactive breakdown of all 5 Jev question results, candidate citations, and confidence distributions.
- **Rationale**: Bridges the rich diagnostic depth of Jev with clean, fast visual triage on the frontend.
