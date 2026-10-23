# Data Model: AGY-231 — Shift-Left Application Simulator & Job Matching

**Feature**: `AGY-231-shift-left-application-simulator`  
**Branch**: `AGY-232-jev-resume-matching`  
**JIRA Epic**: [`AGY-231`](https://nicholas-ng.atlassian.net/browse/AGY-231)  
**Date**: 2026-10-14  
**Status**: Ready for Implementation

This document defines the entities, TypeScript types, Zod schemas, and persistence models supporting the Shift-Left Application Simulator, TypeSafe AI Jev screening, Gemini 3.8 Flash tailoring, and the redesigned Artemis Kanban cards and Drawer.

---

## 1. Core Entities & TypeScript Schemas

### 1.1 Simulation Primitives & Enums (`src/shared/types.ts`)

```typescript
import { z } from 'zod';

export type PresentationStatus =
  | 'PENDING_PRESENTATION'
  | 'PRESENTED'
  | 'DISMISSED'
  | 'APPLIED';

export const PresentationStatusSchema = z.enum([
  'PENDING_PRESENTATION',
  'PRESENTED',
  'DISMISSED',
  'APPLIED',
]);

/**
 * Maps to spec conceptual LifecycleState:
 * PENDING    -> PENDING_PRESENTATION
 * PRESENTED  -> PRESENTED
 * DISMISSED  -> DISMISSED
 * APPLIED    -> APPLIED
 */
export type LifecycleState = PresentationStatus;

export type SimulationEvaluationMode =
  | 'full_jev'
  | 'partial_thin_jd'
  | 'provisional_no_resume'
  | 'heuristic_fallback';

export const SimulationEvaluationModeSchema = z.enum([
  'full_jev',
  'partial_thin_jd',
  'provisional_no_resume',
  'heuristic_fallback',
]);

export type SimulationVerdict =
  | 'direct_match'
  | 'adjacent_match'
  | 'stretch'
  | 'mismatch';

export const SimulationVerdictSchema = z.enum([
  'direct_match',
  'adjacent_match',
  'stretch',
  'mismatch',
]);
```

### 1.2 Application Simulation Entity (`ApplicationSimulation`)

```typescript
export const TailoringPunchlistItemSchema = z.object({
  id: z.string(),
  stepNumber: z.number().int().min(1),
  title: z.string(),
  description: z.string(),
  suggestedContent: z.string().optional(),
});
export type TailoringPunchlistItem = z.infer<typeof TailoringPunchlistItemSchema>;

export const ApplicationSimulationSchema = z.object({
  jobId: z.string(),
  verdict: SimulationVerdictSchema,
  evaluationMode: SimulationEvaluationModeSchema,
  needsResimulation: z.boolean(),
  substantiveScore: z.number().min(0).max(100), // 0-100 composite
  functionalDepthLevel: z.union([
    z.literal(0),
    z.literal(1),
    z.literal(2),
    z.literal(3),
    z.literal(4),
  ]),
  verdictRationale: z.string(),
  boardPlacementReason: z.string(),
  dimensionalBreakdown: z.object({
    roleAlignmentPoints: z.number().min(0).max(50),
    functionalDepthPoints: z.number().min(0).max(50),
    locationStatus: z.enum(['pass', 'fail', 'neutral']),
    compensationStatus: z.enum(['pass', 'fail', 'neutral']),
  }),
  atsScreenDiagnosis: z.object({
    isVulnerable: z.boolean(),
    missingKeywords: z.array(z.string()),
    analogousBridges: z.array(z.string()).optional(),
    guidance: z.string(),
  }),
  tailoringPunchlist: z.array(TailoringPunchlistItemSchema),
  cvVersionHash: z.string().optional(),
  simulatedAt: z.string(),
  simulationVersion: z.string(),
});
export type ApplicationSimulation = z.infer<typeof ApplicationSimulationSchema>;
```

### 1.3 Discovered Job Listing (`DiscoveredJobListing`)

Canonical document stored under `user_profiles/{uid}/job_listings/{identityHash}`:

```typescript
export const SimulationProgressSchema = z.object({
  completedPunchlistIds: z.array(z.string()),
  updatedAt: z.string(),
});
export type SimulationProgress = z.infer<typeof SimulationProgressSchema>;

export const DiscoveredJobListingSchema = z.object({
  identityHash: z.string(),
  candidateId: z.string(),
  company: z.string(),
  title: z.string(),
  normalizedTitle: z.string(),
  level: z.string(),
  applicationUrl: z.string().url(),
  canonicalUrl: z.string().url().optional(),
  reqId: z.string().optional(),
  source: z.object({
    type: z.enum(['DIRECT_ATS', 'SEARCH_GROUNDED', 'EXA']),
    atsProvider: z.enum(['greenhouse', 'lever', 'ashby']).optional(),
    sourcePlatform: z.string().optional(),
  }),
  location: z.object({
    city: z.string().optional(),
    state: z.string().optional(),
    country: z.string().optional(),
    isRemote: z.boolean(),
    arrangement: z.enum(['remote', 'hybrid', 'onsite']).optional(),
  }),
  publishedSalary: z.object({
    raw: z.string().optional(),
    min: z.number().optional(),
    max: z.number().optional(),
    currency: z.string().optional(),
    period: z.enum(['year', 'month', 'hour']).optional(),
  }).optional(),
  publishedAt: z.string().nullable().optional(),
  sourceModifiedAt: z.string().nullable().optional(),
  retrievedAt: z.string(),
  verifiedAt: z.string(),
  descriptionText: z.string(),
  presentationStatus: PresentationStatusSchema,

  // Shift-Left Application Simulation (authoritative payload replacing legacy scoringDetails)
  simulation: ApplicationSimulationSchema,
  simulationProgress: SimulationProgressSchema.optional(),
});
export type DiscoveredJobListing = z.infer<typeof DiscoveredJobListingSchema>;
```

### 1.4 Tracked Job Application & Chat Handoff (`TrackedJobApplication`, `JobContextPayload`)

```typescript
export const PipelineStageSchema = z.enum([
  'inbox',
  'saved',
  'applied',
  'interviewing',
  'offer',
  'archived',
]);
export type PipelineStage = z.infer<typeof PipelineStageSchema>;

export const TrackedJobApplicationSchema = DiscoveredJobListingSchema.extend({
  stage: PipelineStageSchema.default('inbox'),
  appliedDate: z.string().optional(),
  targetSalary: z.string().optional(),
  userNotes: z.string().optional(),
  interviews: z.array(InterviewRoundSchema).optional(),
  checklist: z.array(ApplicationChecklistItemSchema).optional(),
  contactName: z.string().optional(),
  contactRole: z.string().optional(),
  lastUpdated: z.string().optional(),
  isUnread: z.boolean().optional(),
});
export type TrackedJobApplication = z.infer<typeof TrackedJobApplicationSchema>;

export const TrackedJobApplicationPatchSchema = z.object({
  stage: PipelineStageSchema.optional(),
  presentationStatus: PresentationStatusSchema.optional(),
  appliedDate: z.string().optional(),
  targetSalary: z.string().optional(),
  userNotes: z.string().optional(),
  interviews: z.array(InterviewRoundSchema).optional(),
  checklist: z.array(ApplicationChecklistItemSchema).optional(),
  contactName: z.string().optional(),
  contactRole: z.string().optional(),
  isUnread: z.boolean().optional(),
  simulationProgress: SimulationProgressSchema.optional(),
});
export type TrackedJobApplicationPatch = z.infer<typeof TrackedJobApplicationPatchSchema>;

export const JobContextPayloadSchema = z.object({
  identityHash: z.string().max(256),
  title: z.string().max(256),
  company: z.string().max(256),
  location: z.string().max(256).optional(),
  salaryBand: z.string().max(128).optional(),
  descriptionSnippet: z.string().max(2000).optional(),
  simulation: ApplicationSimulationSchema.optional(),
});
export type JobContextPayload = z.infer<typeof JobContextPayloadSchema>;
```

---

## 2. State Transitions & Pipeline Lifecycle

```mermaid
stateDiagram-v2
    [*] --> Ingestion : Farming Discovery Sweep (Direct ATS, Google Search Grounding, Exa)
    Ingestion --> HygieneGate : 30-Day Freshness + Soft-404 Link Reachability (<3000ms)
    HygieneGate --> CanonicalDedup : Cross-Lifecycle Deduplication (identityHash)
    CanonicalDedup --> DealbreakerGate : Zero-LLM Deterministic Pre-Filter
    
    state ShiftLeftSimulator {
        [*] --> System1_Jev : Jev Screening (<150ms p50 / <300ms p95, <1500ms timeout)
        System1_Jev --> VerdictCheck : Defensibility (0-50) + Depth (0-50) = Substantive Score (0-100)
        
        VerdictCheck --> Qualifying : direct_match (>=75) | adjacent_match (>=60) | stretch (>=45, depth >=2)
        VerdictCheck --> Mismatch : mismatch (indefensible_mismatch or score <45)
        
        Qualifying --> System2_Tailor : Gemini 3.8 Flash (maxConcurrency 5, <3000ms p95)
        System2_Tailor --> SimulationReady : Tailoring Punchlist + Empathetic Rationale
        
        Mismatch --> MismatchReady : Skip System 2 (tailoringPunchlist = [], Deterministic Reason)
    }
    
    DealbreakerGate --> ShiftLeftSimulator : Surviving Listings
    SimulationReady --> FirestorePersistence : Store simulation + simulationProgress
    MismatchReady --> FirestorePersistence : Store simulation (tailoringPunchlist = [])
    
    state ArtemisKanban {
        FirestorePersistence --> KanbanBoard : Render Verdict Pill (Direct, Adjacent, Stretch, Mismatch)
        KanbanBoard --> DrawerOpen : Click Card (<100ms render)
        
        state ApplicationSimulatorDrawer {
            [*] --> StepperStage1 : 1. Hygiene & Dealbreakers
            StepperStage1 --> StepperStage2 : 2. Role & Depth Scoring
            StepperStage2 --> StepperStage3 : 3. ATS Keyword Screen
            StepperStage3 --> StepperStage4 : 4. Tailoring Punchlist
            
            StepperStage4 --> ToggleItem : Check / Uncheck Card
            ToggleItem --> PartialUpdate : PATCH completedPunchlistIds
            
            StepperStage4 --> Resimulate : Re-simulate with updated CV
            Resimulate --> StepperStage1 : Live Stepper Animation + Reset Progress
        }
        
        DrawerOpen --> ChatHandoff : '✨ Discuss with Atlas in Chat'
        ChatHandoff --> LangGraphAgent : Launch HITL Workflow with Job + Simulation Context
    }
```

---

## 3. UI Component Contracts & Token Mappings

### 3.1 KanbanCard Props (`src/client/components/jobs/KanbanCard.tsx`)

```typescript
export interface KanbanCardProps {
  job: TrackedJobApplication;
  onClick: (job: TrackedJobApplication) => void;
  onMoveStage: (jobId: string, newStage: PipelineStage) => void;
  onDiscussWithAtlas?: (job: TrackedJobApplication) => void;
  onArchiveJob?: (job: TrackedJobApplication) => void;
}
```

### 3.2 ApplicationSimulatorDrawer Props (`src/client/components/jobs/ApplicationSimulatorDrawer.tsx`)

```typescript
export interface ApplicationSimulatorDrawerProps {
  job: TrackedJobApplication | null;
  onClose: () => void;
  onUpdateJob: (updated: TrackedJobApplication) => Promise<void> | void;
  onTogglePunchlistItem: (
    identityHash: string,
    punchlistId: string,
    completed: boolean,
  ) => Promise<void>;
  onResimulateJob: (identityHash: string) => Promise<TrackedJobApplication>;
  onDiscussWithAtlas: (job: TrackedJobApplication) => void;
  onArchiveJob: (job: TrackedJobApplication) => void;
  onUploadResumeClick?: () => void;
}
```

### 3.3 Verdict Pill Visual Styling (`DESIGN.md` Tokens)

- **`direct_match`**:
  - Badge: `bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800`
  - Text: `Direct Match`
- **`adjacent_match`**:
  - Badge: `bg-blue-50 text-blue-700 dark:bg-blue-950/40 dark:text-blue-300 border border-blue-200 dark:border-blue-800`
  - Text: `Adjacent`
- **`stretch`**:
  - Badge: `bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300 border border-amber-200 dark:border-amber-800`
  - Text: `Stretch`
- **`mismatch`**:
  - Badge: `bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300 border border-slate-200 dark:border-slate-700`
  - Text: `Mismatch`
