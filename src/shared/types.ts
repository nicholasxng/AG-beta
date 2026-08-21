import { z } from 'zod';

export interface Message {
  id: string;
  sender: 'coach' | 'user';
  text: string;
  timestamp: string;
  isTyping?: boolean;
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
  targetCompanies: { array: ['similarTo', 'wouldLike', 'exclusions'], scalar: [] },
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
  }).default({ similarTo: [], wouldLike: [], exclusions: [] }),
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

export type FitLevel = 'excellent' | 'good' | 'borderline' | 'not_a_fit';

export interface SearchBrief {
  schemaVersion: 2;
  overview?: { text: string; provenance: 'ai' | 'user'; evidence?: string; updatedAt?: string };
  targetSectors: { narrative?: SearchBriefNarrative; ideal: SearchBriefSignal[]; openTo: SearchBriefSignal[]; exclusions: SearchBriefSignal[] };
  targetCompanies: { narrative?: SearchBriefNarrative; similarTo: SearchBriefSignal[]; wouldLike: SearchBriefSignal[]; exclusions: SearchBriefSignal[] };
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

export interface JobMatch {
  id: string;
  title: string;
  company: string;
  salary: string;
  location: string;
  tags: string[];
  matchScore: number;
  whyItFits: string[];
  missingInfoQuestion: string;
  userResponse?: string;
  isInterested?: boolean;
}

export interface ResumeEdit {
  id: string;
  heading: 'High Impact' | 'Metrics Added' | 'Leadership';
  text: string;
  originalText: string;
  suggestedText: string;
  atsLogic: string;
  accepted?: boolean;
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

export interface AgentConfig {
  model: string;
  fallbackModel: string;
  temperature: number;
  thinkingLevel?: string | number;
  [key: string]: any;
}
