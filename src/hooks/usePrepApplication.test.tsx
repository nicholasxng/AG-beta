/**
 * @vitest-environment jsdom
 */
import React from "react";
import { render, screen, act, waitFor } from "@testing-library/react";
import { vi, describe, it, expect, beforeEach } from "vitest";
import { usePrepApplication } from "./usePrepApplication";
import * as apiClient from "../lib/apiClient";

vi.mock("../lib/apiClient");

const mockApplicationConfig = {
  model: "model-1",
  fallbackModel: "fallback-1",
  temperature: 0.5,
  thinkingLevel: "HIGH" as const,
};

function TestHarness() {
  const setCurrentStep = vi.fn();
  const setError = vi.fn();

  const { applicationMapping, prepApplication } = usePrepApplication({
    applicationConfig: mockApplicationConfig,
    workflowThreadId: "thread-123",
    setCurrentStep,
    setError,
  });

  return (
    <div>
      <div data-testid="mapping">{applicationMapping ? "mapped" : "empty"}</div>
      <button data-testid="btn-prep" onClick={prepApplication}>
        Prep
      </button>
    </div>
  );
}

// Stateful harness to observe step and error transitions
function StatefulHarness() {
  const [step, setStep] = React.useState("setup");
  const [error, setError] = React.useState<string | null>(null);

  const { applicationMapping, prepApplication } = usePrepApplication({
    applicationConfig: mockApplicationConfig,
    workflowThreadId: "thread-123",
    setCurrentStep: (s) => setStep(s as string),
    setError,
  });

  return (
    <div>
      <div data-testid="step">{step}</div>
      <div data-testid="error">{error || ""}</div>
      <div data-testid="mapping">{applicationMapping ? "mapped" : "empty"}</div>
      <button data-testid="btn-prep" onClick={prepApplication}>
        Prep
      </button>
    </div>
  );
}

describe("usePrepApplication", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("transitions to application step on success", async () => {
    vi.mocked(apiClient.resumeWorkflowJsonApi).mockResolvedValueOnce({
      applicationMapping: { "Question": "Answer" },
    });

    render(<StatefulHarness />);

    await act(async () => {
      screen.getByTestId("btn-prep").click();
    });

    await waitFor(() => {
      expect(screen.getByTestId("step").textContent).toBe("application");
      expect(screen.getByTestId("mapping").textContent).toBe("mapped");
    });
    
    expect(apiClient.resumeWorkflowJsonApi).toHaveBeenCalledWith({
      thread_id: "thread-123",
      llmConfig: {
        primaryModel: "model-1",
        fallbackModel: "fallback-1",
        useFallback: false,
        temperature: 0.5,
        thinkingLevel: "HIGH",
      },
    });
  });

  it("sets error when API throws", async () => {
    vi.mocked(apiClient.resumeWorkflowJsonApi).mockRejectedValueOnce(
      new Error("API Error")
    );

    render(<StatefulHarness />);

    await act(async () => {
      screen.getByTestId("btn-prep").click();
    });

    await waitFor(() => {
      expect(screen.getByTestId("error").textContent).toBe("API Error");
    });
    expect(screen.getByTestId("step").textContent).toBe("setup");
    expect(screen.getByTestId("mapping").textContent).toBe("empty");
  });
});
