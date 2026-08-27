import { DiscoveredJobListing } from '@/shared/types';

export type PipelineStage = 'inbox' | 'saved' | 'applied' | 'interviewing' | 'offer' | 'archived';

export interface InterviewRound {
  id: string;
  name: string;
  date: string;
  status: 'completed' | 'scheduled' | 'pending';
  notes?: string;
}

export interface ApplicationChecklistItem {
  id: string;
  task: string;
  completed: boolean;
}

export interface TrackedJobApplication extends DiscoveredJobListing {
  stage: PipelineStage;
  appliedDate?: string;
  targetSalary?: string;
  userNotes?: string;
  interviews?: InterviewRound[];
  checklist?: ApplicationChecklistItem[];
  contactName?: string;
  contactRole?: string;
}

export interface PipelineStageConfig {
  id: PipelineStage;
  label: string;
  shortLabel: string;
  icon: string;
  description: string;
  badgeBg: string;
  badgeText: string;
}

export const PIPELINE_STAGES: PipelineStageConfig[] = [
  {
    id: 'inbox',
    label: 'Inbox / Review',
    shortLabel: 'Inbox',
    icon: '✨',
    description: 'Fresh matches from Artemis waiting for your triage',
    badgeBg: 'bg-blue-50 dark:bg-blue-950/40 border-blue-200 dark:border-blue-800/50',
    badgeText: 'text-blue-700 dark:text-blue-300',
  },
  {
    id: 'saved',
    label: 'Saved & Shortlisted',
    shortLabel: 'Saved',
    icon: '⭐',
    description: 'Roles approved to apply; tailoring resume and preparing outreach',
    badgeBg: 'bg-amber-50 dark:bg-amber-950/40 border-amber-200 dark:border-amber-800/50',
    badgeText: 'text-amber-700 dark:text-amber-300',
  },
  {
    id: 'applied',
    label: 'Applied',
    shortLabel: 'Applied',
    icon: '↗️',
    description: 'Application submitted; awaiting response or recruiter outreach',
    badgeBg: 'bg-purple-50 dark:bg-purple-950/40 border-purple-200 dark:border-purple-800/50',
    badgeText: 'text-purple-700 dark:text-purple-300',
  },
  {
    id: 'interviewing',
    label: 'Interviewing',
    shortLabel: 'Interviewing',
    icon: '🤝',
    description: 'Active screen, hiring manager, or technical loops in progress',
    badgeBg: 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800/50',
    badgeText: 'text-emerald-700 dark:text-emerald-300',
  },
  {
    id: 'offer',
    label: 'Offer',
    shortLabel: 'Offer',
    icon: '🎉',
    description: 'Formal offer received; compensation negotiation & decision stage',
    badgeBg: 'bg-green-50 dark:bg-green-950/40 border-green-200 dark:border-green-800/50',
    badgeText: 'text-green-700 dark:text-green-300',
  },
];
