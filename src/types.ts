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

export const SearchBriefCategoryZodSchema = z.object({
  excellent: z.array(z.string()),
  good: z.array(z.string()),
  borderline: z.array(z.string()),
  not_a_fit: z.array(z.string()),
});

export interface SearchBriefCategory {
  excellent: string[];
  good: string[];
  borderline: string[];
  not_a_fit: string[];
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
  intangibles: z.string().optional(),
  motivations: z.string().optional(),
  nextRole: z.string().optional(),
  status: z.enum(["PENDING", "VERIFYING", "COMPLETE"]).optional(),
});

export interface Profile {
  name: string;
  extractedSummary: string;
  skills: string[];
  experience: TimelineItem[];
  readinessScore: number;
  searchBrief?: SearchBrief;
  intangibles?: string;
  motivations?: string;
  nextRole?: string;
  status?: "PENDING" | "VERIFYING" | "COMPLETE";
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
