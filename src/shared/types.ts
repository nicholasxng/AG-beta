import { z } from 'zod';

export interface Message {
  id: string;
  sender: 'coach' | 'user';
  text: string;
  timestamp: string;
  isTyping?: boolean;
  jobContext?: JobContextPayload;
  articleContext?: ArticleContextPayload;
}

export const TimelineItemZodSchema = z.object({
  id: z.string(),
  role: z.string(),
  company: z.string(),
  period: z.string(),
  aiNote: z.string().optional(),
  active: z.boolean().optional(),
  completed: z.boolean().optional(),
});

export interface TimelineItem {
  id: string;
  role: string;
  company: string;
  period: string;
  aiNote?: string;
  active?: boolean;
  completed?: boolean;
}

export const SearchBriefSignalZodSchema = z.union([
  z.string(),
  z.object({
    text: z.string(),
    provenance: z.enum(['ai', 'user']).default('user'),
    evidence: z.string().optional(),
  })
]).transform((val) => {
  if (typeof val === 'string') {
    return { text: val, provenance: 'user' as const };
  }
  return val as SearchBriefSignal;
});

export interface SearchBriefSignal {
  text: string;
  provenance: 'ai' | 'user';
  evidence?: string;
}

export const SearchBriefScalarZodSchema = z.union([
  z.string(),
  z.object({
    value: z.string(),
    provenance: z.enum(['ai', 'user']).default('user'),
    evidence: z.string().optional(),
    updatedAt: z.string().optional(),
  })
]).transform((val) => {
  if (typeof val === 'string') {
    return { value: val, provenance: 'user' as const };
  }
  return val as SearchBriefScalar;
});

export interface SearchBriefScalar {
  value: string;
  provenance: 'ai' | 'user';
  evidence?: string;
  updatedAt?: string;
}

export const SearchBriefOverviewZodSchema = z.union([
  z.string(),
  z.object({
    text: z.string(),
    provenance: z.enum(['ai', 'user']).default('user'),
    evidence: z.string().optional(),
    updatedAt: z.string().optional(),
  })
]).transform((val) => {
  if (typeof val === 'string') {
    return { text: val, provenance: 'user' as const };
  }
  return val as { text: string; provenance: 'ai' | 'user'; evidence?: string; updatedAt?: string };
});

export const SearchBriefNarrativeZodSchema = z.object({
  text: z.string(),
  provenance: z.enum(['ai', 'user']).default('ai'),
  sourceHash: z.string().optional(),
  updatedAt: z.string().optional(),
});

export interface SearchBriefNarrative {
  text: string;
  provenance: 'ai' | 'user';
  sourceHash?: string;
  updatedAt?: string;
}

export const SEARCH_BRIEF_DESCRIPTOR = {
  targetSectors: { array: ['ideal', 'openTo', 'exclusions'], scalar: [] },
  targetCompanies: { array: ['similarTo', 'wouldLike', 'exclusions'], scalar: ['companyStage'] },
  targetJobs: { array: ['exampleRoleTitles', 'exclusions'], scalar: ['levelFloor'] },
  location: { array: ['mustHave', 'wouldLike', 'exclusions'], scalar: [] },
  compensation: { array: ['expected'], scalar: ['minimum'] },
  skillsAndTools: { array: ['wantsToWorkWith', 'exclusions'], scalar: [] },
  fitCalibration: { array: ['excellent', 'good', 'borderline', 'notAFit'], scalar: [] },
} as const;

export type SearchBriefSection = keyof typeof SEARCH_BRIEF_DESCRIPTOR;

