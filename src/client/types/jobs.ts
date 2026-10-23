import {
  PipelineStage,
  InterviewRound,
  ApplicationChecklistItem,
  DiscoveredJobListing,
  TrackedJobApplication,
  TrackedJobApplicationPatch,
  ArchiveFeedback,
  ArchiveReasonChip,
  JobContextPayload,
  BackgroundFit,
  PresentationStatus,
  LifecycleState,
  ApplicationSimulation,
  SimulationVerdict,
  SimulationEvaluationMode,
  TailoringPunchlistItem,
  SimulationProgress,
} from '@/shared/types';

export type {
  PipelineStage,
  InterviewRound,
  ApplicationChecklistItem,
  DiscoveredJobListing,
  TrackedJobApplication,
  TrackedJobApplicationPatch,
  ArchiveFeedback,
  ArchiveReasonChip,
  JobContextPayload,
  BackgroundFit,
  PresentationStatus,
  LifecycleState,
  ApplicationSimulation,
  SimulationVerdict,
  SimulationEvaluationMode,
  TailoringPunchlistItem,
  SimulationProgress,
};

export type ArchiveReason = ArchiveReasonChip;

export interface VerdictBadgeConfig {
  verdict: SimulationVerdict;
  label: string;
  badgeClassName: string;
  badgeBg: string;
  badgeText: string;
  badgeBorder: string;
  description: string;
}

export const VERDICT_BADGE_CONFIG: Record<SimulationVerdict, VerdictBadgeConfig> = {
  direct_match: {
    verdict: 'direct_match',
    label: 'Direct Match',
    badgeClassName:
      'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800',
    badgeBg: 'bg-emerald-50 dark:bg-emerald-950/40',
    badgeText: 'text-emerald-700 dark:text-emerald-300',
    badgeBorder: 'border-emerald-200 dark:border-emerald-800',
    description: 'Background, functional discipline, and seniority directly satisfy core requirements.',
  },
  adjacent_match: {
    verdict: 'adjacent_match',
    label: 'Adjacent',
    badgeClassName:
      'bg-blue-50 text-blue-700 dark:bg-blue-950/40 dark:text-blue-300 border border-blue-200 dark:border-blue-800',
    badgeBg: 'bg-blue-50 dark:bg-blue-950/40',
    badgeText: 'text-blue-700 dark:text-blue-300',
    badgeBorder: 'border-blue-200 dark:border-blue-800',
    description: 'Strong transferable skills and operational depth in an adjacent area.',
  },
  stretch: {
    verdict: 'stretch',
    label: 'Stretch',
    badgeClassName:
      'bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300 border border-amber-200 dark:border-amber-800',
    badgeBg: 'bg-amber-50 dark:bg-amber-950/40',
    badgeText: 'text-amber-700 dark:text-amber-300',
    badgeBorder: 'border-amber-200 dark:border-amber-800',
    description: 'Relevant foundational skills, with bridgeable gaps in domain or CV positioning.',
  },
  mismatch: {
    verdict: 'mismatch',
    label: 'Mismatch',
    badgeClassName:
      'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300 border border-slate-200 dark:border-slate-700',
    badgeBg: 'bg-slate-100 dark:bg-slate-800',
    badgeText: 'text-slate-700 dark:text-slate-300',
    badgeBorder: 'border-slate-200 dark:border-slate-700',
    description: 'Fundamental mismatch in functional discipline or core requirements.',
  },
};

export function getVerdictBadgeConfig(verdict: SimulationVerdict): VerdictBadgeConfig {
  return VERDICT_BADGE_CONFIG[verdict] ?? VERDICT_BADGE_CONFIG.mismatch;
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
