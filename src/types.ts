export interface Message {
  id: string;
  sender: 'coach' | 'user';
  text: string;
  timestamp: string;
  isTyping?: boolean;
}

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

export interface SearchBriefCategory {
  excellent: string[];
  good: string[];
  borderline: string[];
  not_a_fit: string[];
}

export interface SearchBrief {
  location: SearchBriefCategory;
  compensation: SearchBriefCategory;
  culture: SearchBriefCategory;
  role: SearchBriefCategory;
}

export interface Profile {
  name: string;
  extractedSummary: string;
  skills: string[];
  experience: TimelineItem[];
  readinessScore: number;
  searchBrief?: SearchBrief;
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
