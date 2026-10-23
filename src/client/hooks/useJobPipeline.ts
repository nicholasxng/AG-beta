import { useState, useEffect, useCallback, useRef } from 'react';
import {
  TrackedJobApplication,
  TrackedJobApplicationPatch,
  PipelineStage,
  ArchiveFeedback,
  SimulationVerdict,
  ApplicationSimulation,
  SimulationProgress,
} from '../types/jobs';
import {
  fetchTrackedJobsApi,
  updateTrackedJobApi,
  archiveTrackedJobApi,
  triggerJobDiscoveryApi,
  toggleJobPunchlistApi,
  resimulateTrackedJobApi,
} from '../lib/apiClient';

export interface UpdateJobOptions {
  silent?: boolean;
}

export interface UseJobPipelineOptions {
  includeMismatches?: boolean;
  verdict?: SimulationVerdict | 'all';
}

export interface UseJobPipelineReturn {
  jobs: TrackedJobApplication[];
  isLoading: boolean;
  error: string | null;
  counts: {
    total: number;
    totalCount: number;
    qualifyingCount: number;
    mismatchCount: number;
    pendingResimulationCount: number;
  };
  verdictFilter: SimulationVerdict | 'all';
  setVerdictFilter: (verdict: SimulationVerdict | 'all') => void;
  includeMismatches: boolean;
  setIncludeMismatches: (include: boolean) => void;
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
  togglePunchlistItem: (jobId: string, punchlistId: string, completed: boolean) => Promise<void>;
  resimulateJob: (jobId: string) => Promise<{
    identityHash: string;
    simulation: ApplicationSimulation;
    simulationProgress: SimulationProgress;
  }>;
  triggerDiscovery: () => Promise<{ success: boolean; message: string }>;
  refetch: () => Promise<void>;
  clearError: () => void;
}

