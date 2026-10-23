/**
 * @vitest-environment jsdom
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, act, waitFor } from '@testing-library/react';
import { useJobPipeline } from './useJobPipeline';
import * as apiClient from '../lib/apiClient';
import { createMockTrackedJob } from '../mocks/jobMocks';
import { TrackedJobApplication } from '../types/jobs';

vi.mock('../lib/apiClient');

describe('useJobPipeline hook', () => {
  const mockJob1 = createMockTrackedJob({
    identityHash: 'job-1',
    title: 'Staff TPM',
    company: 'Headway',
    stage: 'inbox',
  });

  const mockJob2 = createMockTrackedJob({
    identityHash: 'job-2',
    title: 'Senior SWE',
    company: 'Stripe',
    stage: 'saved',
  });

  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(apiClient.fetchTrackedJobsApi).mockResolvedValue({
      jobs: [mockJob1, mockJob2],
      total: 2,
    });
  });

  it('loads tracked jobs on mount', async () => {
    const { result } = renderHook(() => useJobPipeline());

    expect(result.current.isLoading).toBe(true);

    await waitFor(() => {
      expect(result.current.isLoading).toBe(false);
    });

    expect(result.current.jobs).toHaveLength(2);
    expect(result.current.jobs[0].identityHash).toBe('job-1');
    expect(result.current.jobs[1].identityHash).toBe('job-2');
    expect(apiClient.fetchTrackedJobsApi).toHaveBeenCalledTimes(1);
  });

  it('optimistically moves job stage and verifies sub-50ms synchronous latency budget', async () => {
    let resolvePatch: (val: any) => void;
    const patchPromise = new Promise((resolve) => {
      resolvePatch = resolve;
    });
    vi.mocked(apiClient.updateTrackedJobApi).mockReturnValue(patchPromise as any);

    const { result } = renderHook(() => useJobPipeline());

    await waitFor(() => {
      expect(result.current.isLoading).toBe(false);
    });

    const startTime = performance.now();

    act(() => {
      result.current.moveJobStage('job-1', 'saved');
    });

    const synchronousTransitionDuration = performance.now() - startTime;

    // Assert sub-50ms latency budget before network resolution
    expect(synchronousTransitionDuration).toBeLessThan(50);

    // Optimistic state must reflect immediately
    const updatedJob = result.current.jobs.find((j) => j.identityHash === 'job-1');
    expect(updatedJob?.stage).toBe('saved');

    // Resolve network request
    await act(async () => {
      resolvePatch!({
        ...mockJob1,
        stage: 'saved',
        lastUpdated: new Date().toISOString(),
      });
    });

    expect(apiClient.updateTrackedJobApi).toHaveBeenCalledWith('job-1', {
      stage: 'saved',
      appliedDate: undefined,
      presentationStatus: 'PRESENTED',
    });
  });

  it('auto-stamps appliedDate when moving stage to applied', async () => {
    vi.mocked(apiClient.updateTrackedJobApi).mockResolvedValue({
      ...mockJob1,
      stage: 'applied',
      appliedDate: '2026-08-28T12:00:00Z',
    });

    const { result } = renderHook(() => useJobPipeline());

    await waitFor(() => {
      expect(result.current.isLoading).toBe(false);
    });

    await act(async () => {
      await result.current.moveJobStage('job-1', 'applied');
    });

    const updatedJob = result.current.jobs.find((j) => j.identityHash === 'job-1');
    expect(updatedJob?.stage).toBe('applied');
    expect(updatedJob?.appliedDate).toBeDefined();

    expect(apiClient.updateTrackedJobApi).toHaveBeenCalledWith(
      'job-1',
      expect.objectContaining({
        stage: 'applied',
        appliedDate: expect.any(String),
      }),
    );
  });

  it('rolls back optimistic move when server patch fails', async () => {
    vi.mocked(apiClient.updateTrackedJobApi).mockRejectedValueOnce(
      new Error('Network error'),
    );

    const { result } = renderHook(() => useJobPipeline());

    await waitFor(() => {
      expect(result.current.isLoading).toBe(false);
    });

    await act(async () => {
      try {
        await result.current.moveJobStage('job-1', 'offer');
      } catch (_) {}
    });

    // Rolled back to inbox
    const rolledBackJob = result.current.jobs.find((j) => j.identityHash === 'job-1');
    expect(rolledBackJob?.stage).toBe('inbox');
    expect(result.current.error).toContain('Failed to update job stage');
  });

  it('optimistically updates job notes and fields with rollback on error', async () => {
    vi.mocked(apiClient.updateTrackedJobApi).mockResolvedValueOnce({
      ...mockJob1,
      targetSalary: '$230,000',
      userNotes: 'Great team culture',
    });

    const { result } = renderHook(() => useJobPipeline());

    await waitFor(() => {
      expect(result.current.isLoading).toBe(false);
    });

    await act(async () => {
      await result.current.updateJob('job-1', {
        targetSalary: '$230,000',
        userNotes: 'Great team culture',
      });
    });

    const job = result.current.jobs.find((j) => j.identityHash === 'job-1');
    expect(job?.targetSalary).toBe('$230,000');
    expect(job?.userNotes).toBe('Great team culture');
  });

  it('rolls back optimistic update and sets error when server patch fails without silent option', async () => {
    vi.mocked(apiClient.updateTrackedJobApi).mockRejectedValueOnce(
      new Error('Failed to save patch'),
    );

    const { result } = renderHook(() => useJobPipeline());

    await waitFor(() => {
      expect(result.current.isLoading).toBe(false);
    });

    await act(async () => {
      try {
        await result.current.updateJob('job-1', {
          targetSalary: '$250,000',
        });
      } catch (_) {}
    });

    // Rolled back
    const rolledBack = result.current.jobs.find((j) => j.identityHash === 'job-1');
    expect(rolledBack?.targetSalary).not.toBe('$250,000');
    expect(result.current.error).toContain('Failed to update job: Failed to save patch');
  });

  it('rolls back optimistic update and suppresses error state when silent: true is provided', async () => {
    vi.mocked(apiClient.updateTrackedJobApi).mockRejectedValueOnce(
      new Error('Network error on background sync'),
    );

    const { result } = renderHook(() => useJobPipeline());

    await waitFor(() => {
      expect(result.current.isLoading).toBe(false);
    });

    let caughtError: any;
    await act(async () => {
      try {
        await result.current.updateJob(
          'job-1',
          { isUnread: false },
          { silent: true },
        );
      } catch (err) {
        caughtError = err;
      }
    });

    // Promise still throws for caller inspection
    expect(caughtError).toBeDefined();
    expect(caughtError.message).toBe('Network error on background sync');

    // Rolled back to original state
    const rolledBack = result.current.jobs.find((j) => j.identityHash === 'job-1');
    expect(rolledBack?.isUnread).toBe(mockJob1.isUnread);

    // Error state is NOT set (silent)
    expect(result.current.error).toBeNull();
  });

  it('archives job and rolls back on failure', async () => {
    vi.mocked(apiClient.archiveTrackedJobApi).mockResolvedValueOnce({
      success: true,
      identityHash: 'job-1',
      memoryUpdated: false,
    });

    const { result } = renderHook(() => useJobPipeline());

    await waitFor(() => {
      expect(result.current.isLoading).toBe(false);
    });

    await act(async () => {
      await result.current.archiveJob('job-1', {
        reasonChips: ['comp'],
        note: 'Low comp',
        updateMemory: true,
        permanentDelete: false,
      });
    });

    expect(result.current.jobs.find((j) => j.identityHash === 'job-1')?.stage).toBe('archived');
  });

  it('triggers background discovery and refetches on completion', async () => {
    vi.mocked(apiClient.triggerJobDiscoveryApi).mockResolvedValueOnce({
      success: true,
      executionRecord: {
        jobsDiscoveredCount: 4,
        jobsPersistedCount: 2,
      } as any,
    });

    const { result } = renderHook(() => useJobPipeline());

    await waitFor(() => {
      expect(result.current.isLoading).toBe(false);
    });

    let discoveryResult: any;
    await act(async () => {
      discoveryResult = await result.current.triggerDiscovery();
    });

    expect(discoveryResult.success).toBe(true);
    expect(discoveryResult.message).toContain('2 high-fit matches');
    // refetch called
    expect(apiClient.fetchTrackedJobsApi).toHaveBeenCalledTimes(2);
  });

  it('handles a fetch response without a jobs key', async () => {
    vi.mocked(apiClient.fetchTrackedJobsApi).mockResolvedValueOnce({ total: 0 } as any);

    const { result } = renderHook(() => useJobPipeline());

    await waitFor(() => {
      expect(result.current.isLoading).toBe(false);
    });

    expect(result.current.jobs).toEqual([]);
  });

  it('uses the default message when the load request rejects with an empty error', async () => {
    vi.mocked(apiClient.fetchTrackedJobsApi).mockRejectedValueOnce(new Error());

    const { result } = renderHook(() => useJobPipeline());

    await waitFor(() => {
      expect(result.current.isLoading).toBe(false);
    });

    expect(result.current.error).toBe('Failed to load tracked jobs');
  });

  it('sets PENDING_PRESENTATION when moving a job back to inbox', async () => {
    vi.mocked(apiClient.updateTrackedJobApi).mockResolvedValue({
      ...mockJob1,
      stage: 'inbox',
      presentationStatus: 'PENDING_PRESENTATION' as const,
    });

    const { result } = renderHook(() => useJobPipeline());

    await waitFor(() => {
      expect(result.current.isLoading).toBe(false);
    });

    await act(async () => {
      await result.current.moveJobStage('job-1', 'inbox');
    });

    expect(apiClient.updateTrackedJobApi).toHaveBeenCalledWith('job-1', {
      stage: 'inbox',
      appliedDate: undefined,
      presentationStatus: 'PENDING_PRESENTATION',
    });
  });

  it('rolls back optimistic updateJob patch when the server rejects', async () => {
    vi.mocked(apiClient.updateTrackedJobApi).mockRejectedValueOnce(new Error('update boom'));

    const { result } = renderHook(() => useJobPipeline());

    await waitFor(() => {
      expect(result.current.isLoading).toBe(false);
    });

    await act(async () => {
      try {
        await result.current.updateJob('job-1', { userNotes: 'Should be rolled back' });
      } catch (_) {}
    });

    const job = result.current.jobs.find((j) => j.identityHash === 'job-1');
    expect(job?.userNotes).not.toBe('Should be rolled back');
    expect(result.current.error).toContain('Failed to update job');
  });

  it('restores a soft-archived job when the archive request rejects', async () => {
    vi.mocked(apiClient.archiveTrackedJobApi).mockRejectedValueOnce(new Error('archive boom'));

    const { result } = renderHook(() => useJobPipeline());

    await waitFor(() => {
      expect(result.current.isLoading).toBe(false);
    });

    await act(async () => {
      try {
        await result.current.archiveJob('job-1', {
          reasonChips: ['culture'],
          note: '',
          updateMemory: false,
          permanentDelete: false,
        });
      } catch (_) {}
    });

    const job = result.current.jobs.find((j) => j.identityHash === 'job-1');
    expect(job?.stage).toBe('inbox');
    expect(job?.presentationStatus).not.toBe('DISMISSED');
    expect(result.current.error).toContain('Failed to archive job');
  });

  it('re-appends a permanently deleted job when the archive request rejects', async () => {
    vi.mocked(apiClient.archiveTrackedJobApi).mockRejectedValueOnce(new Error('archive boom'));

    const { result } = renderHook(() => useJobPipeline());

    await waitFor(() => {
      expect(result.current.isLoading).toBe(false);
    });

    await act(async () => {
      try {
        await result.current.archiveJob('job-1', {
          reasonChips: ['tech'],
          note: '',
          updateMemory: true,
          permanentDelete: true,
        });
      } catch (_) {}
    });

    const job = result.current.jobs.find((j) => j.identityHash === 'job-1');
    expect(job?.stage).toBe('inbox');
    expect(result.current.jobs).toHaveLength(2);
  });

  it('does not crash when moving a non-existent job that fails on the server', async () => {
    vi.mocked(apiClient.updateTrackedJobApi).mockRejectedValueOnce(new Error('boom'));

    const { result } = renderHook(() => useJobPipeline());

    await waitFor(() => {
      expect(result.current.isLoading).toBe(false);
    });

    await act(async () => {
      try {
        await result.current.moveJobStage('ghost-job', 'offer');
      } catch (_) {}
    });

    expect(result.current.jobs).toHaveLength(2);
    expect(result.current.error).toContain('Failed to update job stage');
  });

  it('reports zero matches when discovery returns no execution record', async () => {
    vi.mocked(apiClient.triggerJobDiscoveryApi).mockResolvedValueOnce({ success: true } as any);
    vi.mocked(apiClient.fetchTrackedJobsApi).mockResolvedValue({ jobs: [], total: 0 });

    const { result } = renderHook(() => useJobPipeline());

    await waitFor(() => {
      expect(result.current.isLoading).toBe(false);
    });

    let discoveryResult: any;
    await act(async () => {
      discoveryResult = await result.current.triggerDiscovery();
    });

    expect(discoveryResult.message).toContain('0 high-fit matches');
  });

  it('falls back to jobsDiscoveredCount when jobsPersistedCount is null', async () => {
    vi.mocked(apiClient.triggerJobDiscoveryApi).mockResolvedValueOnce({
      success: true,
      executionRecord: { jobsPersistedCount: null, jobsDiscoveredCount: 4 } as any,
    });

    const { result } = renderHook(() => useJobPipeline());

    await waitFor(() => {
      expect(result.current.isLoading).toBe(false);
    });

    let discoveryResult: any;
    await act(async () => {
      discoveryResult = await result.current.triggerDiscovery();
    });

    expect(discoveryResult.message).toContain('4 high-fit matches');
  });

  it('sets error and rethrows when discovery fails', async () => {
    vi.mocked(apiClient.triggerJobDiscoveryApi).mockRejectedValueOnce(new Error('discovery boom'));

    const { result } = renderHook(() => useJobPipeline());

    await waitFor(() => {
      expect(result.current.isLoading).toBe(false);
    });

    let threw = false;
    await act(async () => {
      try {
        await result.current.triggerDiscovery();
      } catch {
        threw = true;
      }
    });

    expect(threw).toBe(true);
    expect(result.current.error).toBe('discovery boom');
  });

  describe('Phase 7 US5: togglePunchlistItem (T034 / AGY-272)', () => {
    it('optimistically adds punchlistId and calls apiClient.toggleJobPunchlistApi', async () => {
      vi.mocked(apiClient.toggleJobPunchlistApi).mockResolvedValueOnce({
        identityHash: 'job-1',
        simulationProgress: {
          completedPunchlistIds: ['punch-1'],
          updatedAt: '2026-10-18T10:00:00.000Z',
        },
      });

      const { result } = renderHook(() => useJobPipeline());
      await waitFor(() => expect(result.current.isLoading).toBe(false));

      await act(async () => {
        await result.current.togglePunchlistItem('job-1', 'punch-1', true);
      });

      expect(apiClient.toggleJobPunchlistApi).toHaveBeenCalledWith('job-1', 'punch-1', true);
      const updated = result.current.jobs.find((j) => j.identityHash === 'job-1');
      expect(updated?.simulationProgress?.completedPunchlistIds).toContain('punch-1');
    });

    it('rolls back on toggle error and sets error state', async () => {
      vi.mocked(apiClient.toggleJobPunchlistApi).mockRejectedValueOnce(
        new Error('Toggle punchlist network failure'),
      );

      const { result } = renderHook(() => useJobPipeline());
      await waitFor(() => expect(result.current.isLoading).toBe(false));

      let threw = false;
      await act(async () => {
        try {
          await result.current.togglePunchlistItem('job-1', 'punch-1', true);
        } catch {
          threw = true;
        }
      });

      expect(threw).toBe(true);
      expect(result.current.error).toContain('Failed to toggle punchlist item');
      const target = result.current.jobs.find((j) => j.identityHash === 'job-1');
      expect(target?.simulationProgress?.completedPunchlistIds).toEqual(
        mockJob1.simulationProgress?.completedPunchlistIds || [],
      );
    });
  });

  describe('Phase 7 US5: resimulateJob (T034 / AGY-272)', () => {
    it('calls apiClient.resimulateTrackedJobApi and commits updated simulation', async () => {
      const updatedSimulation = {
        jobId: 'job-1',
        verdict: 'direct_match' as const,
        evaluationMode: 'full_jev' as const,
        needsResimulation: false,
        substantiveScore: 92,
        functionalDepthLevel: 4 as const,
        verdictRationale: 'Direct match after resume refresh',
        boardPlacementReason: 'Strong match',
        dimensionalBreakdown: {
          roleAlignmentPoints: 50,
          functionalDepthPoints: 42,
          locationStatus: 'pass' as const,
          compensationStatus: 'pass' as const,
        },
        atsScreenDiagnosis: {
          isVulnerable: false,
          missingKeywords: [],
          guidance: 'Guidance',
        },
        tailoringPunchlist: [],
        simulatedAt: '2026-10-18T10:00:00.000Z',
        simulationVersion: 'jev-1.0.0',
      };

      vi.mocked(apiClient.resimulateTrackedJobApi).mockResolvedValueOnce({
        identityHash: 'job-1',
        simulation: updatedSimulation,
        simulationProgress: {
          completedPunchlistIds: [],
          updatedAt: '2026-10-18T10:00:00.000Z',
        },
      });

      const { result } = renderHook(() => useJobPipeline());
      await waitFor(() => expect(result.current.isLoading).toBe(false));

      await act(async () => {
        await result.current.resimulateJob('job-1');
      });

      expect(apiClient.resimulateTrackedJobApi).toHaveBeenCalledWith('job-1');
      const updated = result.current.jobs.find((j) => j.identityHash === 'job-1');
      expect(updated?.simulation).toEqual(updatedSimulation);
      expect(updated?.simulationProgress?.completedPunchlistIds).toEqual([]);
      expect(updated?.needsResimulation).toBe(false);
    });
  });

  describe('Phase 7 US5: verdict & mismatch filtering (T034 / AGY-272)', () => {
    it('refetches when verdictFilter or includeMismatches changes', async () => {
      const { result } = renderHook(() => useJobPipeline());
      await waitFor(() => expect(result.current.isLoading).toBe(false));

      act(() => {
        result.current.setVerdictFilter('direct_match');
      });

      await waitFor(() => {
        expect(apiClient.fetchTrackedJobsApi).toHaveBeenCalledWith(
          expect.objectContaining({ verdict: 'direct_match', includeMismatches: true }),
        );
      });

      act(() => {
        result.current.setIncludeMismatches(false);
      });

      await waitFor(() => {
        expect(apiClient.fetchTrackedJobsApi).toHaveBeenCalledWith(
          expect.objectContaining({ includeMismatches: false }),
        );
      });
    });
  });
});

