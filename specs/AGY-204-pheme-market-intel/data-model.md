# Phase 1 Data Model: Pheme Entities & Schemas

**Feature**: `AGY-204` (`010-pheme-market-intel`)  
**Date**: 2026-09-03  
**Status**: Approved  

---

## 1. Domain Entities & Zod Validation Schemas

### 1.1 MarketSignal
A discrete, verified observation produced by Pheme's ambient sweeps (weekly target companies, monthly curated topics).

```typescript
import { z } from 'zod';

export const SourceTierSchema = z.enum(['primary', 'industry_press', 'community']);
export type SourceTier = z.infer<typeof SourceTierSchema>;

export const SignalConfidenceSchema = z.enum(['high', 'medium', 'unverified']);
export type SignalConfidence = z.infer<typeof SignalConfidenceSchema>;

export const SignalLifecycleStatusSchema = z.enum(['active', 'dismissed', 'saved_to_prep']);
export type SignalLifecycleStatus = z.infer<typeof SignalLifecycleStatusSchema>;

export const MarketSignalSchema = z.object({
  id: z.string().min(1),
  candidateId: z.string().min(1),
  statement: z.string().min(1),
  strategicImplication: z.string().min(1), // Concrete "So What?" for candidate
  targetEntity: z.string().min(1),         // Company name (e.g. "Stripe") or Topic (e.g. "FinOps")
  entityType: z.enum(['company', 'topic']),
  sourceUrl: z.string().url(),
  sourceTitle: z.string().min(1),
  sourceTier: SourceTierSchema,
  confidence: SignalConfidenceSchema,
  retrievedAt: z.string().datetime(),
  provenance: z.object({
    evaluatedCount: z.number().int().nonnegative(),
    passedGateCount: z.number().int().positive(),
  }),
  status: SignalLifecycleStatusSchema.default('active'),
  dismissalFeedback: z.string().optional(),
  savedToPrepAt: z.string().datetime().optional(),
  dismissedAt: z.string().datetime().optional(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});

export type MarketSignal = z.infer<typeof MarketSignalSchema>;
```

---

### 1.2 ResearchMission
An asynchronous research inquiry commissioned through Atlas or the dashboard.

```typescript
export const MissionStatusSchema = z.enum(['queued', 'in_progress', 'completed', 'failed']);
export type MissionStatus = z.infer<typeof MissionStatusSchema>;

export const ResearchMissionSchema = z.object({
  id: z.string().min(1),
  candidateId: z.string().min(1),
  rawPrompt: z.string().min(1),
  refinedObjective: z.string().min(1),
  status: MissionStatusSchema.default('queued'),
  progressState: z.string().optional(), // e.g., "Searching engineering blogs (2/3)..."
  dossierId: z.string().optional(),     // Foreign key to IntelligenceDossier
  requestedAt: z.string().datetime(),
  startedAt: z.string().datetime().optional(),
  completedAt: z.string().datetime().optional(),
  errorDiagnostics: z.record(z.unknown()).optional(),
});

export type ResearchMission = z.infer<typeof ResearchMissionSchema>;
```

---

### 1.3 IntelligenceDossier
The structured work product generated from a completed research mission.

```typescript
export const PlaybookSectionSchema = z.object({
  heading: z.string().min(1),
  summary: z.string().min(1),
  bulletPoints: z.array(z.string()),
});

export const IntelligenceDossierSchema = z.object({
  id: z.string().min(1),
  missionId: z.string().min(1),
  candidateId: z.string().min(1),
  topicOrEntity: z.string().min(1),
  generatedAt: z.string().datetime(),
  expiresAt: z.string().datetime(), // GeneratedAt + 30 days
  isStale: z.boolean().default(false),
  executiveSummary: z.string().max(1000),
  sections: z.object({
    standard: PlaybookSectionSchema,      // Baseline expectations & ubiquitous tooling
    modernEdge: PlaybookSectionSchema,    // High-signal differentiators
    traps: PlaybookSectionSchema,         // Dated habits, red flags, ATS filters
    positioningPlaybook: PlaybookSectionSchema, // Tactical interview answers & pitch angles
  }),
  citations: z.array(
    z.object({
      title: z.string(),
      url: z.string().url(),
      tier: SourceTierSchema,
      snippet: z.string().optional(),
    })
  ),
  overallConfidence: SignalConfidenceSchema,
});

export type IntelligenceDossier = z.infer<typeof IntelligenceDossierSchema>;
```

---

