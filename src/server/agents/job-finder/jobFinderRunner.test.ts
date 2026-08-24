import { describe, it, expect, beforeEach } from 'vitest';
import { runJobDiscovery } from './jobFinderRunner.js';
import { adminDb } from '../../api/lib/firestore-admin.js';
import { getExecutionRecord, getTodayDateStringUTC } from '../_agent-kit/executionRecordWriter.js';
import { acquireLeaseLock } from '../_agent-kit/leaseLock.js';

describe('JobFinderRunner Integration Suite (T016 / US1 / AGY-134)', () => {
  const candidateId = 'cand-runner-test-101';
  const today = getTodayDateStringUTC();

  beforeEach(async () => {
    // Clean up execution records, lock, and job listings
    const lockRef = adminDb.doc(`user_profiles/${candidateId}/runs/lock`);
    await lockRef.delete();

    const execRef = adminDb.doc(`user_profiles/${candidateId}/executions/${today}`);
    await execRef.delete();

    const existingListings = await adminDb
      .collection(`user_profiles/${candidateId}/job_listings`)
      .get();
    const cleanBatch = adminDb.batch();
    existingListings.docs.forEach((doc: any) => cleanBatch.delete(doc.ref));
    await cleanBatch.commit();

    // Set up a mock candidate profile
    const profileRef = adminDb.doc(`user_profiles/${candidateId}`);
    await profileRef.set({
      uid: candidateId,
      status: 'COMPLETE',
      searchBrief: {
        schemaVersion: 2,
        targetJobs: { exampleRoleTitles: [{ text: 'Senior Fullstack Engineer', provenance: 'user' }, { text: 'Staff Platform Engineer', provenance: 'user' }] },
        skillsAndTools: { wantsToWorkWith: [{ text: 'TypeScript', provenance: 'user' }] },
        location: { mustHave: [{ text: 'San Francisco, CA', provenance: 'user' }] },
      },
      careerMemories: [
        {
          id: 'mem-1',
          memory: 'Values remote-first autonomous culture and modern web stack.',
          sentiment: 'positive',
          confidence: 0.9,
        },
      ],
      resume: {
        skills: ['TypeScript', 'React', 'Node.js'],
        experience: [{ role: 'Senior Engineer', company: 'TechCorp', period: '2022-2026' }],
      },
    });
  });

  it('executes full discovery cycle, persists up to 5 listings with PENDING_PRESENTATION, and writes ExecutionRecord', async () => {
    const result = await runJobDiscovery(candidateId);

    expect(result.status).toBe('SUCCESS');
    expect(result.jobsDiscoveredCount).toBeGreaterThan(0);
    expect(result.jobsPersistedCount).toBeLessThanOrEqual(5);
    expect(result.persistedListings).toHaveLength(result.jobsPersistedCount);

    // Verify persisted listings in Firestore
    for (const listing of result.persistedListings) {
      expect(listing.presentationStatus).toBe('PENDING_PRESENTATION');
      expect(listing.candidateId).toBe(candidateId);
      expect(listing.identityHash).toBeDefined();

      const docSnap = await adminDb
        .doc(`user_profiles/${candidateId}/job_listings/${listing.identityHash}`)
        .get();
      expect(docSnap.exists).toBe(true);
      const data = docSnap.data();
      expect(data.presentationStatus).toBe('PENDING_PRESENTATION');
      expect(data.scoringDetails.compositeScore).toBeGreaterThanOrEqual(70);
    }

    // Verify ExecutionRecord written
    const execRecord = await getExecutionRecord(candidateId, today);
    expect(execRecord).not.toBeNull();
    expect(execRecord?.status).toBe('SUCCESS');
    expect(execRecord?.jobsPersistedCount).toBe(result.jobsPersistedCount);
    expect(execRecord?.contextSourceFlags.searchBrief).toBe('present');
    expect(execRecord?.contextSourceFlags.resume).toBe('present');
    expect(execRecord?.contextSourceFlags.memories).toBe('present');
    expect(execRecord?.piiAssertionPassed).toBe(true);
  });

  it('skips execution on subsequent same-day run when forceRun is false (24-hour guard)', async () => {
    // First run
    const firstResult = await runJobDiscovery(candidateId);
    expect(firstResult.status).toBe('SUCCESS');
    expect(firstResult.persistedListings.length).toBeGreaterThan(0);

    // Second run without forceRun
    const secondResult = await runJobDiscovery(candidateId, { forceRun: false });
    expect(secondResult.status).toBe('SUCCESS');
    expect(secondResult.diagnostics?.skippedReason).toBe('ALREADY_EXECUTED_TODAY');
    expect(secondResult.persistedListings).toHaveLength(0);
  });

  it('bypasses 24-hour execution guard when forceRun is true and deduplicates previously persisted listings', async () => {
    // First run (persists 5 new listings)
    const firstResult = await runJobDiscovery(candidateId);
    expect(firstResult.jobsPersistedCount).toBe(5);

    // Second run with forceRun: true (attempts run, but all 5 are duplicates, so 0 new listings are persisted)
    const forceResult = await runJobDiscovery(candidateId, { forceRun: true });
    expect(forceResult.status).toBe('SUCCESS');
    expect(forceResult.jobsPersistedCount).toBe(0);
    expect(forceResult.persistedListings).toHaveLength(0);

    const execRecord = await getExecutionRecord(candidateId, today);
    expect(execRecord?.attempts).toHaveLength(2);
    expect(execRecord?.attempts[1].jobsPersistedCount).toBe(0);
  });

  it('rejects execution when an active unexpired lease lock is held', async () => {
    // Manually acquire lock
    const lock = await acquireLeaseLock(candidateId, 'job-finder', 30 * 60 * 1000);
    expect(lock.acquired).toBe(true);

    // Attempting discovery run should throw ACTIVE_LOCK_HELD
    await expect(runJobDiscovery(candidateId)).rejects.toThrow('ACTIVE_LOCK_HELD');
  });

  it('handles degraded context gracefully when profile components are missing', async () => {
    const degradedCandidateId = 'cand-degraded-202';
    // Create empty profile
    await adminDb.doc(`user_profiles/${degradedCandidateId}`).set({
      uid: degradedCandidateId,
    });

    const result = await runJobDiscovery(degradedCandidateId);
    expect(result.status).toBe('SUCCESS');
    expect(result.diagnostics?.isDegraded).toBe(true);

    const execRecord = await getExecutionRecord(degradedCandidateId, today);
    expect(execRecord?.contextSourceFlags.resume).toBe('missing');
    expect(execRecord?.contextSourceFlags.memories).toBe('missing');
  });

  it('drops listings violating candidate dealbreaker exclusions (zero-LLM gate)', async () => {
    const dealbreakerCandidateId = 'cand-dealbreaker-303';
    await adminDb.doc(`user_profiles/${dealbreakerCandidateId}`).set({
      uid: dealbreakerCandidateId,
      status: 'COMPLETE',
      searchBrief: {
        schemaVersion: 2,
        targetJobs: { exampleRoleTitles: [{ text: 'Staff Platform Engineer', provenance: 'user' }] },
        targetCompanies: { exclusions: [{ text: 'Stripe', provenance: 'user' }] },
        location: { mustHave: [{ text: 'Remote', provenance: 'user' }] },
      },
      careerMemories: [],
      resume: null,
    });

    const result = await runJobDiscovery(dealbreakerCandidateId);
    expect(result.status).toBe('SUCCESS');

    // Ensure none of the persisted listings are from Stripe
    for (const listing of result.persistedListings) {
      expect(listing.company).not.toBe('Stripe');
      expect(listing.scoringDetails.dealbreakerVectorApplied).toContain('targetCompanies.exclusions: Stripe');
    }
  });

  describe('Drift Pin 6: Cross-Lifecycle Deduplication Pin (T055 / AGY-156)', () => {
    it('discards duplicates across all 4 presentation states (PENDING_PRESENTATION, PRESENTED, DISMISSED, APPLIED)', async () => {
      const dedupCandidateId = 'cand-dedup-404';
      await adminDb.doc(`user_profiles/${dedupCandidateId}`).set({
        uid: dedupCandidateId,
        status: 'COMPLETE',
        searchBrief: {
          schemaVersion: 2,
          targetJobs: { exampleRoleTitles: [{ text: 'Staff Platform Engineer', provenance: 'user' }] },
          skillsAndTools: { wantsToWorkWith: [{ text: 'TypeScript', provenance: 'user' }] },
          location: { mustHave: [{ text: 'Remote', provenance: 'user' }] },
        },
      });

      // 1. Initial discovery run persists 5 listings
      const firstRun = await runJobDiscovery(dedupCandidateId, { forceRun: true });
      expect(firstRun.jobsPersistedCount).toBe(5);

      // 2. Modify lifecycle states across the 4 valid states
      const listings = firstRun.persistedListings;
      const states = ['PENDING_PRESENTATION', 'PRESENTED', 'DISMISSED', 'APPLIED'] as const;

      for (let i = 0; i < 4 && i < listings.length; i++) {
        const item = listings[i];
        await adminDb
          .doc(`user_profiles/${dedupCandidateId}/job_listings/${item.identityHash}`)
          .set({ ...item, presentationStatus: states[i] });
      }

      // 3. Second discovery run with forceRun: true must detect 100% deduplication and persist 0 duplicates
      const secondRun = await runJobDiscovery(dedupCandidateId, { forceRun: true });
      expect(secondRun.status).toBe('SUCCESS');
      expect(secondRun.jobsPersistedCount).toBe(0);
      expect(secondRun.persistedListings).toHaveLength(0);
    });
  });
});
