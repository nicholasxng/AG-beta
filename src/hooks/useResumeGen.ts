import { useState } from "react";
import { progressStore } from "../lib/ProgressStore";
import { resumeWorkflowStreamingApi, createGoogleDocApi } from "../lib/apiClient";
import type { Job, AgentConfig, Step } from "../types";

export interface UseResumeGenParams {
  token: string | null;
  writerConfig: AgentConfig;
  workflowThreadId: string | null;
  assessedJobs: Job[];
  setCurrentStep: (step: Step) => void;
  setError: (err: string | null) => void;
}

export interface UseResumeGenResult {
  generatedResume: string;
  setGeneratedResume: React.Dispatch<React.SetStateAction<string>>;
  selectedJobIndex: number | null;
  setSelectedJobIndex: React.Dispatch<React.SetStateAction<number | null>>;
  generateResume: (index: number) => Promise<void>;
  exportToGoogleDocs: () => Promise<void>;
  resetResumeGen: () => void;
}

/**
 * Manages generating a tailored resume using SSE streaming and exporting it to Google Docs.
 */
export function useResumeGen({
  token,
  writerConfig,
  workflowThreadId,
  assessedJobs,
  setCurrentStep,
  setError,
}: UseResumeGenParams): UseResumeGenResult {
  const [generatedResume, setGeneratedResume] = useState("");
  const [selectedJobIndex, setSelectedJobIndex] = useState<number | null>(null);

  const generateResume = async (index: number) => {
    setSelectedJobIndex(index);
    progressStore.setState({
      isProcessing: true,
      logs: ["Tailoring resume for specific job..."],
      progress: 10,
      status: "Tailoring resume bullets...",
      estimatedTime: "~20s",
    });
    setError(null);

    try {
      const result = await resumeWorkflowStreamingApi(
        {
          thread_id: workflowThreadId,
          stateUpdates: { selectedJobIndex: index },
          llmConfig: {
            primaryModel: writerConfig.model,
            fallbackModel: writerConfig.fallbackModel,
            useFallback: false,
            temperature: writerConfig.temperature,
            thinkingLevel: writerConfig.thinkingLevel,
          },
        },
        (chunk: string) => {
          progressStore.setState((prev) => {
            let lastText = prev.logs[prev.logs.length - 1] || "";
            if (lastText.startsWith("STREAM:")) {
              lastText += chunk;
            } else {
              return {
                progress: Math.min(prev.progress + 0.3, 90),
                status: "Drafting tailored resume...",
                logs: [...prev.logs, "STREAM:" + chunk],
              };
            }
            return {
              progress: Math.min(prev.progress + 0.3, 90),
              status: "Drafting tailored resume...",
              logs: [...prev.logs.slice(0, prev.logs.length - 1), lastText],
            };
          });
        }
      );

      if (!result) throw new Error("Connection closed abruptly.");
      if (result.error) throw new Error(result.error);

      setGeneratedResume(result.generatedResume);
      progressStore.setState((prev) => ({
        logs: [...prev.logs, "Resume generated successfully."],
      }));
      setCurrentStep("resume");
    } catch (err: any) {
      setError(err.message);
    } finally {
      progressStore.setState({ isProcessing: false });
    }
  };

  const exportToGoogleDocs = async () => {
    if (selectedJobIndex === null || !generatedResume) return;
    progressStore.setState({
      isExporting: true,
      logs: ["Creating Google Doc..."],
      progress: 20,
      status: "Syncing with Google Drive...",
      estimatedTime: "~10s",
    });

    const job = assessedJobs[selectedJobIndex];
    const title = `Resume - ${job?.company || "Tailored"}`;

    try {
      const data = await createGoogleDocApi(title, generatedResume || "", token!);
      progressStore.setState((prev) => ({
        logs: [...prev.logs, "Google Doc created successfully!"],
      }));
      window.open(`https://docs.google.com/document/d/${data.documentId}/edit`, "_blank");
    } catch (err: any) {
      setError(`Failed to export: ${err.message}`);
    } finally {
      progressStore.setState({ isExporting: false });
    }
  };

  const resetResumeGen = () => {
    setGeneratedResume("");
    setSelectedJobIndex(null);
  };

  return {
    generatedResume,
    setGeneratedResume,
    selectedJobIndex,
    setSelectedJobIndex,
    generateResume,
    exportToGoogleDocs,
    resetResumeGen,
  };
}
