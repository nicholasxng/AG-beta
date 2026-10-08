# Data Model: Jev-Powered Job-to-Resume Matching

**Feature**: `015-jev-resume-matching`  
**Date**: 2026-10-07  
**Status**: Ready for Implementation

This document defines the entities, TypeScript types, Zod schemas, and persistence models supporting Jev structured decision evaluation and the redesigned Artemis job cards.

---

## 1. Core Entities & Type Schemas

### 1.1 Jev Diagnostic Primitives (`src/shared/types.ts`)

```typescript
import { z } from 'zod';

export const JevDefensibilityChoiceSchema = z.enum([
  'exceptional_direct_hire',
  'defensible_adjacent_hire',
  'moderate_stretch_hire',
  'indefensible_mismatch',
]);
export type JevDefensibilityChoice = z.infer<typeof JevDefensibilityChoiceSchema>;

export const JevGapTypeChoiceSchema = z.enum([
  'direct_fit_minimal_gap',
  'terminology_or_tooling_only',
  'domain_or_context_adaptation',
  'seniority_or_scope_stretch',
  'unbridgeable_deficit',
]);
export type JevGapTypeChoice = z.infer<typeof JevGapTypeChoiceSchema>;

export const JevScoringBlockSchema = z.object({
  defensibility: JevDefensibilityChoiceSchema,
  competencyDepth: z.number().min(0).max(5),
  atsKeywordVulnerability: z.number().min(0).max(1),
  gapType: JevGapTypeChoiceSchema,
  culturalAlignment: z.number().min(0).max(4).optional(),
  analogousSkillsViable: z.boolean().optional(),
  coreMustHavesSatisfied: z.boolean().optional(),
  latencyMs: z.number().optional(),
  model: z.string().default('jev-latest'),
});
export type JevScoringBlock = z.infer<typeof JevScoringBlockSchema>;
```

### 1.2 Match Score Summary & Dimension Scoring

```typescript
export const MatchTierSchema = z.enum(['high_match', 'moderate_match', 'low_match']);
export type MatchTier = z.infer<typeof MatchTierSchema>;

export interface DimensionScore {
  score: number;             // Scaled points earned (e.g. 0 to 50)
  weightUsed: number;        // Maximum points possible (e.g. 50)
  rationale: string;         // Plain language justification with evidence citation
  evidenceFieldRefs: string[]; // Source keys cited (e.g. ['resume.bullets', 'location'])
}

export interface RenormalizationEntry {
  dimension: string;
  reason: 'MISSING_SALARY' | 'MISSING_MEMORIES';
  priorSumWeight: number;
  newSumWeight: number;
}

export interface JobScoringDetails {
  compositeScore: number;    // 0 to 100 overall match score
  matchTier: MatchTier;      // 'high_match' (>=80), 'moderate_match' (60-79), 'low_match' (<60)
  isQualified: boolean;      // True if compositeScore >= 60 AND defensibility != 'indefensible_mismatch'
  rawSumScore: number;
  rawSumWeight: number;
  dimensions: {
    roleAlignment: DimensionScore;         // Mapped from Jev defensibility
    technicalCompetencies: DimensionScore; // Mapped from Jev competency depth
    locationArrangement: DimensionScore;   // Hard filter / informational
    compensationFit: DimensionScore;       // Hard filter / informational
    culturalFit: DimensionScore;           // Mapped from Jev cultural alignment
  };
  jev?: JevScoringBlock;
  renormalizationLog?: RenormalizationEntry[];
  dealbreakerVectorApplied?: string[];
}
```

### 1.3 Tracked Job Application (Firestore Entity)

Persisted under `user_profiles/{uid}/job_listings/{identityHash}`:

```typescript
export interface DiscoveredJobListing {
  identityHash: string;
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
  level: string;
  applicationUrl: string;
  canonicalUrl: string;
  reqId?: string;
  source: {
    type: 'DIRECT_ATS' | 'SEARCH_GROUNDED' | 'NEURAL_SEARCH';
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
  publishedAt: string | null;
  sourceModifiedAt?: string | null;
  retrievedAt: string;
  verifiedAt: string;
  descriptionText: string;
  companyMarketContext?: {
    category?: string;
    fundingContext?: string;
    hiringSignal?: string;
  };
  advisorTake?: string[];    // 3 executive takeaways synthesized by Gemini
  presentationStatus: 'PENDING_PRESENTATION' | 'PRESENTED' | 'DISMISSED';
  scoringDetails: JobScoringDetails;
}

export type PipelineStage = 'inbox' | 'applied' | 'interviewing' | 'offered' | 'archived';

export interface TrackedJobApplication extends DiscoveredJobListing {
  stage: PipelineStage;
  isUnread?: boolean;
  notes?: string;
  appliedDate?: string;
  interviews?: Array<{
    id: string;
    name: string;
    scheduledAt: string;
    status: 'scheduled' | 'completed' | 'cancelled';
  }>;
  lastUpdated: string;
}
```

---

## 2. State Transitions & Pipeline Lifecycle

```mermaid
stateDiagram-v2
    [*] --> Ingestion : Autonomous Discovery Sweep
    Ingestion --> JevUnderwriting : Liveness Filter & Dealbreaker Gate Pass
    
    state JevUnderwriting {
        [*] --> System1_Decision : POST api.typesafe.ai/systemone
        System1_Decision --> Composite_Scoring : Defensibility + Competency Depth
        Composite_Scoring --> Match_Tiering : high_match | moderate_match | low_match
    }

    JevUnderwriting --> GeminiNarrative : Async Parallel Enrichment
    GeminiNarrative --> FirestorePersistence : user_profiles/{uid}/job_listings/{hash}
    
    state ArtemisUI {
        FirestorePersistence --> InboxView : PipelineStage = 'inbox'
        InboxView --> HighMatch : Filter Toggle (Default)
        InboxView --> NonMatch : Show All Toggle (Score < 60)
        InboxView --> Applied : Move Stage
        Applied --> Interviewing : Move Stage
        Interviewing --> Offered : Move Stage
        InboxView --> Archived : Archive / Dismiss
    }
```

---

## 3. UI Component Data Contracts (`src/client/types/jobs.ts`)

### 3.1 KanbanCard Props
```typescript
export interface KanbanCardProps {
  job: TrackedJobApplication;
  onClick: (job: TrackedJobApplication) => void;
  onMoveStage: (jobId: string, newStage: PipelineStage) => void;
  onDiscussWithAtlas?: (job: TrackedJobApplication) => void;
  onArchiveJob?: (job: TrackedJobApplication) => void;
}
```

### 3.2 Job Card Visual Tokens & Badges
- **Composite Score Badge**:
  - `score >= 80` (High Match): `bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300 border-emerald-200`
  - `score >= 60 && score < 80` (Moderate Match): `bg-blue-50 text-blue-700 dark:bg-blue-950/40 dark:text-blue-300 border-blue-200`
  - `score < 60` (Low / Non-Match): `bg-slate-100 text-slate-700 dark:bg-brand-surface-high dark:text-slate-300 border-slate-200`
- **Analogous Skill Match Badge**:
  - Rendered when `job.scoringDetails.jev?.gapType === 'terminology_or_tooling_only' || job.scoringDetails.jev?.defensibility === 'defensible_adjacent_hire'`.
  - Token: `bg-indigo-50 text-indigo-700 dark:bg-indigo-950/40 dark:text-indigo-300 border-indigo-200`
- **ATS Keyword Vulnerability Alert**:
  - Rendered when `(job.scoringDetails.jev?.atsKeywordVulnerability ?? 0) >= 0.60`.
  - Token: `bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300 border-amber-200`
