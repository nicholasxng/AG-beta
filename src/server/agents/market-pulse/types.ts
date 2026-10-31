import { z } from 'zod';

// ============================================================================
// 1. Enums and Shared Primitives
// ============================================================================

export const SourceTierSchema = z.enum(['primary', 'industry_press', 'community']);
export type SourceTier = z.infer<typeof SourceTierSchema>;

export const SignalConfidenceSchema = z.enum(['high', 'medium', 'unverified']);
export type SignalConfidence = z.infer<typeof SignalConfidenceSchema>;

export const MissionStatusSchema = z.enum(['queued', 'in_progress', 'completed', 'failed']);
export type MissionStatus = z.infer<typeof MissionStatusSchema>;

// ============================================================================
// 2. Core Domain Schemas
// ============================================================================

/**
 * Asynchronous research inquiry commissioned through Atlas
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

// ============================================================================
// 3. Candidate Context Source Interfaces (FR-015)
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
