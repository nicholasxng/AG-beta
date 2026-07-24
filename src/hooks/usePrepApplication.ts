import { useState } from "react";
import { progressStore } from "../lib/ProgressStore";
import { resumeWorkflowJsonApi } from "../lib/apiClient";
import type { ApplicationMapping, AgentConfig, Step } from "../types";

export interface UsePrepApplicationParams {
  applicationConfig: AgentConfig;
  workflowThreadId: string | null;
  setCurrentStep: (step: Step) => void;
  setError: (err: string | null) => void;
}

export interface UsePrepApplicationResult {
  applicationMapping: ApplicationMapping | null;
  setApplicationMapping: React.Dispatch<React.SetStateAction<ApplicationMapping | null>>;
  prepApplication: () => Promise<void>;
  resetPrepApplication: () => void;
}

/**
 * Manages the preparation of application mapping data (e.g., custom questions and answers)
 * via the resumeWorkflowJsonApi.
 */
export function usePrepApplication({
  applicationConfig,
  workflowThreadId,
  setCurrentStep,
  setError,
}: UsePrepApplicationParams): UsePrepApplicationResult {
  const [applicationMapping, setApplicationMapping] = useState<ApplicationMapping | null>(null);

  const prepApplication = async () => {
    progressStore.setState({
      isProcessing: true,
      logs: ["Preparing specialized application data..."],
      progress: 15,
      status: "Generating application field mapping...",
      estimatedTime: "~12s",
    });
    setError(null);

    try {
      const result = await resumeWorkflowJsonApi({
        thread_id: workflowThreadId,
        llmConfig: {
          primaryModel: applicationConfig.model,
          fallbackModel: applicationConfig.fallbackModel,
          useFallback: false,
          temperature: applicationConfig.temperature,
          thinkingLevel: applicationConfig.thinkingLevel,
        },
      });
      setApplicationMapping(result.applicationMapping);
      progressStore.setState((prev) => ({
        logs: [...prev.logs, "Application data ready."],
      }));
      setCurrentStep("application");
    } catch (err: any) {
      setError(err.message);
    } finally {
      progressStore.setState({ isProcessing: false });
    }
  };

  const resetPrepApplication = () => {
    setApplicationMapping(null);
  };

  return {
    applicationMapping,
    setApplicationMapping,
    prepApplication,
    resetPrepApplication,
  };
}