export const SearchBriefZodSchema = z.object({
  schemaVersion: z.literal(2).default(2),
  overview: SearchBriefOverviewZodSchema.default({ text: '', provenance: 'user' }),
  targetSectors: z.object({
    narrative: SearchBriefNarrativeZodSchema.optional(),
    ideal: z.array(SearchBriefSignalZodSchema).default([]),
    openTo: z.array(SearchBriefSignalZodSchema).default([]),
    exclusions: z.array(SearchBriefSignalZodSchema).default([]),
  }).default({ ideal: [], openTo: [], exclusions: [] }),
  targetCompanies: z.object({
    narrative: SearchBriefNarrativeZodSchema.optional(),
    similarTo: z.array(SearchBriefSignalZodSchema).default([]),
    wouldLike: z.array(SearchBriefSignalZodSchema).default([]),
    exclusions: z.array(SearchBriefSignalZodSchema).default([]),
    companyStage: SearchBriefScalarZodSchema.default({ value: '', provenance: 'user' }),
  }).default({
    similarTo: [],
    wouldLike: [],
    exclusions: [],
    companyStage: { value: '', provenance: 'user' },
  }),
  targetJobs: z.object({
    narrative: SearchBriefNarrativeZodSchema.optional(),
    exampleRoleTitles: z.array(SearchBriefSignalZodSchema).default([]),
    levelFloor: SearchBriefScalarZodSchema.default({ value: '', provenance: 'user' }),
    exclusions: z.array(SearchBriefSignalZodSchema).default([]),
  }).default({ exampleRoleTitles: [], levelFloor: { value: '', provenance: 'user' }, exclusions: [] }),
  location: z.object({
    narrative: SearchBriefNarrativeZodSchema.optional(),
    mustHave: z.array(SearchBriefSignalZodSchema).default([]),
    wouldLike: z.array(SearchBriefSignalZodSchema).default([]),
    exclusions: z.array(SearchBriefSignalZodSchema).default([]),
  }).default({ mustHave: [], wouldLike: [], exclusions: [] }),
  compensation: z.object({
    narrative: SearchBriefNarrativeZodSchema.optional(),
    minimum: SearchBriefScalarZodSchema.default({ value: '', provenance: 'user' }),
    expected: z.array(SearchBriefSignalZodSchema).default([]),
  }).default({ minimum: { value: '', provenance: 'user' }, expected: [] }),
  skillsAndTools: z.object({
    narrative: SearchBriefNarrativeZodSchema.optional(),
    wantsToWorkWith: z.array(SearchBriefSignalZodSchema).default([]),
    exclusions: z.array(SearchBriefSignalZodSchema).default([]),
  }).default({ wantsToWorkWith: [], exclusions: [] }),
  fitCalibration: z.object({
    excellent: z.array(SearchBriefSignalZodSchema).default([]),
    good: z.array(SearchBriefSignalZodSchema).default([]),
    borderline: z.array(SearchBriefSignalZodSchema).default([]),
    notAFit: z.array(SearchBriefSignalZodSchema).default([]),
  }).default({ excellent: [], good: [], borderline: [], notAFit: [] }),
});

export interface SearchBrief {
  schemaVersion: 2;
  overview?: { text: string; provenance: 'ai' | 'user'; evidence?: string; updatedAt?: string };
  targetSectors: { narrative?: SearchBriefNarrative; ideal: SearchBriefSignal[]; openTo: SearchBriefSignal[]; exclusions: SearchBriefSignal[] };
  targetCompanies: { narrative?: SearchBriefNarrative; similarTo: SearchBriefSignal[]; wouldLike: SearchBriefSignal[]; exclusions: SearchBriefSignal[]; companyStage?: SearchBriefScalar };
  targetJobs: { narrative?: SearchBriefNarrative; exampleRoleTitles: SearchBriefSignal[]; levelFloor?: SearchBriefScalar; exclusions: SearchBriefSignal[] };
  location: { narrative?: SearchBriefNarrative; mustHave: SearchBriefSignal[]; wouldLike: SearchBriefSignal[]; exclusions: SearchBriefSignal[] };
  compensation: { narrative?: SearchBriefNarrative; minimum?: SearchBriefScalar; expected: SearchBriefSignal[] };
  skillsAndTools: { narrative?: SearchBriefNarrative; wantsToWorkWith: SearchBriefSignal[]; exclusions: SearchBriefSignal[] };
  fitCalibration: { excellent: SearchBriefSignal[]; good: SearchBriefSignal[]; borderline: SearchBriefSignal[]; notAFit: SearchBriefSignal[] };
}

export const SearchBriefRemovedZodSchema = z.object({
  category: z.string(),
  subCategory: z.string(),
  text: z.string(),
});

export interface SearchBriefTombstone {
  category: string;
  subCategory: string;
  text: string;
}

export const ProfileZodSchema = z.object({
  id: z.string().optional(),
  name: z.string().optional(),
  extractedSummary: z.string().optional(),
  skills: z.array(z.string()).default([]),
  experience: z.union([z.string(), z.array(TimelineItemZodSchema)]).default([]),
  readinessScore: z.number().optional(),
  searchBrief: SearchBriefZodSchema.optional(),
  searchBriefRemoved: z.array(SearchBriefRemovedZodSchema).default([]).optional(),
  deferredTopics: z.array(z.string()).default([]).optional(),
  intangibles: z.string().optional(),
  motivations: z.string().optional(),
  nextRole: z.string().optional(),
  status: z.enum(['PENDING', 'VERIFYING', 'COMPLETE']).optional(),
});

