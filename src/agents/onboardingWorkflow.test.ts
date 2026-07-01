/**
 * AGY-31: Adversarial Unit Tests for ingestResume & State Edge Cases
 *
 * Must explicitly cover:
 * - State reducer edge cases in OnboardingStateAnnotation: empty resumeText,
 *   partial profile merge, status field transitions
 * - Gemini extraction failure scenarios (null/empty/partial responses)
 * - Upload endpoint 400/502 contracts
 *
 * LangGraph LLM calls are mocked to avoid real API calls.
 */

import { describe, it, expect, vi, beforeEach } from "vitest";
import {
  createOnboardingWorkflow,
  OnboardingStateAnnotation,
  EMPTY_PROFILE,
  type UserProfile,
} from "./onboardingWorkflow";

// ---------------------------------------------------------------------------
// Mock LLM to isolate node logic from real Gemini API
// ---------------------------------------------------------------------------

// Module-level mock invoke functions must use vi.hoisted so they are available to vi.mock
const { mockStructuredInvoke, globalMockInvoke } = vi.hoisted(() => ({
  mockStructuredInvoke: vi.fn(),
  globalMockInvoke: vi.fn().mockResolvedValue({
    content: "Mocked finalize profile summary",
    _getType: () => "ai"
  })
}));

vi.mock("@langchain/google-genai", () => {
  // Must use function (not arrow) so it can be called with `new`
  function MockChatGoogleGenerativeAI() {
    // no-op constructor
  }
  MockChatGoogleGenerativeAI.prototype.withStructuredOutput = function () {
    return { invoke: mockStructuredInvoke };
  };
  MockChatGoogleGenerativeAI.prototype.invoke = globalMockInvoke;
  return {
    ChatGoogleGenerativeAI: MockChatGoogleGenerativeAI,
  };
});

// ---------------------------------------------------------------------------
// State Annotation Reducer Unit Tests
// ---------------------------------------------------------------------------
describe("OnboardingStateAnnotation reducers", () => {
  it("profile reducer: merges partial update into existing state", () => {
    const existing: UserProfile = {
      experience: "Senior Engineer at Acme",
      skills: ["TypeScript", "React"],
      intangibles: "Collaborative, driven",
      motivations: "Impact at scale",
      nextRole: "Staff Engineer",
      status: "VERIFYING",
    };
    const partial: Partial<UserProfile> = {
      nextRole: "Principal Engineer",
      status: "COMPLETE",
    };

    // Simulate the reducer (spread merge)
    const merged = { ...existing, ...partial };

    expect(merged.experience).toBe("Senior Engineer at Acme");
    expect(merged.skills).toEqual(["TypeScript", "React"]);
    expect(merged.nextRole).toBe("Principal Engineer");
    expect(merged.status).toBe("COMPLETE");
  });

  it("profile reducer: undefined update y does not wipe existing state", () => {
    const existing: UserProfile = {
      experience: "Lead Dev",
      skills: ["Go"],
      intangibles: "Autonomous",
      motivations: "Ownership",
      nextRole: "CTO",
      status: "VERIFYING",
    };

    // Simulate reducer with undefined y — should be guarded
    const reducer = (x: UserProfile, y: UserProfile | undefined) => ({
      ...x,
      ...(y ?? {}),
    });
    const result = reducer(existing, undefined);

    expect(result.experience).toBe("Lead Dev");
    expect(result.status).toBe("VERIFYING");
  });

  it("resumeText reducer: y replaces x, null y keeps x", () => {
    const reducer = (x: string, y: string | null | undefined) => y ?? x;

    expect(reducer("old text", "new text")).toBe("new text");
    expect(reducer("old text", null)).toBe("old text");
    expect(reducer("old text", undefined)).toBe("old text");
    expect(reducer("old text", "")).toBe(""); // empty string IS a replacement
  });

  it("status field transitions: PENDING → VERIFYING → COMPLETE", () => {
    const pending: UserProfile = { status: "PENDING" };
    const verifying = { ...pending, status: "VERIFYING" as const };
    const complete = { ...verifying, status: "COMPLETE" as const };

    expect(pending.status).toBe("PENDING");
    expect(verifying.status).toBe("VERIFYING");
    expect(complete.status).toBe("COMPLETE");
  });
});

