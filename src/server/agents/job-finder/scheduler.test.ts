import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { checkAndTriggerDiscovery, initDailyJobDiscoveryScheduler, stopDailyJobDiscoveryScheduler } from './scheduler';
import * as runnerMod from './jobFinderRunner';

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

  it('executes multi-candidate sweep when candidateId and ADMIN_UID are omitted (AGY-184 / T072)', async () => {
    delete process.env.ADMIN_UID;
    const ctxMod = await import('./contextSource');
    const briefSpy = vi.spyOn(ctxMod, 'findActiveCandidatesWithBriefs').mockResolvedValueOnce(['sweep-user-1', 'sweep-user-2']);
    const runSpy = vi.spyOn(runnerMod, 'runJobDiscovery').mockResolvedValue({
      candidateId: 'sweep-user',
      date: '2026-08-23',
      status: 'SUCCESS',
      jobsDiscoveredCount: 3,
      jobsQualifyingCount: 3,
      jobsPersistedCount: 3,
      persistedListings: [],
      sourcesQueried: ['greenhouse'],
    });

    await checkAndTriggerDiscovery();

    expect(briefSpy).toHaveBeenCalled();
    expect(runSpy).toHaveBeenCalledWith('sweep-user-1', { forceRun: false });
    expect(runSpy).toHaveBeenCalledWith('sweep-user-2', { forceRun: false });
  });

  describe('Boot Sweep Gating (T080 / AGY-192)', () => {
    const origEnv = { ...process.env };

    afterEach(() => {
      process.env = { ...origEnv };
    });

    it('skips on-boot sweep in development mode when ENABLE_DEV_BOOT_SWEEP is unset', async () => {
      const runSpy = vi.spyOn(runnerMod, 'runJobDiscovery').mockResolvedValue({
        candidateId,
        date: '2026-08-23',
        status: 'SUCCESS',
        jobsDiscoveredCount: 0,
        jobsQualifyingCount: 0,
        jobsPersistedCount: 0,
        persistedListings: [],
        sourcesQueried: [],
      });

      process.env.NODE_ENV = 'development';
      delete process.env.VITEST;
      delete process.env.ENABLE_DEV_BOOT_SWEEP;

      const timer = initDailyJobDiscoveryScheduler(candidateId);
      expect(timer).not.toBeNull();

      // Give event loop a tick
      await new Promise((r) => setTimeout(r, 10));

      expect(runSpy).not.toHaveBeenCalled();
    });

    it('executes on-boot sweep when ENABLE_DEV_BOOT_SWEEP is true in development', async () => {
      const runSpy = vi.spyOn(runnerMod, 'runJobDiscovery').mockResolvedValue({
        candidateId,
        date: '2026-08-23',
        status: 'SUCCESS',
        jobsDiscoveredCount: 0,
        jobsQualifyingCount: 0,
        jobsPersistedCount: 0,
        persistedListings: [],
        sourcesQueried: [],
      });

      process.env.NODE_ENV = 'development';
      delete process.env.VITEST;
      process.env.ENABLE_DEV_BOOT_SWEEP = 'true';

      const timer = initDailyJobDiscoveryScheduler(candidateId);
      expect(timer).not.toBeNull();

      await new Promise((r) => setTimeout(r, 10));

      expect(runSpy).toHaveBeenCalledWith(candidateId, { forceRun: false });
    });

    it('executes on-boot sweep when NODE_ENV is production', async () => {
      const runSpy = vi.spyOn(runnerMod, 'runJobDiscovery').mockResolvedValue({
        candidateId,
        date: '2026-08-23',
        status: 'SUCCESS',
        jobsDiscoveredCount: 0,
        jobsQualifyingCount: 0,
        jobsPersistedCount: 0,
        persistedListings: [],
        sourcesQueried: [],
      });

      process.env.NODE_ENV = 'production';
      delete process.env.VITEST;
      delete process.env.ENABLE_DEV_BOOT_SWEEP;

      const timer = initDailyJobDiscoveryScheduler(candidateId);
      expect(timer).not.toBeNull();

      await new Promise((r) => setTimeout(r, 10));

      expect(runSpy).toHaveBeenCalledWith(candidateId, { forceRun: false });
    });
  });
});