export const SearchBriefDeltaZodSchema = z.object({
  type: z.enum(['add', 'remove', 'set']),
  category: z.string(),
  subCategory: z.string(),
  text: z.string(),
  evidenceQuote: z.string().optional(),
  provenance: z.enum(['ai', 'user']).default('user'),
});

export interface Profile {
  id?: string;
  name: string;
  extractedSummary: string;
  skills: string[];
  experience: TimelineItem[];
  readinessScore: number;
  searchBrief?: SearchBrief;
  searchBriefRemoved?: SearchBriefTombstone[];
  deferredTopics?: string[];
  intangibles?: string;
  motivations?: string;
  nextRole?: string;
  status?: 'PENDING' | 'VERIFYING' | 'COMPLETE';
}

export interface UserProfile {
  id?: string;
  name?: string;
  extractedSummary?: string;
  skills?: string[];
  experience?: string | TimelineItem[];
  readinessScore?: number;
  searchBrief?: SearchBrief;
  searchBriefRemoved?: SearchBriefTombstone[];
  deferredTopics?: string[];
  intangibles?: string;
  motivations?: string;
  nextRole?: string;
  status?: 'PENDING' | 'VERIFYING' | 'COMPLETE';
}

export interface ResumeData {
  role: string;
  company: string;
  period: string;
  bullets: string[];
}

export type Step = 'setup' | 'assessment' | 'resume' | 'application';

export interface Job {
  title: string;
  company?: string;
  url?: string;
  description?: string;
  [key: string]: any;
}

export interface Assessment {
  score: number;
  explanation: string;
  [key: string]: any;
}

export interface ApplicationMapping {
  [key: string]: any;
}

// ---------------------------------------------------------------------------
// Shift-Left Application Simulation & Job Listing Schemas (AGY-231 / AGY-232)
// ---------------------------------------------------------------------------

export const PresentationStatusSchema = z.enum([
  'PENDING_PRESENTATION',
  'PRESENTED',
  'DISMISSED',
  'APPLIED',
]);
export type PresentationStatus = z.infer<typeof PresentationStatusSchema>;

/**
 * Maps to spec conceptual LifecycleState:
 * PENDING    -> PENDING_PRESENTATION
 * PRESENTED  -> PRESENTED
 * DISMISSED  -> DISMISSED
 * APPLIED    -> APPLIED
 */
export type LifecycleState = PresentationStatus;

export const SimulationEvaluationModeSchema = z.enum([
  'full_jev',
  'partial_thin_jd',
  'provisional_no_resume',
  'heuristic_fallback',
]);
export type SimulationEvaluationMode = z.infer<typeof SimulationEvaluationModeSchema>;

export const SimulationVerdictSchema = z.enum([
  'direct_match',
  'adjacent_match',
  'stretch',
  'mismatch',
]);
export type SimulationVerdict = z.infer<typeof SimulationVerdictSchema>;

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
  substantiveScore: z.number().min(0).max(100),
  functionalDepthLevel: z.union([
    z.literal(0),
    z.literal(1),
    z.literal(2),
    z.literal(3),
    z.literal(4),
  ]).optional(),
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

export const SimulationProgressSchema = z.object({
  completedPunchlistIds: z.array(z.string()),
  updatedAt: z.string(),
});
export type SimulationProgress = z.infer<typeof SimulationProgressSchema>;

/**
 * @deprecated Legacy 5-dimension scoring schema retained until T039 cleanup.
 */
export const DimensionScoreSchema = z.object({
  score: z.number().min(0).max(20),
  weightUsed: z.number().min(0).max(20),
  rationale: z.string(),
  evidenceFieldRefs: z.array(z.string()),
});

export type DimensionScore = z.infer<typeof DimensionScoreSchema>;

/**
 * @deprecated Legacy renormalization entry retained until T039 cleanup.
 */
export const RenormalizationEntrySchema = z.object({
  dimension: z.string(),
  reason: z.enum(['MISSING_SALARY', 'MISSING_RESUME', 'MISSING_MEMORIES', 'UNSCOREABLE']),
  priorSumWeight: z.number(),
  newSumWeight: z.number(),
});

