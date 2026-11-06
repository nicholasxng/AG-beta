import { randomUUID } from 'crypto';
import { adminDb } from '../../api/lib/firestore-admin';
import { LeaseLock } from './types';

export interface LockAcquireResult {
  acquired: boolean;
  lockId?: string;
  reason?: 'ACTIVE_LOCK_HELD' | 'TRANSACTION_ERROR';
}

/**
 * Acquires a distributed lease lock for a candidate with automatic TTL recovery.
 * Stored at: user_profiles/{candidateId}/runs/lock (or custom runs/{lockDocId})
 */
export async function acquireLeaseLock(
  candidateId: string,
  agentId: string,
  ttlMs = 30 * 60 * 1000,
  lockDocId = 'lock'
): Promise<LockAcquireResult> {
  const lockRef = adminDb.doc(`user_profiles/${candidateId}/runs/${lockDocId}`);
  const lockInstanceId = `run-${randomUUID()}`;
  const now = Date.now();

  try {
    const acquired = await adminDb.runTransaction(async (tx: any) => {
      const snap = await tx.get(lockRef);
      if (snap && snap.exists) {
        const data = snap.data() as LeaseLock;
        const expiresAtMs = new Date(data.expiresAt).getTime();
        // If unexpired lock is currently active
        if (!isNaN(expiresAtMs) && expiresAtMs > now) {
          return false;
        }
      }

      // No active lock or lock has expired (TTL self-healing)
      const lockPayload: LeaseLock = {
        lockedBy: lockInstanceId,
        acquiredAt: new Date(now).toISOString(),
        expiresAt: new Date(now + ttlMs).toISOString(),
        agentId,
        candidateId,
      };

      tx.set(lockRef, lockPayload);
      return true;
    });

    if (acquired) {
      return { acquired: true, lockId: lockInstanceId };
    } else {
      return { acquired: false, reason: 'ACTIVE_LOCK_HELD' };
    }
  } catch (error) {
    return { acquired: false, reason: 'TRANSACTION_ERROR' };
  }
}

/**
 * Releases a held lease lock if the lockId matches.
 * Stored at: user_profiles/{candidateId}/runs/lock (or custom runs/{lockDocId})
 */
export async function releaseLeaseLock(
  candidateId: string,
  lockId: string,
  lockDocId = 'lock'
): Promise<boolean> {
  const lockRef = adminDb.doc(`user_profiles/${candidateId}/runs/${lockDocId}`);

  try {
    return await adminDb.runTransaction(async (tx: any) => {
      const snap = await tx.get(lockRef);
      if (!snap || !snap.exists) {
        return false;
      }

      const data = snap.data() as LeaseLock;
      if (data.lockedBy === lockId) {
        tx.delete(lockRef);
        return true;
      }

      return false;
    });
  } catch {
    return false;
  }
}
