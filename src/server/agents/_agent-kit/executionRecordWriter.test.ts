import { describe, it, expect, beforeEach } from 'vitest';
import { recordExecutionAttempt, getExecutionRecord } from './executionRecordWriter.js';
import { adminDb } from '../../api/lib/firestore-admin.js';
import { ExecutionAttempt } from '../job-finder/types.js';

describe('ExecutionRecordWriter (T012 / T013 / AGY-141)', () => {
  const candidateId = 'cand-audit-456';
  const agentId = 'job-finder';
  const agentVersion = '1.0.0';
  const date = '2026-08-23';

  beforeEach(async () => {
    const docRef = adminDb.doc(`user_profiles/${candidateId}/executions/${date}`);
    await docRef.delete();
  });

  it('creates a new execution record on first daily attempt (attempt #1)', async () => {
    const attempt: Omit<ExecutionAttempt, 'attemptNumber'> = {
      startedAt: '2026-08-23T10:00:00.000Z',
      completedAt: '2026-08-23T10:00:15.000Z',
      status: 'SUCCESS',
      jobsDiscoveredCount: 12,
      jobsQualifyingCount: 5,
      jobsPersistedCount: 5,
      sourcesQueried: ['greenhouse', 'lever'],
      stageFailureReasons: [],
      diagnostics: { loopIterations: 2 },
    };

    const record = await recordExecutionAttempt(candidateId, agentId, agentVersion, attempt, date, {
      contextSourceFlags: { searchBrief: 'present', memories: 'present', resume: 'missing' },
      piiAssertionPassed: true,
    });

    expect(record.date).toBe(date);
    expect(record.candidateId).toBe(candidateId);
    expect(record.agentId).toBe(agentId);
    expect(record.status).toBe('SUCCESS');
    expect(record.jobsPersistedCount).toBe(5);
    expect(record.contextSourceFlags.resume).toBe('missing');
    expect(record.piiAssertionPassed).toBe(true);
    expect(record.attempts).toHaveLength(1);
    expect(record.attempts[0].attemptNumber).toBe(1);
    expect(record.attempts[0].status).toBe('SUCCESS');
  });

  it('additively appends attempt #2 without overwriting attempt #1 audit history', async () => {
    const attempt1: Omit<ExecutionAttempt, 'attemptNumber'> = {
      startedAt: '2026-08-23T10:00:00.000Z',
      completedAt: '2026-08-23T10:00:10.000Z',
      status: 'FAILED',
      jobsDiscoveredCount: 2,
      jobsQualifyingCount: 0,
      jobsPersistedCount: 0,
      sourcesQueried: ['greenhouse'],
      stageFailureReasons: ['RATE_LIMITED'],
      diagnostics: { error: 'Rate limited on Greenhouse' },
    };

    await recordExecutionAttempt(candidateId, agentId, agentVersion, attempt1, date);

    const attempt2: Omit<ExecutionAttempt, 'attemptNumber'> = {
      startedAt: '2026-08-23T11:30:00.000Z',
      completedAt: '2026-08-23T11:30:20.000Z',
      status: 'SUCCESS',
      jobsDiscoveredCount: 15,
      jobsQualifyingCount: 5,
      jobsPersistedCount: 5,
      sourcesQueried: ['greenhouse', 'lever', 'search-grounding'],
      stageFailureReasons: [],
      diagnostics: { loopIterations: 3 },
    };

    const updatedRecord = await recordExecutionAttempt(candidateId, agentId, agentVersion, attempt2, date);

    expect(updatedRecord.status).toBe('SUCCESS');
    expect(updatedRecord.jobsPersistedCount).toBe(5);
    expect(updatedRecord.attempts).toHaveLength(2);

    // Verify Attempt 1 audit history is completely preserved
    expect(updatedRecord.attempts[0].attemptNumber).toBe(1);
    expect(updatedRecord.attempts[0].status).toBe('FAILED');
    expect(updatedRecord.attempts[0].stageFailureReasons).toContain('RATE_LIMITED');

    // Verify Attempt 2 is appended correctly
    expect(updatedRecord.attempts[1].attemptNumber).toBe(2);
    expect(updatedRecord.attempts[1].status).toBe('SUCCESS');
    expect(updatedRecord.attempts[1].jobsPersistedCount).toBe(5);
  });

  it('reads stored execution record via getExecutionRecord', async () => {
    const attempt: Omit<ExecutionAttempt, 'attemptNumber'> = {
      startedAt: '2026-08-23T08:00:00.000Z',
      completedAt: '2026-08-23T08:00:05.000Z',
      status: 'PARTIAL',
      jobsDiscoveredCount: 3,
      jobsQualifyingCount: 2,
      jobsPersistedCount: 2,
      sourcesQueried: ['ashby'],
      stageFailureReasons: ['EXHAUSTED_QUERY_BUDGET'],
    };

    await recordExecutionAttempt(candidateId, agentId, agentVersion, attempt, date);

    const fetched = await getExecutionRecord(candidateId, date);
    expect(fetched).not.toBeNull();
    expect(fetched?.status).toBe('PARTIAL');
    expect(fetched?.attempts).toHaveLength(1);
  });
});