export type RenormalizationEntry = z.infer<typeof RenormalizationEntrySchema>;

export const SeniorityLevelSchema = z.enum([
  'senior',
  'staff',
  'principal',
  'lead',
  'junior',
  'mid',
  'unspecified',
]);

export type SeniorityLevel = z.infer<typeof SeniorityLevelSchema>;

export const BackgroundFitSchema = z.object({
  strengths: z.array(z.string()),
  gaps: z.array(z.string()),
});
export type BackgroundFit = z.infer<typeof BackgroundFitSchema>;

export const CompanyMarketContextSchema = z.object({
  category: z.string().optional(),
  fundingContext: z.string().optional(),
  hiringSignal: z.string().optional(),
});
export type CompanyMarketContext = z.infer<typeof CompanyMarketContextSchema>;

/**
 * @deprecated Legacy scoring details schema retained as optional during Phases 2-7 migration until T039.
 */
export const LegacyScoringDetailsSchema = z.object({
  compositeScore: z.number().min(0).max(100),
  rawSumScore: z.number(),
  rawSumWeight: z.number(),
  dimensions: z.object({
    roleAlignment: DimensionScoreSchema,
    technicalCompetencies: DimensionScoreSchema,
    locationArrangement: DimensionScoreSchema,
    compensationFit: DimensionScoreSchema,
    culturalFit: DimensionScoreSchema,
  }),
  dealbreakerVectorApplied: z.array(z.string()).default([]),
  isQualified: z.boolean(),
  renormalizationLog: z.array(RenormalizationEntrySchema),
  backgroundFit: BackgroundFitSchema.optional(),
});
export type LegacyScoringDetails = z.infer<typeof LegacyScoringDetailsSchema>;

export const DiscoveredJobListingSchema = z.object({
  identityHash: z.string(),
  candidateId: z.string(),
  title: z.string(),
  normalizedTitle: z.string(),
  company: z.string(),
  location: z.object({
    city: z.string().optional(),
    state: z.string().optional(),
    country: z.string().optional(),
    isRemote: z.boolean(),
    arrangement: z.enum(['remote', 'hybrid', 'onsite']).optional(),
  }),
  level: SeniorityLevelSchema,
  applicationUrl: z.string().url(),
  canonicalUrl: z.string().url().optional(),
  reqId: z.string().optional(),
  source: z.object({
    type: z.enum(['DIRECT_ATS', 'SEARCH_GROUNDED', 'EXA', 'NEURAL_SEARCH']),
    atsProvider: z.enum(['greenhouse', 'lever', 'ashby']).optional(),
    sourcePlatform: z.string().optional(),
  }),
  publishedAt: z.string().nullable().optional(),
  sourceModifiedAt: z.string().nullable().optional(),
  retrievedAt: z.string(),
  verifiedAt: z.string(),
  needsVerification: z.boolean().optional(),
  descriptionText: z.string(),
  companyMarketContext: CompanyMarketContextSchema.optional(),
  advisorTake: z.array(z.string()).optional(),
  publishedSalary: z.object({
    raw: z.string().optional(),
    min: z.number().optional(),
    max: z.number().optional(),
    currency: z.string().optional(),
    period: z.enum(['year', 'month', 'hour']).optional(),
  }).optional(),
  presentationStatus: PresentationStatusSchema,
  // Shift-Left Application Simulation (authoritative payload replacing legacy scoringDetails)
  simulation: ApplicationSimulationSchema.optional(),
  simulationProgress: SimulationProgressSchema.optional(),
});

export type DiscoveredJobListing = z.infer<typeof DiscoveredJobListingSchema>;

// ============================================================================
// Tracked Job Application & Pipeline Schemas (AGY-158 / AGY-165 / AGY-231)
// ============================================================================

export const PipelineStageSchema = z.enum([
  'inbox',
  'saved',
  'applied',
  'interviewing',
  'offer',
  'archived',
]);
export type PipelineStage = z.infer<typeof PipelineStageSchema>;

export const InterviewRoundSchema = z.object({
  id: z.string(),
  name: z.string(),
  date: z.string().optional(),
  interviewerName: z.string().optional(),
  status: z.enum(['scheduled', 'completed', 'cancelled', 'pending']),
  notes: z.string().optional(),
});
export type InterviewRound = z.infer<typeof InterviewRoundSchema>;