### 1.4 CustomArticleInsight
A distilled record extracted from an article URL or raw text snippet dropped into chat.

```typescript
export const TakeawayItemSchema = z.object({
  insight: z.string().min(1),
  tacticalApplication: z.string().min(1),
  appliesToCompanies: z.array(z.string()).default([]),
  appliesToRoles: z.array(z.string()).default([]),
});

export const CustomArticleInsightSchema = z.object({
  id: z.string().min(1),
  candidateId: z.string().min(1),
  sourceReference: z.string().min(1), // URL or "Plaintext Excerpt"
  sourceUrl: z.string().url().optional().nullable(),
  extractedTitle: z.string().min(1),
  takeaways: z.array(TakeawayItemSchema).min(2).max(5), // Strictly 2-5 takeaways without padding
  confidence: SignalConfidenceSchema,
  ingestedAt: z.string().datetime(),
});

export type CustomArticleInsight = z.infer<typeof CustomArticleInsightSchema>;
```

---

### 1.5 Telemetry Entities (SC-006 & SC-007)

```typescript
/**
 * Curation telemetry tracks gate precision over rolling 4-week window (SC-007).
 */
export const CurationTelemetrySchema = z.object({
  candidateId: z.string().min(1),
  rollingWindowStartDate: z.string().datetime(),
  totalSurfaced: z.number().int().nonnegative(),
  totalRetained: z.number().int().nonnegative(),
  totalSavedToPrep: z.number().int().nonnegative(),
  totalDismissed: z.number().int().nonnegative(),
  dismissalReasons: z.record(z.string(), z.number().int().nonnegative()).default({}), // e.g. { "irrelevant": 2, "already_knew": 1 }
  precisionRatio: z.number().min(0).max(1), // (retained + savedToPrep) / totalSurfaced
  evaluatedCount: z.number().int().nonnegative().default(0),
  passedGateCount: z.number().int().nonnegative().default(0),
  lastSweepDate: z.string().datetime().optional().nullable(),
  updatedAt: z.string().datetime(),
});

export type CurationTelemetry = z.infer<typeof CurationTelemetrySchema>;

/**
 * Dossier feedback telemetry tracks candidate ratings and downstream actions (SC-006).
 */
export const DownstreamActionSchema = z.enum([
  'resume_edit',
  'talking_point_used',
  'application_decision',
  'search_brief_updated',
  'other',
]);

export const DossierFeedbackTelemetrySchema = z.object({
  dossierId: z.string().min(1),
  candidateId: z.string().min(1),
  usefulnessRating: z.number().int().min(1).max(5), // 1-5 scale
  feedbackNotes: z.string().optional(),
  traceableActions: z.array(
    z.object({
      actionType: DownstreamActionSchema,
      description: z.string(),
      recordedAt: z.string().datetime(),
    })
  ).default([]),
  recordedAt: z.string().datetime(),
});

export type DossierFeedbackTelemetry = z.infer<typeof DossierFeedbackTelemetrySchema>;
```

---

## 2. Firestore Document Hierarchy

All data is stored under the authenticated candidate's root document to preserve strict tenant isolation and match existing app security rules:

```text
user_profiles/{candidateId}/
├── market_signals/{signalId}           # Ambient market signals (active, dismissed, saved_to_prep)
├── research_missions/{missionId}       # Asynchronous research tasks & execution state
├── intelligence_dossiers/{dossierId}   # Structured 4-section intelligence dossiers
├── custom_insights/{insightId}         # In-chat URL/snippet distillations
└── market_telemetry/                   # Aggregated metrics for SC-006 & SC-007
    ├── curation                        # Single doc: rolling precision metrics
    └── dossier_{dossierId}             # Per-dossier ratings & downstream actions (even 4-segment path)
```

---

## 3. Query Index Specifications

1. **Active Ambient Signals (Briefing Card Query)**:
   - Collection: `user_profiles/{candidateId}/market_signals`
   - Filter: `status == 'active'`
   - Order: `retrievedAt DESC`
   - Limit: 5
2. **Cross-Sweep Deduplication Query**:
   - Collection: `user_profiles/{candidateId}/market_signals`
   - Filter: `targetEntity == {company}`
   - Scope: Check for duplicate canonical source URLs within last 60 days
3. **Active/Pending Missions Query**:
   - Collection: `user_profiles/{candidateId}/research_missions`
   - Filter: `status IN ['queued', 'in_progress']`
   - Order: `requestedAt ASC`
