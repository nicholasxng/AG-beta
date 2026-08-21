import { useState } from 'react';
import type { User } from 'firebase/auth';
import type { Job } from '../types';
import { getJobId } from '@/shared/lib/jobUtils';

export interface UseJobFeedParams {
  user?: User | null;
  setError?: (error: string | null) => void;
}

export interface UseJobFeedResult {
  jobs: Job[];
  setJobs: React.Dispatch<React.SetStateAction<Job[]>>;
  allUnseenJobs: Job[];
  refreshJobs: () => Promise<void>;
  loadMoreJobs: () => void;
  getJobId: (job: Job) => string;
  resetJobFeed: () => void;
}

/**
 * Manages the job feed list state: maintains visible jobs, unseen jobs scaffolding,
 * and job identifier utilities for the matching engine.
 */
export function useJobFeed({
  user,
  setError,
}: UseJobFeedParams = {}): UseJobFeedResult {
  const [jobs, setJobs] = useState<Job[]>([]);
  const [allUnseenJobs, setAllUnseenJobs] = useState<Job[]>([]);
  const [visibleJobsCount, setVisibleJobsCount] = useState(5);

  const refreshJobs = async () => {
    // Stub for the upcoming Search Aggregator / automated matching engine.
    // Preserves interface contract without making external API calls.
  };

  const loadMoreJobs = () => {
    const nextCount = visibleJobsCount + 5;
    setJobs(allUnseenJobs.slice(0, nextCount));
    setVisibleJobsCount(nextCount);
  };

  const resetJobFeed = () => {
    setJobs([]);
    setAllUnseenJobs([]);
    setVisibleJobsCount(5);
  };

  return {
    jobs,
    setJobs,
    allUnseenJobs,
    refreshJobs,
    loadMoreJobs,
    getJobId,
    resetJobFeed,
  };
}
