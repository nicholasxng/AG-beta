import { adminDb } from '../../api/lib/firestore-admin.js';
import { ExecutionRecord, ExecutionAttempt } from '../job-finder/types.js';

export function getTodayDateStringUTC(): string {
  const now = new Date();
  return now.toISOString().slice(0, 10);
}

/**
 * Retrieves the daily ExecutionRecord for a candidate on a given date (default today UTC).
 */
export async function getExecutionRecord(
  candidateId: string,
  date = getTodayDateStringUTC()
): Promise<ExecutionRecord | null> {
  const docRef = adminDb.doc(`user_profiles/${candidateId}/executions/${date}`);
  const snap = await docRef.get();
  if (!snap || !snap.exists) {
    return null;
  }
  return snap.data() as ExecutionRecord;
}

/**
 * Records an execution attempt additively into user_profiles/{candidateId}/executions/{date}.
 * Preserves all prior attempt logs on the same calendar day.
 */
export async function recordExecutionAttempt(
  candidateId: string,
  agentId: string,
  agentVersion: string,
  attemptData: Omit<ExecutionAttempt, 'attemptNumber'>,
  date = getTodayDateStringUTC(),
  options?: {
    contextSourceFlags?: ExecutionRecord['contextSourceFlags'];
    piiAssertionPassed?: boolean;
  }
): Promise<ExecutionRecord> {
  const docRef = adminDb.doc(`user_profiles/${candidateId}/executions/${date}`);

  return await adminDb.runTransaction(async (tx: any) => {
    const snap = await tx.get(docRef);
    let attempts: ExecutionAttempt[] = [];
    let prevContextSourceFlags: ExecutionRecord['contextSourceFlags'] = {
      searchBrief: 'present',
      memories: 'present',
      resume: 'present',
    };
    let prevPiiAssertionPassed = true;

    if (snap && snap.exists) {
      const existing = snap.data() as ExecutionRecord;
      if (Array.isArray(existing.attempts)) {
        attempts = [...existing.attempts];
      }
      if (existing.contextSourceFlags) {
        prevContextSourceFlags = existing.contextSourceFlags;
      }
      if (typeof existing.piiAssertionPassed === 'boolean') {
        prevPiiAssertionPassed = existing.piiAssertionPassed;
      }
    }

    const nextAttemptNumber = attempts.length + 1;
    const newAttempt: ExecutionAttempt = {
      ...attemptData,
      attemptNumber: nextAttemptNumber,
    };

    attempts.push(newAttempt);

    const record: ExecutionRecord = {
      date,
      candidateId,
      agentId,
      agentVersion,
      lastExecutedAt: newAttempt.completedAt || new Date().toISOString(),
      status: newAttempt.status,
      jobsDiscoveredCount: newAttempt.jobsDiscoveredCount,
      jobsQualifyingCount: newAttempt.jobsQualifyingCount,
      jobsPersistedCount: newAttempt.jobsPersistedCount,
      sourcesQueried: Array.from(new Set(newAttempt.sourcesQueried)),
      contextSourceFlags: options?.contextSourceFlags || prevContextSourceFlags,
      piiAssertionPassed: options?.piiAssertionPassed !== undefined ? options.piiAssertionPassed : prevPiiAssertionPassed,
      attempts,
      diagnostics: newAttempt.diagnostics,
    };

    tx.set(docRef, record);
    return record;
  });
}
