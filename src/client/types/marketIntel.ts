/**
 * Client domain models, API contracts, and UI configurations for Pheme Market Intelligence.
 */

export type SourceTier = 'primary' | 'industry_press' | 'community';

export type SignalConfidence = 'high' | 'medium' | 'unverified';

export type SignalLifecycleStatus = 'active' | 'dismissed' | 'saved_to_prep';

export type MissionStatus = 'queued' | 'in_progress' | 'completed' | 'failed';

export type DownstreamAction =
  | 'resume_edit'
  | 'talking_point_used'
  | 'application_decision'
  | 'search_brief_updated'
  | 'other';

export type DismissReasonChip = 'irrelevant' | 'outdated' | 'already_known' | 'other';

export interface MarketSignal {
  id: string;
  candidateId: string;
  statement: string;
  strategicImplication: string;
  targetEntity: string;
  entityType: 'company' | 'topic';
  sourceUrl: string;
  sourceTitle: string;
  sourceTier: SourceTier;
  confidence: SignalConfidence;
  retrievedAt: string;
  provenance: {
    evaluatedCount: number;
    passedGateCount: number;
  };
  status: SignalLifecycleStatus;
  dismissalFeedback?: string;
  savedToPrepAt?: string;
  dismissedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface PlaybookSection {
  heading: string;
  summary: string;
  bulletPoints: string[];
}

export interface DossierCitation {
  title: string;
  url: string;
  tier: SourceTier;
  snippet?: string;
}

export interface IntelligenceDossier {
  id: string;
  missionId: string;
  candidateId: string;
  topicOrEntity: string;
  generatedAt: string;
  expiresAt: string;
  isStale: boolean;
  executiveSummary: string;
  sections: {
    standard: PlaybookSection;
    modernEdge: PlaybookSection;
    traps: PlaybookSection;
    positioningPlaybook: PlaybookSection;
  };
  citations: DossierCitation[];
  overallConfidence: SignalConfidence;
}

export interface ResearchMission {
  id: string;
  candidateId: string;
  rawPrompt: string;
  refinedObjective: string;
  status: MissionStatus;
  progressState?: string;
  dossierId?: string;
  requestedAt: string;
  startedAt?: string;
  completedAt?: string;
  errorDiagnostics?: Record<string, unknown>;
}

export interface TakeawayItem {
  insight: string;
  tacticalApplication: string;
  appliesToCompanies: string[];
  appliesToRoles: string[];
}

export interface CustomArticleInsight {
  id: string;
  candidateId: string;
  sourceReference: string;
  sourceUrl?: string | null;
  extractedTitle: string;
  takeaways: TakeawayItem[];
  confidence: SignalConfidence;
  ingestedAt: string;
}

// ============================================================================
// API Request & Response Contracts
// ============================================================================

export interface BriefingApiResponse {
  signals: MarketSignal[];
  provenance: {
    lastSweepDate: string;
    evaluatedCount: number;
    passedGateCount: number;
    provenanceMessage: string;
  };
  isSparseProfile: boolean;
}

export interface DismissSignalPayload {
  reason: DismissReasonChip;
  notes?: string;
}

export interface DismissSignalResponse {
  success: boolean;
  signalId: string;
  status: 'dismissed';
}

export interface SaveToPrepResponse {
  success: boolean;
  signalId: string;
  status: 'saved_to_prep';
  savedToCompany: string;
}

export interface CommissionMissionPayload {
  prompt: string;
}

export interface CommissionMissionResponse {
  success: boolean;
  missionId: string;
  status: MissionStatus;
  acknowledgedMessage: string;
}

export interface MissionStatusResponse {
  missionId: string;
  status: MissionStatus;
  progressState?: string;
  completedAt?: string;
  dossier?: IntelligenceDossier;
  error?: string;
}

export interface DistillPayload {
  url?: string;
  textExcerpt?: string;
}

export interface DistillResponse {
  success: boolean;
  insightId: string;
  title: string;
  takeaways: TakeawayItem[];
  confidence: SignalConfidence;
}

export interface DossierFeedbackPayload {
  usefulnessRating: number;
  actionType: DownstreamAction;
  description: string;
}

export interface DossierFeedbackResponse {
  success: boolean;
  recordedAt: string;
}

// ============================================================================
// UI Presentation Mappings
// ============================================================================

export const SOURCE_TIER_CONFIG: Record<
  SourceTier,
  { label: string; badgeClass: string }
> = {
  primary: {
    label: 'Primary Source',
    badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  },
  industry_press: {
    label: 'Industry Press',
    badgeClass: 'bg-blue-50 text-blue-700 border-blue-200',
  },
  community: {
    label: 'Community Report',
    badgeClass: 'bg-amber-50 text-amber-700 border-amber-200',
  },
};

export const CONFIDENCE_CONFIG: Record<
  SignalConfidence,
  { label: string; badgeClass: string }
> = {
  high: {
    label: 'Verified',
    badgeClass: 'bg-emerald-100 text-emerald-800',
  },
  medium: {
    label: 'Corroborated',
    badgeClass: 'bg-amber-100 text-amber-800',
  },
  unverified: {
    label: 'Unverified Claim',
    badgeClass: 'bg-gray-100 text-gray-700',
  },
};

export const DISMISS_REASONS: Array<{ id: DismissReasonChip; label: string }> = [
  { id: 'irrelevant', label: 'Not Relevant to Target Role' },
  { id: 'outdated', label: 'Outdated / Stale Intel' },
  { id: 'already_known', label: 'Already Aware' },
  { id: 'other', label: 'Other Reason' },
];
