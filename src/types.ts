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

export type FitLevel = 'excellent' | 'good' | 'borderline' | 'not_a_fit';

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

export const SearchBriefCategoryZodSchema = z.object({
  excellent: z.array(SearchBriefSignalZodSchema).default([]),
  good: z.array(SearchBriefSignalZodSchema).default([]),
  borderline: z.array(SearchBriefSignalZodSchema).default([]),
  not_a_fit: z.array(SearchBriefSignalZodSchema).default([]),
});

export interface SearchBriefCategory {
  excellent: SearchBriefSignal[];
  good: SearchBriefSignal[];
  borderline: SearchBriefSignal[];
  not_a_fit: SearchBriefSignal[];
}

export const SearchBriefZodSchema = z.object({
  location: SearchBriefCategoryZodSchema,
  compensation: SearchBriefCategoryZodSchema,
  culture: SearchBriefCategoryZodSchema,
  role: SearchBriefCategoryZodSchema,
});

export interface SearchBrief {
  location: SearchBriefCategory;
  compensation: SearchBriefCategory;
  culture: SearchBriefCategory;
  role: SearchBriefCategory;
}

export const ProfileZodSchema = z.object({
  name: z.string(),
  extractedSummary: z.string(),
  skills: z.array(z.string()),
  experience: z.array(TimelineItemZodSchema),
  readinessScore: z.number(),
  searchBrief: SearchBriefZodSchema.optional(),
  searchBriefRemoved: z.array(z.object({
    category: z.string(),
    text: z.string(),
  })).default([]).optional(),
  intangibles: z.string().optional(),
  motivations: z.string().optional(),
  nextRole: z.string().optional(),
  status: z.enum(['PENDING', 'VERIFYING', 'COMPLETE']).optional(),
});

export interface Profile {
  name: string;
  extractedSummary: string;
  skills: string[];
  experience: TimelineItem[];
  readinessScore: number;
  searchBrief?: SearchBrief;
  searchBriefRemoved?: { category: string; text: string }[];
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
