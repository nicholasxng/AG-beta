import { DiscoveredJobListing, SeniorityLevel, SearchBrief, ResumeData } from '../../../shared/types';

export interface ListingCandidate {
  identityHash?: string;
  title: string;
  normalizedTitle?: string;
  company: string;
  url: string;
  canonicalUrl?: string;
  reqId?: string;
  location: {
    city?: string;
    state?: string;
    country?: string;
    isRemote: boolean;
    arrangement?: 'remote' | 'hybrid' | 'onsite';
  };
  level?: SeniorityLevel;
  publishedAt: string | null;
  sourceModifiedAt?: string | null;
  retrievedAt: string;
  descriptionText: string;
  publishedSalary?: {
    raw: string;
    min?: number;
    max?: number;
    currency?: string;
    period?: 'year' | 'month' | 'hour';
  };
  source: {
    type: 'DIRECT_ATS' | 'SEARCH_GROUNDED' | 'EXA' | 'NEURAL_SEARCH';
    atsProvider?: 'greenhouse' | 'lever' | 'ashby';
    sourcePlatform: string;
  };
  needsVerification?: boolean;
}

export interface CandidateContextSnapshot {
  candidateId: string;
  snapshotTimestamp: string;
  searchBrief: SearchBrief;
  careerMemories: Array<{
    id: string;
    memory: string;
    category?: string;
    sentiment?: 'positive' | 'negative' | 'neutral';
    confidence?: number;
  }>;
  resume: ResumeData | null;
  statusFlags: {
    searchBrief: 'present' | 'missing' | 'failed';
    memories: 'present' | 'missing' | 'failed';
    resume: 'present' | 'missing' | 'failed';
  };
  isDegraded?: boolean;
  degradedReasons?: string[];
}

import type { ExecutionAttempt, ExecutionRecord, LeaseLock } from '../_agent-kit/types';

/**
 * @deprecated Import from '@/server/agents/_agent-kit/types' or '../_agent-kit/types' instead.
 * These interfaces represent generic agent lifecycle concepts housed in the shared agent kit.
 */
export type { ExecutionAttempt, ExecutionRecord, LeaseLock };


export interface LoopTraceStep {
  iteration: number;
  queryTarget: string;
  queryType: 'DIRECT_ATS' | 'SEARCH_GROUNDED' | 'HYBRID';
  candidatesFetchedCount: number;
  freshCandidatesCount: number;
  unreturnedCandidatesCount: number;
  qualifyingCandidatesCount: number;
  consecutiveZeroYieldCount: number;
  accumulatedYield: number;
  terminationReason?: 'TARGET_YIELD_REACHED' | 'MAX_ITERATIONS_REACHED' | 'QUERY_BUDGET_EXHAUSTED' | 'CONSECUTIVE_ZERO_YIELD';
}

import type { JevEvaluator } from '../../lib/jev/typesafeClient';

export interface JobDiscoveryOptions {
  forceRun?: boolean;
  maxIterations?: number;
  maxYield?: number;
  maxQueries?: number;
  enableMockFallback?: boolean;
  jevEvaluator?: JevEvaluator;
}

export interface JobDiscoveryResult {
  candidateId: string;
  date: string;
  status: 'SUCCESS' | 'PARTIAL' | 'FAILED';
  jobsDiscoveredCount: number;
  jobsQualifyingCount: number;
  jobsPersistedCount: number;
  persistedListings: DiscoveredJobListing[];
  sourcesQueried: string[];
  contextSourceFlags?: ExecutionRecord['contextSourceFlags'];
  piiAssertionPassed?: boolean;
  diagnostics?: Record<string, unknown>;
}
