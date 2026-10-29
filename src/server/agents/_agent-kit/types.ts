/**
 * Shared Specialist Agent Kit Interfaces (Feature 008 / Multi-Agent Framework)
 */

export interface ContextSource<TContext> {
  hydrate(candidateId: string): Promise<TContext>;
}

export interface LeaseLock {
  lockedBy: string; // run instance ID
  acquiredAt: string; // ISO 8601
  expiresAt: string; // ISO 8601
  agentId: string;
  candidateId: string;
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
