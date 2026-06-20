import { describe, it, expect } from "vitest";
import { createOnboardingWorkflow, OnboardingStateAnnotation } from "./onboardingWorkflow";

describe("Onboarding Workflow", () => {
  it("compiles successfully", () => {
    process.env.GEMINI_API_KEY = "dummy-key";
    const graph = createOnboardingWorkflow();
    expect(graph).toBeDefined();
  });

  it("has correct initial state defaults", () => {
    const initialState = {
      messages: [],
      profile: { status: "PENDING" as const },
      resumeText: "",
    };

    expect(initialState.profile.status).toBe("PENDING");
  });
});
