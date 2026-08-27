import { DiscoveredJobListing, SeniorityLevel, SearchBrief, ResumeData } from '../../../shared/types.js';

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
    type: 'DIRECT_ATS' | 'SEARCH_GROUNDED';
    atsProvider?: 'greenhouse' | 'lever' | 'ashby';
    sourcePlatform: string;
  };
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

export interface ExecutionAttempt {
  attemptNumber: number;
  startedAt: string;
  completedAt: string;
  status: 'SUCCESS' | 'PARTIAL' | 'FAILED';
  jobsDiscoveredCount: number;
  jobsQualifyingCount: number;
  jobsPersistedCount: number;
  sourcesQueried: string[];
  stageFailureReasons: string[];
  diagnostics?: Record<string, unknown>;
}

export interface ExecutionRecord {
  date: string; // YYYY-MM-DD
  candidateId: string;
  agentId: string;
  agentVersion: string;
  lastExecutedAt: string;
  status: 'SUCCESS' | 'PARTIAL' | 'FAILED';
  jobsDiscoveredCount: number;
  jobsQualifyingCount: number;
  jobsPersistedCount: number;
  sourcesQueried: string[];
  contextSourceFlags: {
    searchBrief: 'present' | 'missing' | 'failed';
    memories: 'present' | 'missing' | 'failed';
    resume: 'present' | 'missing' | 'failed';
  };
  piiAssertionPassed: boolean;
  attempts: ExecutionAttempt[];
  diagnostics?: Record<string, unknown>;
}

export interface LeaseLock {
  lockedBy: string; // run instance ID
  acquiredAt: string; // ISO 8601
  expiresAt: string; // ISO 8601
  agentId: string;
  candidateId: string;
}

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

export interface JobDiscoveryOptions {
  forceRun?: boolean;
  maxIterations?: number;
  maxYield?: number;
  maxQueries?: number;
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
