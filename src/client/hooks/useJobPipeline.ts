import { useState, useEffect, useCallback, useRef } from 'react';
import {
  TrackedJobApplication,
  TrackedJobApplicationPatch,
  PipelineStage,
  ArchiveFeedback,
} from '../types/jobs';
import {
  fetchTrackedJobsApi,
  updateTrackedJobApi,
  archiveTrackedJobApi,
  triggerJobDiscoveryApi,
  reverifyTrackedJobsApi,
} from '../lib/apiClient';

export interface UpdateJobOptions {
  silent?: boolean;
}

export interface UseJobPipelineReturn {
  jobs: TrackedJobApplication[];
  isLoading: boolean;
  error: string | null;
  moveJobStage: (jobId: string, newStage: PipelineStage) => Promise<void>;
  updateJob: (
    jobId: string,
    patch: TrackedJobApplicationPatch,
    options?: UpdateJobOptions,
  ) => Promise<TrackedJobApplication>;
  archiveJob: (
    jobId: string,
    feedback: ArchiveFeedback,
  ) => Promise<{ success: boolean; identityHash: string; memoryUpdated: boolean; exclusionsAppended?: string[] }>;

  triggerDiscovery: () => Promise<{ success: boolean; message: string; tone: 'info' | 'warning' }>;
  reverifyJobs: (targetIdentityHash?: string) => Promise<{
    scanned: number;
    staleCount: number;
    reactivatedCount: number;
  }>;
  refetch: () => Promise<void>;
  clearError: () => void;
}

