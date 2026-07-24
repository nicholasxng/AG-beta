import { useState } from "react";
import { progressStore } from "../lib/ProgressStore";
import { startWorkflowStreamingApi } from "../lib/apiClient";
import {
  setDoc,
  doc,
  serverTimestamp,
} from "firebase/firestore";
import { db } from "../lib/auth";
import type { User } from "firebase/auth";
import { handleFirestoreError, OperationType } from "../lib/firestoreErrors";
import type { Job, Assessment, AgentConfig, Step } from "../types";
import { getJobId } from "../lib/jobUtils";

export interface UseAssessmentParams {
  user: User | null;
  token: string | null;
  assessmentConfig: AgentConfig;
  workflowThreadId: string | null;
  setWorkflowThreadId: (id: string) => void;
  background: string;
  setCurrentStep: (step: Step) => void;
  setError: (err: string | null) => void;
  onAfterAssessment?: () => void;
}

export interface UseAssessmentResult {
  assessedJobs: Job[];
  setAssessedJobs: React.Dispatch<React.SetStateAction<Job[]>>;
  assessments: Assessment[];
  setAssessments: React.Dispatch<React.SetStateAction<Assessment[]>>;
  assessSpecificJob: (job: Job) => Promise<void>;
  resetAssessment: () => void;
}

/**
 * Drives the AI assessment workflow: streams assessment via SSE, marks the
 * job as seen in Firestore (with localStorage fallback), and transitions
 * the workflow step to 'assessment'.
 */
export function useAssessment({
  user,
  token,
  assessmentConfig,
  workflowThreadId,
  setWorkflowThreadId,
  background,
  setCurrentStep,
  setError,
  onAfterAssessment,
}: UseAssessmentParams): UseAssessmentResult {
  const [assessedJobs, setAssessedJobs] = useState<Job[]>([]);
  const [assessments, setAssessments] = useState<Assessment[]>([]);

  const assessSpecificJob = async (job: Job) => {
    if (!background) {
      setError("Please provide your background first.");
      return;
    }
    progressStore.setState({
      isProcessing: true,
      logs: [`Assessing match for ${job.title}...`],
      progress: 5,
      status: "Reading job details...",
      estimatedTime: "~20s",
    });
    setError(null);

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 180000);

    const newThreadId = crypto.randomUUID();
    setWorkflowThreadId(newThreadId);

    try {
      const result = await startWorkflowStreamingApi(
        {
          thread_id: newThreadId,
          background,
          jobs: [job],
          llmConfig: {
            primaryModel: assessmentConfig.model,
            fallbackModel: assessmentConfig.fallbackModel,
            useFallback: false,
            temperature: assessmentConfig.temperature,
            thinkingLevel: assessmentConfig.thinkingLevel,
          },
        },
        controller.signal,
        (chunk: string) => {
          progressStore.setState((prev) => {
            let lastText = prev.logs[prev.logs.length - 1] || "";
            if (lastText.startsWith("STREAM:")) {
              lastText += chunk;
            } else {
              return {
                progress: Math.min(prev.progress + 0.3, 90),
                status: "AI is analyzing alignment...",
                logs: [...prev.logs, "STREAM:" + chunk],
              };
            }
            return {
              progress: Math.min(prev.progress + 0.3, 90),
              status: "AI is analyzing alignment...",
              logs: [...prev.logs.slice(0, prev.logs.length - 1), lastText],
            };
          });
        }
      );

      clearTimeout(timeoutId);

      if (!result) throw new Error("Connection closed abruptly.");
      if (result.error) throw new Error(result.error);

      // Mark job as seen — Firestore with localStorage fallback
      const jobId = getJobId(job);

      try {
        try {
          await Promise.race([
            setDoc(doc(db, "seen_jobs", `${user?.uid}_${jobId}`), {
              jobId,
              userId: user?.uid,
              status: "assessed",
              processedAt: serverTimestamp(),
            }),
            new Promise((_, reject) =>
              setTimeout(
                () => reject(new Error("Firestore seen_jobs setDoc timed out")),
                3000
              )
            ),
          ]);
        } catch (innerErr) {
          handleFirestoreError(
            innerErr,
            OperationType.WRITE,
            `seen_jobs/${user?.uid}_${jobId}`
          );
        }
      } catch (e: any) {
        try {
          const localSeen = JSON.parse(
            localStorage.getItem(`recruiter_seen_jobs_${user?.uid}`) || "[]"
          );
          if (!localSeen.includes(jobId)) {
            localSeen.push(jobId);
            localStorage.setItem(
              `recruiter_seen_jobs_${user?.uid}`,
              JSON.stringify(localSeen)
            );
          }
        } catch (err) {}
      }

      setAssessedJobs(result.jobs || [job]);
      setAssessments(result.assessments);
      setCurrentStep("assessment");
      progressStore.setState(() => ({ logs: ["Assessment complete!"] }));
      onAfterAssessment?.();
    } catch (err: any) {
      setError(err.message);
    } finally {
      progressStore.setState({ isProcessing: false });
    }
  };

  const resetAssessment = () => {
    setAssessedJobs([]);
    setAssessments([]);
  };

  return {
    assessedJobs,
    setAssessedJobs,
    assessments,
    setAssessments,
    assessSpecificJob,
    resetAssessment,
  };
}
