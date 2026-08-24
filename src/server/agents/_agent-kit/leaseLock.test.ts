import { describe, it, expect, beforeEach, vi } from 'vitest';
import { acquireLeaseLock, releaseLeaseLock } from './leaseLock.js';
import { adminDb } from '../../api/lib/firestore-admin.js';

describe('LeaseLock Manager (T010 / T011 / AGY-141)', () => {
  const candidateId = 'test-candidate-123';
  const agentId = 'job-finder';

  beforeEach(async () => {
    // Clear lock doc before each test
    const lockRef = adminDb.doc(`user_profiles/${candidateId}/runs/lock`);
    await lockRef.delete();
  });

  it('acquires lease lock when no lock exists', async () => {
    const result = await acquireLeaseLock(candidateId, agentId, 30 * 60 * 1000);
    expect(result.acquired).toBe(true);
    expect(result.lockId).toBeDefined();

    const lockSnap = await adminDb.doc(`user_profiles/${candidateId}/runs/lock`).get();
    expect(lockSnap.exists).toBe(true);
    const lockData = lockSnap.data();
    expect(lockData.lockedBy).toBe(result.lockId);
    expect(lockData.agentId).toBe(agentId);
  });

  it('rejects lock acquisition when an active unexpired lock is held', async () => {
    const firstLock = await acquireLeaseLock(candidateId, agentId, 30 * 60 * 1000);
    expect(firstLock.acquired).toBe(true);

    const secondLock = await acquireLeaseLock(candidateId, agentId, 30 * 60 * 1000);
    expect(secondLock.acquired).toBe(false);
    expect(secondLock.reason).toBe('ACTIVE_LOCK_HELD');
  });

  it('self-heals and acquires lock if existing lock has expired (TTL recovery)', async () => {
    // Manually create an expired lock
    const lockRef = adminDb.doc(`user_profiles/${candidateId}/runs/lock`);
    await lockRef.set({
      acquiredAt: new Date(Date.now() - 40 * 60 * 1000).toISOString(),
      expiresAt: new Date(Date.now() - 10 * 60 * 1000).toISOString(), // expired 10 mins ago
      lockedBy: 'crashed-run-instance-999',
      agentId,
      candidateId,
    });

    const newLock = await acquireLeaseLock(candidateId, agentId, 30 * 60 * 1000);
    expect(newLock.acquired).toBe(true);
    expect(newLock.lockId).toBeDefined();
    expect(newLock.lockId).not.toBe('crashed-run-instance-999');
  });

  it('releases lock when called with matching lockId', async () => {
    const lock = await acquireLeaseLock(candidateId, agentId, 30 * 60 * 1000);
    expect(lock.acquired).toBe(true);

    const released = await releaseLeaseLock(candidateId, lock.lockId!);
    expect(released).toBe(true);

    const lockSnap = await adminDb.doc(`user_profiles/${candidateId}/runs/lock`).get();
    expect(lockSnap.exists).toBe(false);
  });

  it('fails to release lock when called with wrong lockId', async () => {
    const lock = await acquireLeaseLock(candidateId, agentId, 30 * 60 * 1000);
    expect(lock.acquired).toBe(true);

    const released = await releaseLeaseLock(candidateId, 'wrong-lock-id');
    expect(released).toBe(false);

    const lockSnap = await adminDb.doc(`user_profiles/${candidateId}/runs/lock`).get();
    expect(lockSnap.exists).toBe(true);
  });
});