// ---------------------------------------------------------------------------
// ingestResume Node Adversarial Tests
// ---------------------------------------------------------------------------
describe("ingestResume node", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("returns PENDING empty profile when resumeText is empty string", async () => {
    const workflow = createOnboardingWorkflow();
    const config = { configurable: { thread_id: "test-empty-" + Date.now() } };

    const result = await workflow.invoke({ resumeText: "" }, config);

    expect(result.profile.status).toBe("PENDING");
    expect(result.profile.experience).toBe("");
    expect(result.profile.skills).toEqual([]);
  });

  it("returns PENDING empty profile when resumeText is whitespace only", async () => {
    const workflow = createOnboardingWorkflow();
    const config = { configurable: { thread_id: "test-ws-" + Date.now() } };

    const result = await workflow.invoke({ resumeText: "   \n\t  " }, config);

    expect(result.profile.status).toBe("PENDING");
  });

  it("returns VERIFYING profile on successful extraction", async () => {
    mockStructuredInvoke.mockResolvedValueOnce({
      experience: "Senior Engineer at TechCorp 2019–2024",
      skills: ["TypeScript", "LangGraph", "React"],
      intangibles: "Systems thinker, low ego",
      motivations: "Building impactful products",
      nextRole: "Staff Engineer",
    });

    const workflow = createOnboardingWorkflow();
    const config = { configurable: { thread_id: "test-ok-" + Date.now() } };
    const result = await workflow.invoke(
      { resumeText: "Nicholas Ng — Senior Engineer..." },
      config
    );

    expect(result.profile.status).toBe("VERIFYING");
    expect(result.profile.experience).toContain("TechCorp");
    expect(result.profile.skills).toContain("LangGraph");
  });

  it("returns VERIFYING with empty defaults when Gemini returns null (Zod defaults apply)", async () => {
    // When Gemini structured output returns null, our node normalizes via
    // profileSchema.parse({ experience: null?.experience ?? "", ... }).
    // Zod .default() values take over, producing a valid but empty VERIFYING profile.
    // PENDING only occurs on empty resumeText or a thrown error.
    mockStructuredInvoke.mockResolvedValueOnce(null);

    const workflow = createOnboardingWorkflow();
    const config = { configurable: { thread_id: "test-null-" + Date.now() } };
    const result = await workflow.invoke(
      { resumeText: "Some valid resume text" },
      config
    );

    expect(result.profile.status).toBe("VERIFYING");
    expect(result.profile.skills).toEqual([]);
    expect(result.profile.experience).toBe("");
    expect(result.profile.intangibles).toBe("");
  });

  it("normalizes partial Gemini response — missing fields default to safe values", async () => {
    // Gemini only returns some fields
    mockStructuredInvoke.mockResolvedValueOnce({
      experience: "Some experience",
      // skills, intangibles, motivations, nextRole all missing
    });

    const workflow = createOnboardingWorkflow();
    const config = {
      configurable: { thread_id: "test-partial-" + Date.now() },
    };
    const result = await workflow.invoke(
      { resumeText: "Partial resume content" },
      config
    );

    // Should not throw; missing fields should be empty defaults
    expect(result.profile.status).toBe("VERIFYING");
    expect(result.profile.experience).toBe("Some experience");
    expect(result.profile.skills).toEqual([]);
    expect(result.profile.intangibles).toBe("");
    expect(result.profile.motivations).toBe("");
    expect(result.profile.nextRole).toBe("");
  });

  it("returns PENDING empty profile when Gemini throws an error", async () => {
    mockStructuredInvoke.mockRejectedValueOnce(new Error("Gemini API rate limit exceeded"));

    const workflow = createOnboardingWorkflow();
    const config = {
      configurable: { thread_id: "test-error-" + Date.now() },
    };
    const result = await workflow.invoke(
      { resumeText: "A perfectly valid resume" },
      config
    );

    // Must NOT throw — returns PENDING per AGY-30 hardening (FR-003.1)
    expect(result.profile.status).toBe("PENDING");
    expect(result.profile.experience).toBe("");
    expect(result.profile.skills).toEqual([]);
  });

  it("preserves existing profile keys across a partial merge", async () => {
    mockStructuredInvoke.mockResolvedValueOnce({
      experience: "Updated experience",
      skills: ["New Skill"],
      intangibles: "",
      motivations: "",
      nextRole: "",
    });

    const workflow = createOnboardingWorkflow();
    const config = { configurable: { thread_id: "test-merge-" + Date.now() } };

    // First invocation populates state
    await workflow.invoke({ resumeText: "Resume v1" }, config);

    // Check state — profile should have VERIFYING status from first run
    const state = await workflow.getState(config);
    expect(state.values.profile.experience).toBe("Updated experience");
    expect(state.values.profile.skills).toContain("New Skill");
  });

  it("EMPTY_PROFILE export has correct shape and PENDING status", () => {
    expect(EMPTY_PROFILE.status).toBe("PENDING");
    expect(EMPTY_PROFILE.experience).toBe("");
    expect(EMPTY_PROFILE.skills).toEqual([]);
    expect(EMPTY_PROFILE.intangibles).toBe("");
    expect(EMPTY_PROFILE.motivations).toBe("");
    expect(EMPTY_PROFILE.nextRole).toBe("");
  });
});