export const ApplicationChecklistItemSchema = z.object({
  id: z.string(),
  task: z.string(),
  completed: z.boolean(),
});
export type ApplicationChecklistItem = z.infer<typeof ApplicationChecklistItemSchema>;

export const ArchiveReasonChipSchema = z.enum([
  'location',
  'comp',
  'tech',
  'company',
  'level',
  'closed',
  'culture',
]);
export type ArchiveReasonChip = z.infer<typeof ArchiveReasonChipSchema>;

export const ArchiveFeedbackSchema = z.object({
  reasonChips: z.array(ArchiveReasonChipSchema),
  note: z.string().optional(),
  updateMemory: z.boolean().default(true),
  permanentDelete: z.boolean().default(false),
});
export type ArchiveFeedback = z.infer<typeof ArchiveFeedbackSchema>;

export const JobContextPayloadSchema = z.object({
  identityHash: z.string().max(256),
  title: z.string().max(256),
  company: z.string().max(256),
  location: z.union([
    z.string().max(256),
    z.object({
      city: z.string().max(128).optional(),
      state: z.string().max(128).optional(),
      country: z.string().max(128).optional(),
      isRemote: z.boolean().optional(),
      arrangement: z.enum(['remote', 'hybrid', 'onsite']).optional(),
    }).transform((loc) => {
      const parts = [loc.city, loc.state, loc.country].filter(Boolean);
      const base = parts.join(', ');
      if (loc.isRemote) return base ? `${base} (Remote)` : 'Remote';
      if (loc.arrangement) return base ? `${base} (${loc.arrangement})` : loc.arrangement;
      return base || undefined;
    }),
  ]).optional(),
  salaryBand: z.string().max(128).optional(),
  compositeScore: z.number().optional(),
  keyRequirements: z.array(z.string().max(500)).max(20).optional(),
  keyRationales: z.array(z.string().max(500)).max(20).optional(),
  backgroundFit: BackgroundFitSchema.optional(),
  descriptionSnippet: z.string().max(2000).optional(),
  simulation: ApplicationSimulationSchema.optional(),
  evaluationMode: SimulationEvaluationModeSchema.optional(),
  needsResimulation: z.boolean().optional(),
});
export type JobContextPayload = z.infer<typeof JobContextPayloadSchema>;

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
  backgroundFit: BackgroundFitSchema.optional(),
  needsResimulation: z.boolean().optional(),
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
  backgroundFit: BackgroundFitSchema.optional(),
  simulation: ApplicationSimulationSchema.optional(),
  simulationProgress: SimulationProgressSchema.optional(),
});
export type TrackedJobApplicationPatch = z.infer<typeof TrackedJobApplicationPatchSchema>;

// ============================================================================
// Conversational Daily News Digest Schemas (AGY-413)
// ============================================================================

export const ArticleContextPayloadSchema = z.object({
  articleId: z.string().min(1),
  editionId: z.string().min(1),
  headline: z.string().min(1),
  url: z.string().url(),
  source: z.string().min(1),
  publishedDate: z.string().nullable().optional(),
  excerpt: z.string().min(1).max(3000),
  whyPicked: z.string().min(1).max(320),
});
export type ArticleContextPayload = z.infer<typeof ArticleContextPayloadSchema>;

export const DigestArticleItemSchema = z.object({
  id: z.string().min(1),
  editionId: z.string().min(1),
  headline: z.string().min(1),
  url: z.string().url(),
  canonicalUrl: z.string().url(),
  source: z.string().min(1),
  publishedDate: z.string().nullable(),
  excerpt: z.string().min(1).max(3000),
  whyPicked: z.string().min(1).max(320),
  surfacedAt: z.string().datetime(),
});
export type DigestArticleItem = z.infer<typeof DigestArticleItemSchema>;

export const DigestFeedResponseSchema = z.object({
  status: z.enum(['ready', 'needs_clarification']),
  focusSummary: z.string().max(240).nullable(),
  latestGeneratedAt: z.string().datetime().nullable(),
  clarifyQuestion: z.string().optional(),
  clarifyReason: z.string().optional(),
  articles: z.array(DigestArticleItemSchema),
  hasMore: z.boolean(),
  nextCursor: z.string().nullable(),
  refreshWarning: z.string().nullable().default(null),
});
export type DigestFeedResponse = z.infer<typeof DigestFeedResponseSchema>;


