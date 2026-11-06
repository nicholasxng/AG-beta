import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { acquireLeaseLock, releaseLeaseLock } from './leaseLock';
import { adminDb } from '../../api/lib/firestore-admin';

describe('LeaseLock Manager (T010 / T011 / AGY-141)', () => {
  const candidateId = 'test-candidate-123';
  const agentId = 'job-finder';

  beforeEach(async () => {
    // Clear lock doc before each test
    const lockRef = adminDb.doc(`user_profiles/${candidateId}/runs/lock`);
    await lockRef.delete();
    const digestLockRef = adminDb.doc(`user_profiles/${candidateId}/runs/lock_daily_digest`);
    await digestLockRef.delete();
  });

  afterEach(() => {
    vi.restoreAllMocks();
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

  // Tests: releaseLeaseLock handles missing document gracefully
  it('fails to release lock when no lock exists', async () => {
    // Ensure no lock exists (already cleared by beforeEach)
    const released = await releaseLeaseLock(candidateId, 'some-lock-id');
    expect(released).toBe(false);
  });

  // Tests: acquireLeaseLock handles transaction errors gracefully in catch block
  it('returns TRANSACTION_ERROR if transaction throws', async () => {
    vi.spyOn(adminDb, 'runTransaction').mockRejectedValueOnce(new Error('DB Error'));
    const result = await acquireLeaseLock(candidateId, agentId, 100);
    expect(result.acquired).toBe(false);
    expect(result.reason).toBe('TRANSACTION_ERROR');
  });

  // Tests: releaseLeaseLock handles transaction errors gracefully in catch block
  it('returns false if transaction throws', async () => {
    vi.spyOn(adminDb, 'runTransaction').mockRejectedValueOnce(new Error('DB Error'));
    const released = await releaseLeaseLock(candidateId, 'some-id');
    expect(released).toBe(false);
  });

  describe('Drift Pin 5: Lock Crash Self-Healing Pin (T054 / AGY-156)', () => {
    it('automatically recovers and grants lock to next execution after mid-run crash when TTL expires', async () => {
      // 1. Simulate process crash by acquiring lock and abandoning it without release
      const crashedLock = await acquireLeaseLock(candidateId, agentId, 100); // 100ms TTL
      expect(crashedLock.acquired).toBe(true);

      // Immediate acquisition fails
      const immediateAttempt = await acquireLeaseLock(candidateId, agentId, 30 * 60 * 1000);
      expect(immediateAttempt.acquired).toBe(false);

      // Wait 120ms for TTL expiration
      await new Promise((resolve) => setTimeout(resolve, 120));

      // Subsequent acquisition self-heals and succeeds
      const recoveryAttempt = await acquireLeaseLock(candidateId, agentId, 30 * 60 * 1000);
      expect(recoveryAttempt.acquired).toBe(true);
      expect(recoveryAttempt.lockId).toBeDefined();
      expect(recoveryAttempt.lockId).not.toBe(crashedLock.lockId);
    });
  });

  it('acquires and releases custom lockDocId (lock_daily_digest) without colliding with default runs/lock (T007)', async () => {
    const missionLock = await acquireLeaseLock(candidateId, 'job-finder', 30 * 60 * 1000);
    expect(missionLock.acquired).toBe(true);

    const digestLock = await acquireLeaseLock(candidateId, 'daily-digest', 60 * 1000, 'lock_daily_digest');
    expect(digestLock.acquired).toBe(true);
    expect(digestLock.lockId).not.toBe(missionLock.lockId);

    const releasedDigest = await releaseLeaseLock(candidateId, digestLock.lockId!, 'lock_daily_digest');
    expect(releasedDigest).toBe(true);

    // Default runs/lock remains intact
    const missionSnap = await adminDb.doc(`user_profiles/${candidateId}/runs/lock`).get();
    expect(missionSnap.exists).toBe(true);
  });
});
