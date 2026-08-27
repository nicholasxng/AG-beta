import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { checkAndTriggerDiscovery, initDailyJobDiscoveryScheduler, stopDailyJobDiscoveryScheduler } from './scheduler.js';
import * as runnerMod from './jobFinderRunner.js';

describe('DiscoveryScheduler Unit Suite (T021 / US1 / AGY-145)', () => {
  const candidateId = 'test-scheduler-candidate';

  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    stopDailyJobDiscoveryScheduler();
  });

  it('triggers discovery runner on checkAndTriggerDiscovery', async () => {
    const runSpy = vi.spyOn(runnerMod, 'runJobDiscovery').mockResolvedValueOnce({
      candidateId,
      date: '2026-08-23',
      status: 'SUCCESS',
      jobsDiscoveredCount: 5,
      jobsQualifyingCount: 5,
      jobsPersistedCount: 5,
      persistedListings: [],
      sourcesQueried: ['greenhouse'],
    });

    await checkAndTriggerDiscovery(candidateId);
    expect(runSpy).toHaveBeenCalledWith(candidateId, { forceRun: false });
  });

  it('handles lock collision and errors gracefully without unhandled exceptions', async () => {
    vi.spyOn(runnerMod, 'runJobDiscovery').mockRejectedValueOnce(
      new Error('ACTIVE_LOCK_HELD: Lock already acquired')
    );

    // Should not throw
    await expect(checkAndTriggerDiscovery(candidateId)).resolves.not.toThrow();
  });

  it('returns null when initialized under test environment guards', () => {
    const timer = initDailyJobDiscoveryScheduler(candidateId);
    expect(timer).toBeNull();
  });
});