export function useJobPipeline(initialJobs: TrackedJobApplication[] = []): UseJobPipelineReturn {
  const [jobs, setJobs] = useState<TrackedJobApplication[]>(initialJobs);
  const jobsRef = useRef<TrackedJobApplication[]>(initialJobs);
  const [isLoading, setIsLoading] = useState<boolean>(initialJobs.length === 0);
  const [error, setError] = useState<string | null>(null);

  // Keep jobsRef synchronously in sync with jobs state
  useEffect(() => {
    jobsRef.current = jobs;
  }, [jobs]);

  const fetchJobs = useCallback(async () => {
    try {
      if (jobsRef.current.length === 0) {
        setIsLoading(true);
      }
      setError(null);
      const data = await fetchTrackedJobsApi();
      const loaded = data.jobs || [];
      jobsRef.current = loaded;
      setJobs(loaded);
    } catch (err: any) {
      setError(err.message || 'Failed to load tracked jobs');
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchJobs();
  }, [fetchJobs]);

  const moveJobStage = useCallback(
    async (jobId: string, newStage: PipelineStage) => {
      const currentJobs = jobsRef.current;
      const target = currentJobs.find((j) => j.identityHash === jobId);

      let autoAppliedDate: string | undefined = undefined;
      if (newStage === 'applied' && target && !target.appliedDate) {
        autoAppliedDate = new Date().toISOString();
      }

      const nextPresentationStatus =
        newStage === 'inbox' ? ('PENDING_PRESENTATION' as const) : ('PRESENTED' as const);

      // Synchronous optimistic update (<50ms budget)
      const optimisticJobs = currentJobs.map((job) =>
        job.identityHash === jobId
          ? {
              ...job,
              stage: newStage,
              appliedDate: autoAppliedDate || job.appliedDate,
              presentationStatus: nextPresentationStatus,
              lastUpdated: new Date().toISOString(),
            }
          : job,
      );

      jobsRef.current = optimisticJobs;
      setJobs(optimisticJobs);

      try {
        const serverUpdated = await updateTrackedJobApi(jobId, {
          stage: newStage,
          appliedDate: autoAppliedDate,
          presentationStatus: nextPresentationStatus,
        });
        const committedJobs = jobsRef.current.map((job) =>
          job.identityHash === jobId ? serverUpdated : job,
        );
        jobsRef.current = committedJobs;
        setJobs(committedJobs);
      } catch (err: any) {
        // Rollback only the target job to prevent clobbering concurrent moves
        if (target) {
          const rolledBackJobs = jobsRef.current.map((j) =>
            j.identityHash === jobId ? target : j,
          );
          jobsRef.current = rolledBackJobs;
          setJobs(rolledBackJobs);
        }
        const errMsg = `Failed to update job stage: ${err.message || 'Network error'}. Rolled back changes.`;
        setError(errMsg);
        throw err;
      }
    },
    [],
  );

  const updateJob = useCallback(
    async (jobId: string, patch: TrackedJobApplicationPatch, options?: UpdateJobOptions) => {
      const currentJobs = jobsRef.current;
      const target = currentJobs.find((j) => j.identityHash === jobId);

      // Synchronous optimistic update
      const optimisticJobs = currentJobs.map((job) =>
        job.identityHash === jobId
          ? {
              ...job,
              ...patch,
              lastUpdated: new Date().toISOString(),
            }
          : job,
      );

      jobsRef.current = optimisticJobs;
      setJobs(optimisticJobs);

      try {
        const serverUpdated = await updateTrackedJobApi(jobId, patch);
        const committedJobs = jobsRef.current.map((job) =>
          job.identityHash === jobId ? serverUpdated : job,
        );
        jobsRef.current = committedJobs;
        setJobs(committedJobs);
        return serverUpdated;
      } catch (err: any) {
        // Rollback only the target job on failure
        if (target) {
          const rolledBackJobs = jobsRef.current.map((j) =>
            j.identityHash === jobId ? target : j,
          );
          jobsRef.current = rolledBackJobs;
          setJobs(rolledBackJobs);
        }
        if (!options?.silent) {
          const errMsg = `Failed to update job: ${err.message || 'Network error'}. Rolled back changes.`;
          setError(errMsg);
        }
        throw err;
      }
    },
    [],
  );

  const archiveJob = useCallback(
    async (jobId: string, feedback: ArchiveFeedback) => {
      const currentJobs = jobsRef.current;
      const target = currentJobs.find((j) => j.identityHash === jobId);

      // Synchronous optimistic update
      let optimisticJobs: TrackedJobApplication[];
      if (feedback.permanentDelete) {
        optimisticJobs = currentJobs.filter((j) => j.identityHash !== jobId);
      } else {
        optimisticJobs = currentJobs.map((job) =>
          job.identityHash === jobId
            ? {
                ...job,
                stage: 'archived' as const,
                presentationStatus: 'DISMISSED' as const,
                lastUpdated: new Date().toISOString(),
              }
            : job,
        );
      }

      jobsRef.current = optimisticJobs;
      setJobs(optimisticJobs);

      try {
        const result = await archiveTrackedJobApi(jobId, feedback);
        return result;
      } catch (err: any) {

        // Rollback only the target job on failure
        if (target) {
          const exists = jobsRef.current.some((j) => j.identityHash === jobId);
          const rolledBackJobs = exists
            ? jobsRef.current.map((j) => (j.identityHash === jobId ? target : j))
            : [...jobsRef.current, target];
          jobsRef.current = rolledBackJobs;
          setJobs(rolledBackJobs);
        }
        const errMsg = `Failed to archive job: ${err.message || 'Network error'}. Rolled back changes.`;
        setError(errMsg);
        throw err;
      }
    },
    [],
  );

  const triggerDiscovery = useCallback(async () => {
    try {
      const result = await triggerJobDiscoveryApi({ forceRun: true });
      const record = result.executionRecord || {};
      const count = record.jobsPersistedCount ?? record.jobsDiscoveredCount ?? 0;
      const { zeroYieldReason, loopTrace } = (record.diagnostics as any) ?? {};
      const discoveredCount = record.jobsDiscoveredCount ?? 0;
      // `jobsDiscoveredCount` is a raw pre-freshness, pre-dedup scrape total, so it cannot
      // support "already on your board". The count the dedup step actually dropped is the
      // gap between fresh candidates and the ones that reached scoring.
      const dedupedCount = (loopTrace ?? []).reduce(
        (n: number, t: any) =>
          n + Math.max(0, (t.freshCandidatesCount ?? 0) - (t.unreturnedCandidatesCount ?? 0)),
        0,
      );

      const message =
        zeroYieldReason === 'MISSING_RESUME_EVIDENCE'
          ? 'Add a resume to start matching'
          : zeroYieldReason === 'JEV_UNAVAILABLE'
            ? 'Scoring service unavailable — try again shortly'
            : zeroYieldReason === 'ALL_PREVIOUSLY_RETURNED'
              ? `No new matches — all ${dedupedCount} were already on your board`
              : count === 0
                ? `Evaluated ${discoveredCount}, none cleared the bar`
                : `Artemis completed discovery: ${count} high-fit matches in Inbox.`;

      await fetchJobs();
      return {
        success: true,
        message,
        tone: (
          zeroYieldReason === 'JEV_UNAVAILABLE' || zeroYieldReason === 'MISSING_RESUME_EVIDENCE'
            ? 'warning'
            : 'info'
        ) as 'info' | 'warning',
      };
    } catch (err: any) {
      const msg = err.message || 'Discovery run failed';
      setError(msg);
      throw err;
    }
  }, [fetchJobs]);

  const reverifyJobs = useCallback(
    async (targetIdentityHash?: string) => {
      try {
        setError(null);
        const result = await reverifyTrackedJobsApi({ targetIdentityHash });
        await fetchJobs();
        return {
          scanned: result.scanned,
          staleCount: result.staleCount,
          reactivatedCount: result.reactivatedCount,
        };
      } catch (err: any) {
        const msg = err.message || 'Reverification failed';
        setError(msg);
        throw err;
      }
    },
    [fetchJobs],
  );

  const clearError = useCallback(() => setError(null), []);

  return {
    jobs,
    isLoading,
    error,
    moveJobStage,
    updateJob,
    archiveJob,
    triggerDiscovery,
    reverifyJobs,
    refetch: fetchJobs,
    clearError,
  };
}
