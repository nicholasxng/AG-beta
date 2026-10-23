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

  describe('In-Process Scheduler Gating (AGY-223)', () => {
    const origEnv = { ...process.env };

    afterEach(() => {
      for (const key of Object.keys(process.env)) {
        if (!(key in origEnv)) {
          delete process.env[key];
        }
      }
      Object.assign(process.env, origEnv);
      stopDailyJobDiscoveryScheduler();
    });

    it('disables in-process scheduler by default in development mode (returns null, no boot sweep)', async () => {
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

      let timer: NodeJS.Timeout | null = null;
      try {
        process.env.NODE_ENV = 'development';
        delete process.env.VITEST;
        delete process.env.ENABLE_IN_PROCESS_SCHEDULER;
        delete process.env.ENABLE_DEV_BOOT_SWEEP;

        timer = initDailyJobDiscoveryScheduler(candidateId);
      } finally {
        process.env.NODE_ENV = 'test';
        process.env.VITEST = 'true';
      }
      expect(timer).toBeNull();

      // Give event loop a tick
      await new Promise((r) => setTimeout(r, 10));

      expect(runSpy).not.toHaveBeenCalled();
    });

    it('disables in-process scheduler by default in production mode (returns null, no boot sweep)', async () => {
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

      let timer: NodeJS.Timeout | null = null;
      try {
        process.env.NODE_ENV = 'production';
        delete process.env.VITEST;
        delete process.env.ENABLE_IN_PROCESS_SCHEDULER;
        delete process.env.ENABLE_DEV_BOOT_SWEEP;

        timer = initDailyJobDiscoveryScheduler(candidateId);
      } finally {
        process.env.NODE_ENV = 'test';
        process.env.VITEST = 'true';
      }
      expect(timer).toBeNull();

      await new Promise((r) => setTimeout(r, 10));

      expect(runSpy).not.toHaveBeenCalled();
    });

    it('initializes scheduler and runs on-boot sweep when ENABLE_IN_PROCESS_SCHEDULER is true', async () => {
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

      let timer: NodeJS.Timeout | null = null;
      try {
        process.env.NODE_ENV = 'production';
        delete process.env.VITEST;
        process.env.ENABLE_IN_PROCESS_SCHEDULER = 'true';

        timer = initDailyJobDiscoveryScheduler(candidateId);
      } finally {
        process.env.NODE_ENV = 'test';
        process.env.VITEST = 'true';
      }
      expect(timer).not.toBeNull();

      await new Promise((r) => setTimeout(r, 10));

      expect(runSpy).toHaveBeenCalledWith(candidateId, { forceRun: false });
    });

    it('supports backward-compatible ENABLE_DEV_BOOT_SWEEP flag', async () => {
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

      let timer: NodeJS.Timeout | null = null;
      try {
        process.env.NODE_ENV = 'development';
        delete process.env.VITEST;
        delete process.env.ENABLE_IN_PROCESS_SCHEDULER;
        process.env.ENABLE_DEV_BOOT_SWEEP = 'true';

        timer = initDailyJobDiscoveryScheduler(candidateId);
      } finally {
        process.env.NODE_ENV = 'test';
        process.env.VITEST = 'true';
      }
      expect(timer).not.toBeNull();

      await new Promise((r) => setTimeout(r, 10));

      expect(runSpy).toHaveBeenCalledWith(candidateId, { forceRun: false });
    });
  });
});
