import { useState } from "react";
import { progressStore } from "../lib/ProgressStore";
import { fetchJobsApi } from "../lib/apiClient";
import {
  collection,
  query,
  where,
  getDocs,
  QueryDocumentSnapshot,
  DocumentData,
} from "firebase/firestore";
import { db } from "../lib/auth";
import type { User } from "firebase/auth";
import { handleFirestoreError, OperationType } from "../lib/firestoreErrors";
import type { Job } from "../types";

export interface UseJobFeedParams {
  user: User | null;
  token: string | null;
  sheetId: string;
  docId: string;
  saveSettings: (sheetId: string, docId: string) => void;
  setError: (error: string | null) => void;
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
 * Manages the job feed list: fetching from Google Sheets, filtering seen jobs
 * via Firestore (with localStorage fallback), and paginating the visible set.
 */
export function useJobFeed({
  user,
  token,
  sheetId,
  docId,
  saveSettings,
  setError,
}: UseJobFeedParams): UseJobFeedResult {
  const [jobs, setJobs] = useState<Job[]>([]);
  const [allUnseenJobs, setAllUnseenJobs] = useState<Job[]>([]);
  const [visibleJobsCount, setVisibleJobsCount] = useState(5);

  const getJobId = (job: Job): string => {
    return `${job.company || "unknown"}-${job.title || "untitled"}`
      .replace(/[^a-zA-Z0-9]/g, "-")
      .toLowerCase()
      .slice(0, 100);
  };

  const refreshJobs = async () => {
    if (!sheetId) {
      setError("Please provide a Google Sheet ID.");
      progressStore.setState({ isFetchingJobs: false });
      return;
    }
    progressStore.setState({
      isFetchingJobs: true,
      logs: ["Refreshing jobs from Google Sheet..."],
    });
    setError(null);

    try {
      const data = await fetchJobsApi(sheetId, token!);
      const { jobs: fetchedJobs } = data;

      const seenJobIds = new Set<string>();

      // Firestore seen_jobs read with timeout
      try {
        const q = query(
          collection(db, "seen_jobs"),
          where("userId", "==", user?.uid)
        );
        let querySnapshot;
        try {
          querySnapshot = await Promise.race([
            getDocs(q),
            new Promise<any>((_, reject) =>
              setTimeout(
                () => reject(new Error("Firestore seen_jobs fetch timed out")),
                3000
              )
            ),
          ]);
        } catch (innerErr) {
          handleFirestoreError(innerErr, OperationType.LIST, "seen_jobs");
        }

        if (querySnapshot && querySnapshot.docs) {
          querySnapshot.docs.forEach(
            (docSnap: QueryDocumentSnapshot<DocumentData>) => {
              const jId = docSnap.data().jobId;
              if (jId) seenJobIds.add(jId);
            }
          );
        }
      } catch (err: any) {
        console.warn(
          "Soft-failed to retrieve seen jobs from Firestore, using local storage fallback:",
          err.message
        );
      }

      // Merge localStorage fallback
      try {
        const localSeen = JSON.parse(
          localStorage.getItem(`recruiter_seen_jobs_${user?.uid}`) || "[]"
        );
        localSeen.forEach((id: string) => seenJobIds.add(id));
      } catch (e) {
        console.error("Local storage seen jobs parse fail:", e);
      }

      const newJobs = fetchedJobs.filter(
        (job: any) => !seenJobIds.has(getJobId(job))
      );
      setAllUnseenJobs(newJobs);
      setJobs(newJobs.slice(0, 5));
      setVisibleJobsCount(5);
      progressStore.setState((prev) => ({
        logs: [
          ...prev.logs,
          `Showing next ${Math.min(5, newJobs.length)} opportunities.`,
        ],
      }));
      saveSettings(sheetId, docId);
    } catch (err: any) {
      setError(err.message);
    } finally {
      progressStore.setState({ isFetchingJobs: false });
    }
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