export function useJobPipeline(
  initialJobs: TrackedJobApplication[] = [],
  options?: UseJobPipelineOptions,
): UseJobPipelineReturn {
  const [jobs, setJobs] = useState<TrackedJobApplication[]>(initialJobs);
  const jobsRef = useRef<TrackedJobApplication[]>(initialJobs);
  const [isLoading, setIsLoading] = useState<boolean>(initialJobs.length === 0);
  const [error, setError] = useState<string | null>(null);

  const [verdictFilter, setVerdictFilter] = useState<SimulationVerdict | 'all'>(
    options?.verdict ?? 'all',
  );
  const [includeMismatches, setIncludeMismatches] = useState<boolean>(
    options?.includeMismatches ?? true,
  );

  const [counts, setCounts] = useState({
    total: initialJobs.length,
    totalCount: initialJobs.length,
    qualifyingCount: initialJobs.filter(
      (j) => j.simulation && j.simulation.verdict !== 'mismatch',
    ).length,
    mismatchCount: initialJobs.filter(
      (j) => j.simulation?.verdict === 'mismatch',
    ).length,
    pendingResimulationCount: initialJobs.filter(
      (j) =>
        j.needsResimulation === true ||
        j.simulation?.needsResimulation === true ||
        j.simulation === undefined ||
        j.simulation?.evaluationMode === 'provisional_no_resume' ||
        j.simulation?.evaluationMode === 'heuristic_fallback',
    ).length,
  });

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
      const data = await fetchTrackedJobsApi({
        includeMismatches,
        verdict: verdictFilter !== 'all' ? verdictFilter : undefined,
      });
      const loaded = data.jobs || [];
      jobsRef.current = loaded;
      setJobs(loaded);
      setCounts({
        total: data.total ?? loaded.length,
        totalCount: data.totalCount ?? data.total ?? loaded.length,
        qualifyingCount:
          data.qualifyingCount ??
          loaded.filter((j) => j.simulation && j.simulation.verdict !== 'mismatch').length,
        mismatchCount:
          data.mismatchCount ??
          loaded.filter((j) => j.simulation?.verdict === 'mismatch').length,
        pendingResimulationCount:
          data.pendingResimulationCount ??
          loaded.filter(
            (j) =>
              j.needsResimulation === true ||
              j.simulation?.needsResimulation === true ||
              j.simulation === undefined ||
              j.simulation?.evaluationMode === 'provisional_no_resume' ||
              j.simulation?.evaluationMode === 'heuristic_fallback',
          ).length,
      });
    } catch (err: any) {
      setError(err.message || 'Failed to load tracked jobs');
    } finally {
      setIsLoading(false);
    }
  }, [includeMismatches, verdictFilter]);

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
    async (
      jobId: string,
      patch: TrackedJobApplicationPatch,
      options?: UpdateJobOptions,
    ) => {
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

  const togglePunchlistItem = useCallback(
    async (jobId: string, punchlistId: string, completed: boolean) => {
      const currentJobs = jobsRef.current;
      const target = currentJobs.find((j) => j.identityHash === jobId);
      if (!target) return;

      const currentProgress = target.simulationProgress || {
        completedPunchlistIds: [],
        updatedAt: new Date().toISOString(),
      };
      const prevCompleted = currentProgress.completedPunchlistIds || [];
      const nextCompleted = completed
        ? prevCompleted.includes(punchlistId)
          ? prevCompleted
          : [...prevCompleted, punchlistId]
        : prevCompleted.filter((id) => id !== punchlistId);

      // Synchronous optimistic update
      const optimisticJobs = currentJobs.map((job) =>
        job.identityHash === jobId
          ? {
              ...job,
              simulationProgress: {
                completedPunchlistIds: nextCompleted,
                updatedAt: new Date().toISOString(),
              },
            }
          : job,
      );

      jobsRef.current = optimisticJobs;
      setJobs(optimisticJobs);

      try {
        const response = await toggleJobPunchlistApi(jobId, punchlistId, completed);
        const committedJobs = jobsRef.current.map((job) =>
          job.identityHash === jobId
            ? {
                ...job,
                simulationProgress: response.simulationProgress,
              }
            : job,
        );
        jobsRef.current = committedJobs;
        setJobs(committedJobs);
      } catch (err: any) {
        // Rollback only target job on failure
        const rolledBackJobs = jobsRef.current.map((job) =>
          job.identityHash === jobId ? target : job,
        );
        jobsRef.current = rolledBackJobs;
        setJobs(rolledBackJobs);
        const errMsg = `Failed to toggle punchlist item: ${err.message || 'Network error'}. Rolled back changes.`;
        setError(errMsg);
        throw err;
      }
    },
    [],
  );

  const resimulateJob = useCallback(
    async (jobId: string) => {
      const currentJobs = jobsRef.current;
      const target = currentJobs.find((j) => j.identityHash === jobId);

      try {
        const response = await resimulateTrackedJobApi(jobId);
        const committedJobs = jobsRef.current.map((job) =>
          job.identityHash === jobId
            ? {
                ...job,
                simulation: response.simulation,
                simulationProgress: response.simulationProgress,
                needsResimulation: response.simulation.needsResimulation,
              }
            : job,
        );
        jobsRef.current = committedJobs;
        setJobs(committedJobs);
        return response;
      } catch (err: any) {
        const errMsg = `Failed to re-simulate job: ${err.message || 'Network error'}.`;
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
      await fetchJobs();
      return {
        success: true,
        message: `Artemis completed discovery: ${count} high-fit matches in Inbox.`,
      };
    } catch (err: any) {
      const msg = err.message || 'Discovery run failed';
      setError(msg);
      throw err;
    }
  }, [fetchJobs]);

  const clearError = useCallback(() => setError(null), []);

  return {
    jobs,
    isLoading,
    error,
    counts,
    verdictFilter,
    setVerdictFilter,
    includeMismatches,
    setIncludeMismatches,
    moveJobStage,
    updateJob,
    archiveJob,
    togglePunchlistItem,
    resimulateJob,
    triggerDiscovery,
    refetch: fetchJobs,
    clearError,
  };
}
