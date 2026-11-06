import { z } from 'zod';
import {
  ArticleContextPayloadSchema,
  DigestArticleItemSchema,
  DigestFeedResponseSchema,
  type ArticleContextPayload,
  type DigestArticleItem,
  type DigestFeedResponse,
} from '@/shared/types';

export {
  ArticleContextPayloadSchema,
  DigestArticleItemSchema,
  DigestFeedResponseSchema,
  type ArticleContextPayload,
  type DigestArticleItem,
  type DigestFeedResponse,
};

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

// ============================================================================
// 4. Conversational Daily News Digest Domain Schemas (AGY-413)
// ============================================================================

export const DigestInterestBriefSchema = z.object({
  focusSummary: z
    .string()
    .min(1)
    .max(240)
    .describe('1-sentence natural-language summary of what the Account Manager is watching in this edition.'),
  profession: z.string().default(''),
  industry: z.string().default(''),
  company: z.array(z.string()).default([]),
  geography: z.string().default(''),
  directAngle: z
    .string()
    .default('')
    .describe('Specific direct target, question, or debate from the candidate profile or recent chat.'),
  adjacentAngle: z
    .string()
    .default('')
    .describe('Adjacent exploration angle (transferable domain, macro shift, or counter-perspective).'),
  scope: z.enum(['macro', 'micro']).default('macro'),
  alternateReadings: z
    .array(z.string().max(60))
    .max(3)
    .default([])
    .describe('Free-text alternative meanings for ambiguous terms or acronyms.'),
});

export type DigestInterestBrief = z.infer<typeof DigestInterestBriefSchema>;

export type DigestInterpretation =
  | { kind: 'brief'; brief: DigestInterestBrief }
  | { kind: 'clarify'; question: string; reason: string };

export const DigestTriggerSchema = z.enum(['daily_initial', 'chat_refresh']);
export type DigestTrigger = z.infer<typeof DigestTriggerSchema>;

export const DailyDigestEditionSchema = z.object({
  id: z.string().min(1),
  candidateId: z.string().min(1),
  calendarDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  generatedAt: z.string().datetime(),
  trigger: DigestTriggerSchema,
  focusSummary: z.string().min(1).max(240),
  articles: z.array(DigestArticleItemSchema),
  overflowArticles: z.array(DigestArticleItemSchema).default([]),
});

export type DailyDigestEdition = z.infer<typeof DailyDigestEditionSchema>;
