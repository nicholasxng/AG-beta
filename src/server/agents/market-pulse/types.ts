import { z } from 'zod';

// ============================================================================
// 1. Enums and Shared Primitives
// ============================================================================

export const SourceTierSchema = z.enum(['primary', 'industry_press', 'community']);
export type SourceTier = z.infer<typeof SourceTierSchema>;

export const SignalConfidenceSchema = z.enum(['high', 'medium', 'unverified']);
export type SignalConfidence = z.infer<typeof SignalConfidenceSchema>;

export const SignalLifecycleStatusSchema = z.enum(['active', 'dismissed', 'saved_to_prep']);
export type SignalLifecycleStatus = z.infer<typeof SignalLifecycleStatusSchema>;

export const MissionStatusSchema = z.enum(['queued', 'in_progress', 'completed', 'failed']);
export type MissionStatus = z.infer<typeof MissionStatusSchema>;

export const DownstreamActionSchema = z.enum([
  'resume_edit',
  'talking_point_used',
  'application_decision',
  'search_brief_updated',
  'other',
]);
export type DownstreamAction = z.infer<typeof DownstreamActionSchema>;

// ============================================================================
// 2. Core Domain Schemas
// ============================================================================

/**
 * Discrete verified observation produced by Pheme's ambient sweeps
 */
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
  dismissalReason: z.string().optional(),
  dismissalNotes: z.string().optional(),
  savedToPrepAt: z.string().datetime().optional(),
  savedAt: z.string().datetime().optional(),
  dismissedAt: z.string().datetime().optional(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});
export type MarketSignal = z.infer<typeof MarketSignalSchema>;

/**
 * Asynchronous research inquiry commissioned through Atlas or dashboard
 */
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
  errorDiagnostics: z.record(z.string(), z.unknown()).optional(),
});
export type ResearchMission = z.infer<typeof ResearchMissionSchema>;

/**
 * 4-section structured playbook compiler components
 */
export const PlaybookSectionSchema = z.object({
  heading: z.string().min(1),
  summary: z.string().min(1),
  bulletPoints: z.array(z.string()),
});
export type PlaybookSection = z.infer<typeof PlaybookSectionSchema>;

export const DossierCitationSchema = z.object({
  title: z.string(),
  url: z.string().url(),
  tier: SourceTierSchema,
  snippet: z.string().optional(),
});
export type DossierCitation = z.infer<typeof DossierCitationSchema>;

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
    standard: PlaybookSectionSchema,            // Baseline expectations & ubiquitous tooling
    modernEdge: PlaybookSectionSchema,          // High-signal differentiators
    traps: PlaybookSectionSchema,               // Dated habits, red flags, ATS filters
    positioningPlaybook: PlaybookSectionSchema, // Tactical interview answers & pitch angles
  }),
  citations: z.array(DossierCitationSchema),
  overallConfidence: SignalConfidenceSchema,
});
export type IntelligenceDossier = z.infer<typeof IntelligenceDossierSchema>;

/**
 * Distilled takeaways extracted from article URL or dropped text
 */
export const TakeawayItemSchema = z.object({
  insight: z.string().min(1),
  tacticalApplication: z.string().min(1),
  appliesToCompanies: z.array(z.string()).default([]),
  appliesToRoles: z.array(z.string()).default([]),
});
export type TakeawayItem = z.infer<typeof TakeawayItemSchema>;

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

// ============================================================================
// 3. Telemetry Schemas (SC-006 & SC-007)
// ============================================================================

export const CurationTelemetrySchema = z.object({
  candidateId: z.string().min(1),
  rollingWindowStartDate: z.string().datetime().optional(),
  totalSurfaced: z.number().int().nonnegative(),
  totalRetained: z.number().int().nonnegative(),
  totalSavedToPrep: z.number().int().nonnegative(),
  totalDismissed: z.number().int().nonnegative(),
  dismissalReasons: z.record(z.string(), z.number().int().nonnegative()).default({}), // e.g. { "irrelevant": 2, "already_known": 1 }
  precisionRatio: z.number().min(0).max(1), // (retained + savedToPrep) / totalSurfaced
  evaluatedCount: z.number().int().nonnegative().default(0),
  passedGateCount: z.number().int().nonnegative().default(0),
  lastSweepDate: z.string().datetime().optional().nullable(),
  updatedAt: z.string().datetime(),
});
export type CurationTelemetry = z.infer<typeof CurationTelemetrySchema>;
export type MarketTelemetry = CurationTelemetry;

export const TraceableActionItemSchema = z.object({
  actionType: DownstreamActionSchema,
  description: z.string(),
  recordedAt: z.string().datetime(),
});
export type TraceableActionItem = z.infer<typeof TraceableActionItemSchema>;

export const DossierFeedbackTelemetrySchema = z.object({
  dossierId: z.string().min(1),
  candidateId: z.string().min(1),
  usefulnessRating: z.number().int().min(1).max(5), // 1-5 scale
  feedbackNotes: z.string().optional(),
  traceableActions: z.array(TraceableActionItemSchema).default([]),
  recordedAt: z.string().datetime(),
});
export type DossierFeedbackTelemetry = z.infer<typeof DossierFeedbackTelemetrySchema>;

// ============================================================================
// 4. Atlas Context & Intent Classification Schemas
// ============================================================================

export const AtlasMarketContextSchema = z.object({
  briefingSummary: z.string().max(1500).optional(),
  reportAgeDays: z.number().nonnegative().optional(),
  isStale: z.boolean().default(false),
  activeDossierSnippet: z.object({
    topicOrEntity: z.string(),
    summary: z.string(),
    positioningTip: z.string(),
  }).optional(),
});
export type AtlasMarketContext = z.infer<typeof AtlasMarketContextSchema>;

export type ChatIntelligenceIntent =
  | { type: 'NONE' }
  | { type: 'DISTILL_URL'; url: string }
  | { type: 'DISTILL_TEXT'; excerpt: string }
  | { type: 'COMMISSION_MISSION'; prompt: string; targetTopicOrCompany?: string }
  | { type: 'DOSSIER_DRILLDOWN'; query: string };

// ============================================================================
// 5. Candidate Context Source Interfaces (FR-015)
// ============================================================================

export interface CandidateMarketContext {
  candidateId: string;
  candidateName?: string;
  targetCompanies: string[];
  curatedTopics: string[];
  primaryRole: string;
  seniorityLevel: string;
  currentEmployer: string | null;
  isSparse: boolean;
  sparseReason: string | null;
}