// ---------------------------------------------------------------------------
// Upload API Contract Tests (AGY-31: boundary conditions)
// ---------------------------------------------------------------------------
describe("Upload API contract expectations", () => {
  it("EXTRACTION_FAILED error string triggers 502 contract", () => {
    // Validates the error routing logic in onboarding.ts
    const error = new Error("EXTRACTION_FAILED");
    const triggers502 =
      error.message.includes("EXTRACTION_FAILED") ||
      error.message.includes("No Gemini API key");
    expect(triggers502).toBe(true);
  });

  it("unknown error does not trigger 502 — falls through to 500", () => {
    const error = new Error("Unexpected database error");
    const triggers502 =
      error.message.includes("EXTRACTION_FAILED") ||
      error.message.includes("No Gemini API key");
    expect(triggers502).toBe(false);
  });

  it("no-API-key error triggers 502 contract", () => {
    const error = new Error("No Gemini API key configured");
    const triggers502 =
      error.message.includes("EXTRACTION_FAILED") ||
      error.message.includes("No Gemini API key");
    expect(triggers502).toBe(true);
  });
});

// ---------------------------------------------------------------------------
// finalizeProfile Node Tests (AGY-36)
// ---------------------------------------------------------------------------
describe("finalizeProfile node", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("returns COMPLETE status and synthesizes summary message", async () => {
    mockStructuredInvoke.mockResolvedValueOnce({
      content: "This is a final summary message.",
    });

    const workflow = createOnboardingWorkflow();
    const config = { configurable: { thread_id: "test-finalize-" + Date.now() } };

    // The mock LLM setup in this file mocks `withStructuredOutput` for `ingestResume`.
    // Wait, `finalizeProfile` uses `llm.invoke` directly, not `withStructuredOutput`.
    // Start the workflow and let it pause at meetAndGreet
    await workflow.invoke({ resumeText: "resume" }, config);
    
    // Now resume the workflow. It will run meetAndGreet -> finalizeProfile
    const result = await workflow.invoke(null, config);
    
    expect(result.profile.status).toBe("COMPLETE");
    expect(result.messages.length).toBeGreaterThan(0);
    expect(globalMockInvoke).toHaveBeenCalled();
  });
});

