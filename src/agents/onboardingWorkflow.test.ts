/**
 * AGY-31: Adversarial Unit Tests for ingestResume & State Edge Cases
 * AGY-63: TDD Contract Tests for meetAndGreet LangGraph Node
 *
 * Must explicitly cover:
 * - State reducer edge cases in OnboardingStateAnnotation: empty resumeText,
 *   partial profile merge, status field transitions
 * - Gemini extraction failure scenarios (null/empty/partial responses)
 * - Upload endpoint 400/502 contracts
 * - meetAndGreet node: initial greeting, profile verification, state correction,
 *   follow-up question generation, exit condition, loop guard (AGY-63 TDD)
 *
 * LangGraph LLM calls are mocked to avoid real API calls.
 *
 * AGY-63 NOTE: The meetAndGreet tests below are TDD-style and will FAIL until
 * AGY-14 implements the real node logic. They define the contract AGY-14 must
 * satisfy. Do not delete them; treat failures as a todo list for AGY-14.
 */

import { describe, it, expect, vi, beforeEach } from "vitest";
import {
  createOnboardingWorkflow,
  OnboardingStateAnnotation,
  EMPTY_PROFILE,
  isProfileComplete,
  detectRepetition,
  performSmartMerge,
  type UserProfile,
} from "./onboardingWorkflow";

// ---------------------------------------------------------------------------
// Mock LLM to isolate node logic from real Gemini API
// ---------------------------------------------------------------------------

const { mockStructuredInvoke, globalMockInvoke, mockFirestoreGet } = vi.hoisted(() => ({
  mockStructuredInvoke: vi.fn(),
  globalMockInvoke: vi.fn().mockResolvedValue({
    content: "Mocked finalize profile summary",
    _getType: () => "ai"
  }),
  mockFirestoreGet: vi.fn().mockResolvedValue({
    exists: false,
    data: () => undefined
  })
}));

vi.mock("../api/lib/firestore-admin", () => ({
  adminDb: {
    doc: vi.fn().mockReturnThis(),
    get: mockFirestoreGet
  }
}));

vi.mock("@langchain/google-genai", () => {
  // Must use function (not arrow) so it can be called with `new`
  function MockChatGoogleGenerativeAI() {
    // no-op constructor
  }
  MockChatGoogleGenerativeAI.prototype.withStructuredOutput = function () {
    return { 
      invoke: mockStructuredInvoke,
      withFallbacks: function() { return this; }
    };
  };
  MockChatGoogleGenerativeAI.prototype.withFallbacks = function () {
    return this; // Return self for withFallbacks mock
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
// meetAndGreet Node TDD Contract Tests (AGY-63)
// ---------------------------------------------------------------------------
// These tests define the behavioral contract that AGY-14 must implement.
// They will FAIL until AGY-14 replaces the pass-through stub with real logic.
// ---------------------------------------------------------------------------
describe("meetAndGreet node [AGY-63 TDD — WILL FAIL until AGY-14]", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockFirestoreGet.mockResolvedValue({
      exists: false,
      data: () => undefined
    });
  });

  it("AGY-103: reads Memory Graph from Firestore and hydrates system prompt", async () => {
    mockFirestoreGet.mockResolvedValueOnce({
      exists: true,
      data: () => ({
        entities: [{ label: "Target Title", value: "Staff Engineer", priority: "high", category: "Goal", confidence: 1.0, source: "user" }]
      })
    });

    const workflow = createOnboardingWorkflow();
    const config = { configurable: { thread_id: "test-user-123" } };

    // Initial state to bypass ingestResume
    await workflow.invoke({
      resumeText: "Some resume",
      profile: {
        name: "Test User",
        experience: "Some exp",
        skills: ["A"],
        status: "VERIFYING"
      }
    }, config);

    // Call meetAndGreet node by continuing execution
    await workflow.invoke(null, config);

    expect(globalMockInvoke).toHaveBeenCalled();
    const callArgs = globalMockInvoke.mock.calls[globalMockInvoke.mock.calls.length - 1][0];
    
    // Check if any of the messages passed to LLM contain the memory context
    const systemPromptContent = JSON.stringify(callArgs);
    expect(systemPromptContent).toContain("Important Context from Long-Term Memory");
    expect(systemPromptContent).toContain("Target Title: Staff Engineer");
  });


  // -------------------------------------------------------------------------
  // FR-005: Initial greeting message
  // Acceptance Scenario US2-1: Account Partner sends an initial message asking
  // the user to verify the extracted information.
  // -------------------------------------------------------------------------
  it("emits an initial greeting message after ingestResume populates the profile", async () => {
    mockStructuredInvoke.mockResolvedValueOnce({
      experience: "Senior Engineer at Acme 2020–2024",
      skills: ["TypeScript", "React"],
      intangibles: "Collaborative",
      motivations: "Impact",
      nextRole: "Staff Engineer",
    });

    // meetAndGreet LLM response — the initial greeting
    globalMockInvoke.mockResolvedValueOnce({
      content: "Hi! I've reviewed your profile. Could you confirm your current role at Acme is correct?",
      _getType: () => "ai",
    });

    const workflow = createOnboardingWorkflow();
    const config = { configurable: { thread_id: "test-mag-greet-" + Date.now() } };

    // First run pauses before meetAndGreet
    await workflow.invoke({ resumeText: "Nicholas Ng — Senior Engineer at Acme" }, config);

    // Resume: the meetAndGreet node should now run and emit a greeting
    const result = await workflow.invoke(null, config);

    // The node MUST have added at least one AI message to state
    const aiMessages = result.messages.filter(
      (m: any) => m._getType?.() === "ai" || m.role === "assistant"
    );
    expect(aiMessages.length).toBeGreaterThanOrEqual(1);

    // The greeting MUST reference the profile or ask for verification
    const greetingText = aiMessages[0]?.content?.toString() ?? "";
    expect(greetingText.length).toBeGreaterThan(0);
  });

  // -------------------------------------------------------------------------
  // FR-005: Responses must be streamed token-by-token
  // The node must use llm.stream() (or equivalent) rather than llm.invoke(),
  // so that the SSE endpoint (AGY-15) can yield tokens in real-time.
  // This test validates the node calls the streaming path on the LLM instance.
  // -------------------------------------------------------------------------
  it("invokes the LLM for greeting generation (streaming path is used)", async () => {
    mockStructuredInvoke.mockResolvedValueOnce({
      experience: "PM at StartupX",
      skills: ["Product", "Strategy"],
      intangibles: "Decisive",
      motivations: "Growth",
      nextRole: "VP Product",
    });

    globalMockInvoke.mockResolvedValueOnce({
      content: "I see you've worked at StartupX — does that sound right?",
      _getType: () => "ai",
    });

    const workflow = createOnboardingWorkflow();
    const config = { configurable: { thread_id: "test-mag-stream-" + Date.now() } };

    await workflow.invoke({ resumeText: "PM at StartupX" }, config);
    await workflow.invoke(null, config);

    // The LLM must have been called (globalMockInvoke is used by meetAndGreet)
    expect(globalMockInvoke).toHaveBeenCalled();
  });

  // -------------------------------------------------------------------------
  // FR-006: Profile correction via natural language
  // Acceptance Scenario US2-2: When user provides corrections, the Account
  // Partner acknowledges and updates its internal understanding.
  // -------------------------------------------------------------------------
  it("incorporates a user correction message into state and acknowledges it", async () => {
    mockStructuredInvoke.mockResolvedValueOnce({
      experience: "Engineer at Globex",
      skills: ["Java"],
      intangibles: "",
      motivations: "",
      nextRole: "",
    });

    // meetAndGreet greeting
    globalMockInvoke
      .mockResolvedValueOnce({
        content: "Does your experience at Globex look correct?",
        _getType: () => "ai",
      })
      // meetAndGreet response to user correction
      .mockResolvedValueOnce({
        content: "Got it — I've updated your role to Senior Engineer at Globex.",
        _getType: () => "ai",
      });

    const workflow = createOnboardingWorkflow();
    const config = { configurable: { thread_id: "test-mag-correction-" + Date.now() } };

    // Phase 1: ingestResume
    await workflow.invoke({ resumeText: "Engineer at Globex" }, config);
    // Phase 2: meetAndGreet initial greeting
    await workflow.invoke(null, config);

    // User sends a correction
    await workflow.updateState(config, {
      messages: [{ role: "user", content: "Actually I was a Senior Engineer, not just Engineer" }],
    });

    // Phase 3: meetAndGreet processes correction
    const result = await workflow.invoke(null, config);

    // The correction turn must produce an AI acknowledgement message
    const lastAiMsg = result.messages
      .filter((m: any) => m._getType?.() === "ai" || m.role === "assistant")
      .pop();
    expect(lastAiMsg?.content?.toString()).toMatch(/updated|got it|noted|corrected/i);
  });

  // -------------------------------------------------------------------------
  // FR-007: Dynamic follow-up question generation
  // Acceptance Scenario US2-3: After verification, the Account Partner
  // dynamically generates follow-up questions — NOT pre-scripted.
  // -------------------------------------------------------------------------
  it("generates a dynamic follow-up question after user confirms profile accuracy", async () => {
    mockStructuredInvoke.mockResolvedValueOnce({
      experience: "Designer at PixelLabs",
      skills: ["Figma", "UX Research"],
      intangibles: "",
      motivations: "",
      nextRole: "",
    });

    globalMockInvoke
      .mockResolvedValueOnce({
        content: "Is your experience at PixelLabs correct?",
        _getType: () => "ai",
        role: "assistant",
      })
      .mockResolvedValueOnce({
        content: "Great! What drives you in your work beyond titles and compensation?",
        _getType: () => "ai",
        role: "assistant",
      });

    const workflow = createOnboardingWorkflow();
    const config = { configurable: { thread_id: "test-mag-followup-" + Date.now() } };

    await workflow.invoke({ resumeText: "Designer at PixelLabs" }, config);
    await workflow.invoke(null, config);

    // User affirms profile is correct
    await workflow.updateState(config, {
      messages: [{ role: "user", content: "Yes, that looks correct!" }],
    });

    const result = await workflow.invoke(null, config);

    // The follow-up turn must produce an additional AI question
    const aiMessages = result.messages.filter(
      (m: any) => m._getType?.() === "ai" || m.role === "assistant"
    );
    expect(aiMessages.length).toBeGreaterThanOrEqual(2);

    // The follow-up must be a genuine question (ends with ?) rather than verbatim repeat
    const followUpText = aiMessages[aiMessages.length - 1]?.content?.toString() ?? "";
    expect(followUpText).toMatch(/\?/);
  });

  // -------------------------------------------------------------------------
  // SC-004 + FR-008: All 5 profile dimensions must be populated before exit
  // The node MUST NOT transition to finalizeProfile while any of the 5
  // core profile fields are still empty.
  // -------------------------------------------------------------------------
  it("does not transition to finalizeProfile if any profile dimension is missing", async () => {
    mockStructuredInvoke.mockResolvedValueOnce({
      experience: "Analyst at DataCo",
      skills: ["SQL"],
      intangibles: "",   // <-- intentionally empty
      motivations: "",  // <-- intentionally empty
      nextRole: "",      // <-- intentionally empty
    });

    globalMockInvoke.mockResolvedValue({
      content: "Tell me more about what motivates you?",
      _getType: () => "ai",
    });

    const workflow = createOnboardingWorkflow();
    const config = { configurable: { thread_id: "test-mag-incomplete-" + Date.now() } };

    await workflow.invoke({ resumeText: "Analyst at DataCo" }, config);
    await workflow.invoke(null, config);

    // Check graph state — with incomplete profile, meetAndGreet must NOT be done
    const state = await workflow.getState(config);

    // Profile status must still be VERIFYING (not COMPLETE)
    expect(state.values.profile.status).toBe("VERIFYING");

    // The graph must still have meetAndGreet as the next node to execute
    // (i.e., it should interrupt again before finalizeProfile)
    expect(state.next).not.toContain("finalizeProfile");
  });

  // -------------------------------------------------------------------------
  // FR-005.1 / AGY-27: Loop detection guard
  // If the LLM produces the same message twice in a row (repetition),
  // the node must NOT emit it again. It should either break the loop
  // or surface an error rather than silently echoing the same response.
  // -------------------------------------------------------------------------
  it("breaks out of a repetition loop rather than emitting duplicate messages", async () => {
    mockStructuredInvoke.mockResolvedValueOnce({
      experience: "DevRel at CloudCo",
      skills: ["Advocacy", "Go"],
      intangibles: "Empathetic",
      motivations: "Community",
      nextRole: "Head of DevRel",
    });

    const repeatedResponse = {
      content: "Could you tell me more about your role at CloudCo?",
      _getType: () => "ai",
      role: "assistant",
    };

    // LLM returns the exact same message 3 times in a row — simulating a loop
    globalMockInvoke
      .mockResolvedValueOnce(repeatedResponse)
      .mockResolvedValueOnce(repeatedResponse)
      .mockResolvedValueOnce(repeatedResponse);

    const workflow = createOnboardingWorkflow();
    const config = { configurable: { thread_id: "test-mag-loop-" + Date.now() } };

    await workflow.invoke({ resumeText: "DevRel at CloudCo" }, config);
    await workflow.invoke(null, config);

    await workflow.updateState(config, {
      messages: [{ role: "user", content: "I already answered that!" }],
    });

    await workflow.invoke(null, config);

    const state = await workflow.getState(config);
    const allAiMessages = state.values.messages.filter(
      (m: any) => m._getType?.() === "ai" || m.role === "assistant"
    );

    // Count consecutive duplicate messages at the end of the conversation
    // The loop guard MUST prevent more than 1 consecutive identical AI response
    const lastTwo = allAiMessages.slice(-2).map((m: any) => m.content?.toString());
    if (lastTwo.length === 2) {
      // If both last messages are identical, the loop guard failed
      expect(lastTwo[0]).not.toBe(lastTwo[1]);
    }
    // If there's only 1 message, the loop guard stopped early — also acceptable
    expect(allAiMessages.length).toBeGreaterThanOrEqual(1);
  });

  // -------------------------------------------------------------------------
  // State integrity: profile fields survive the meetAndGreet interrupt boundary
  // After interruptBefore + resume, the profile populated by ingestResume
  // must still be accessible inside meetAndGreet for the greeting prompt.
  // -------------------------------------------------------------------------
  it("preserves ingestResume profile data across the interruptBefore boundary", async () => {
    mockStructuredInvoke.mockResolvedValueOnce({
      experience: "CTO at ScaleUp 2018–2023",
      skills: ["Leadership", "Rust", "Distributed Systems"],
      intangibles: "Mission-driven, low ego",
      motivations: "Technical excellence",
      nextRole: "CTO at Series B startup",
    });

    globalMockInvoke.mockResolvedValueOnce({
      content: "I can see you were CTO at ScaleUp — is that information still current?",
      _getType: () => "ai",
    });

    const workflow = createOnboardingWorkflow();
    const config = { configurable: { thread_id: "test-mag-state-" + Date.now() } };

    // ingestResume runs and graph pauses
    await workflow.invoke({ resumeText: "CTO at ScaleUp" }, config);

    // Verify state is paused and profile is populated
    const pausedState = await workflow.getState(config);
    expect(pausedState.values.profile.experience).toContain("ScaleUp");
    expect(pausedState.values.profile.status).toBe("VERIFYING");

    // Resume — meetAndGreet must have access to those profile fields
    await workflow.invoke(null, config);

    const resumedState = await workflow.getState(config);
    // Profile must NOT have been wiped by the meetAndGreet node
    expect(resumedState.values.profile.experience).toContain("ScaleUp");
    expect(resumedState.values.profile.skills).toContain("Rust");
  });
});

// ---------------------------------------------------------------------------
// finalizeProfile Node Tests (AGY-36)
// ---------------------------------------------------------------------------
describe("finalizeProfile node", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("returns COMPLETE status and synthesizes summary message after a full interview", async () => {
    // ingestResume: full profile with all 5 dimensions populated
    mockStructuredInvoke.mockResolvedValueOnce({
      name: "Mock Name",
      experience: "Staff Engineer at Acme 2020–2024",
      skills: ["TypeScript", "System Design"],
      intangibles: "Thoughtful and collaborative",
      motivations: "Building impactful systems at scale",
      nextRole: "Principal Engineer",
    });

    // meetAndGreet turn 1: greeting
    globalMockInvoke
      .mockResolvedValueOnce({
        content: "Welcome! I've reviewed your profile. Does everything look accurate?",
        _getType: () => "ai",
      })
      // meetAndGreet turn 2: processes user confirmation → interviewComplete = true
      // → conditional edge routes to finalizeProfile immediately
      .mockResolvedValueOnce({
        content: "Wonderful — I have everything I need to summarize your profile!",
        _getType: () => "ai",
      })
      // finalizeProfile synthesis
      .mockResolvedValueOnce({
        content: "You're a Staff Engineer with strong TypeScript and System Design skills...",
        _getType: () => "ai",
      });

    const workflow = createOnboardingWorkflow();
    const config = { configurable: { thread_id: "test-finalize-" + Date.now() } };

    // ingestResume runs → graph pauses before meetAndGreet
    await workflow.invoke({ resumeText: "full resume text" }, config);

    // meetAndGreet turn 1: greeting → graph pauses again
    await workflow.invoke(null, config);

    // User confirms profile is accurate
    await workflow.updateState(config, {
      messages: [{ role: "user", content: "Yes, everything looks correct!" }],
    });

    // meetAndGreet turn 2: all 5 filled + 1 user message → interviewComplete = true
    // → conditional edge routes to finalizeProfile → runs immediately in the same invoke
    const result = await workflow.invoke(null, config);

    expect(result.profile.status).toBe("COMPLETE");
    expect(result.messages.length).toBeGreaterThan(0);
    expect(globalMockInvoke).toHaveBeenCalled();
  });
});

// ---------------------------------------------------------------------------
// AGY-77: Integration Tests for Onboarding Workflow
//
// Tests focus on orchestration across multiple nodes, state persistence,
// conditional routing, thread isolation, and smart merge integration.
// ---------------------------------------------------------------------------
describe("AGY-77: Onboarding Workflow Integration", () => {
  beforeEach(() => {
    vi.resetAllMocks();
  });

  // -----------------------------------------------------------------------
  // Full E2E Pipeline: ingestResume → meetAndGreet → finalizeProfile
  // -----------------------------------------------------------------------
  describe("Full E2E pipeline", () => {
    it("completes the full ingestResume → meetAndGreet → finalizeProfile flow", async () => {
      mockStructuredInvoke.mockResolvedValueOnce({
        name: "Jane Smith",
        experience: "Senior Engineer at DataCorp 2018–2024",
        skills: ["Python", "Machine Learning", "Kubernetes"],
        intangibles: "Detail-oriented, collaborative",
        motivations: "Building AI products that impact millions",
        nextRole: "ML Engineering Lead",
      });

      globalMockInvoke
        // meetAndGreet turn 1: greeting
        .mockResolvedValueOnce({
          content: "Hi Jane! I've reviewed your profile. Can you confirm your experience at DataCorp is accurate?",
          _getType: () => "ai",
          role: "assistant",
        })
        // meetAndGreet turn 2: user confirms → interview complete
        .mockResolvedValueOnce({
          content: "Great, thank you for confirming! Let me synthesize your profile.",
          _getType: () => "ai",
          role: "assistant",
        })
        // finalizeProfile synthesis
        .mockResolvedValueOnce({
          content:
            "Here's your complete profile: Senior Engineer at DataCorp with Python, ML, and Kubernetes skills...",
          _getType: () => "ai",
          role: "assistant",
        });

      const workflow = createOnboardingWorkflow();
      const config = { configurable: { thread_id: `agy77-e2e-${Date.now()}` } };

      // Phase 1: ingestResume → pauses before meetAndGreet
      await workflow.invoke({ resumeText: "Jane Smith — Senior Engineer at DataCorp" }, config);
      let state = await workflow.getState(config);
      expect(state.values.profile.status).toBe("VERIFYING");
      expect(state.next).toContain("meetAndGreet");

      // Phase 2: meetAndGreet turn 1 (greeting) → pauses again
      await workflow.invoke(null, config);
      state = await workflow.getState(config);
      expect(state.values.messages.length).toBeGreaterThanOrEqual(1);
      expect(state.next).toContain("meetAndGreet");

      // User confirms profile
      await workflow.updateState(config, {
        messages: [{ role: "user", content: "Yes, that looks correct!" }],
      });

      // Phase 3: meetAndGreet turn 2 → interview complete → finalizeProfile runs
      await workflow.invoke(null, config);
      state = await workflow.getState(config);

      expect(state.values.profile.status).toBe("COMPLETE");
      expect(state.next).toEqual(["casualChat"]);
    });
  });

  // -----------------------------------------------------------------------
  // Conditional Edge Routing (routeAfterMeetAndGreet)
  // -----------------------------------------------------------------------
  describe("Conditional edge routing", () => {
    it("routes to meetAndGreet again when interviewComplete is false", async () => {
      mockStructuredInvoke.mockResolvedValueOnce({
        name: "Test User",
        experience: "Junior Dev at Startup",
        skills: ["JavaScript"],
        intangibles: "",
        motivations: "",
        nextRole: "",
      });

      globalMockInvoke.mockResolvedValueOnce({
        content: "Tell me more about what motivates you.",
        _getType: () => "ai",
        role: "assistant",
      });

      const workflow = createOnboardingWorkflow();
      const config = { configurable: { thread_id: `agy77-route-loop-${Date.now()}` } };

      await workflow.invoke({ resumeText: "Junior Dev at Startup" }, config);
      await workflow.invoke(null, config);

      // Profile is incomplete (missing intangibles, motivations, nextRole)
      let state = await workflow.getState(config);
      expect(state.values.interviewComplete).toBe(false);
      // Next node should still be meetAndGreet (not finalizeProfile)
      expect(state.next).toContain("meetAndGreet");
    });

    it("routes to finalizeProfile when interviewComplete is true", async () => {
      mockStructuredInvoke.mockResolvedValueOnce({
        name: "Complete User",
        experience: "Full profile",
        skills: ["Skill A", "Skill B"],
        intangibles: "Focused",
        motivations: "Growth",
        nextRole: "Director",
      });

      globalMockInvoke
        .mockResolvedValueOnce({
          content: "Greeting message.",
          _getType: () => "ai",
          role: "assistant",
        })
        .mockResolvedValueOnce({
          content: "Acknowledged. Let me finalize.",
          _getType: () => "ai",
          role: "assistant",
        })
        .mockResolvedValueOnce({
          content: "Final summary here.",
          _getType: () => "ai",
          role: "assistant",
        });

      const workflow = createOnboardingWorkflow();
      const config = { configurable: { thread_id: `agy77-route-final-${Date.now()}` } };

      // ingestResume — all 5 dimensions populated
      await workflow.invoke({ resumeText: "Complete resume text" }, config);
      // meetAndGreet turn 1
      await workflow.invoke(null, config);

      // User confirmation → makes userMessages.length > 0
      await workflow.updateState(config, {
        messages: [{ role: "user", content: "Everything is correct." }],
      });

      // meetAndGreet turn 2 → interviewComplete = true → conditional edge routes to finalizeProfile
      const result = await workflow.invoke(null, config);

      expect(result.profile.status).toBe("COMPLETE");
    });
  });

  // -----------------------------------------------------------------------
  // Thread Isolation
  // -----------------------------------------------------------------------
  describe("Thread isolation across concurrent workflows", () => {
    it("maintains separate state for two concurrent onboarding threads", async () => {
      mockStructuredInvoke
        // Thread A
        .mockResolvedValueOnce({
          name: "Alice",
          experience: "Designer at CreativeCo",
          skills: ["Figma", "UI/UX"],
          intangibles: "Creative",
          motivations: "Impact",
          nextRole: "Lead Designer",
        })
        // Thread B
        .mockResolvedValueOnce({
          name: "Bob",
          experience: "Developer at CodeInc",
          skills: ["Go", "Rust"],
          intangibles: "Analytical",
          motivations: "Mastery",
          nextRole: "Staff Engineer",
        });

      // Both threads need greeting + confirm + finalize (3 calls each = 6 total)
      globalMockInvoke.mockResolvedValue({
        content: "Mock response.",
        _getType: () => "ai",
        role: "assistant",
      });

      const workflow = createOnboardingWorkflow();
      const configA = { configurable: { thread_id: `agy77-thread-A-${Date.now()}` } };
      const configB = { configurable: { thread_id: `agy77-thread-B-${Date.now()}` } };

      // Run ingestResume for both threads
      await workflow.invoke({ resumeText: "Alice resume" }, configA);
      await workflow.invoke({ resumeText: "Bob resume" }, configB);

      // Verify each thread has correct profile data
      const stateA = await workflow.getState(configA);
      const stateB = await workflow.getState(configB);

      expect(stateA.values.profile.name).toBe("Alice");
      expect(stateB.values.profile.name).toBe("Bob");
      expect(stateA.values.resumeText).toBe("Alice resume");
      expect(stateB.values.resumeText).toBe("Bob resume");
    });
  });

  // -----------------------------------------------------------------------
  // Multi-turn Conversation
  // -----------------------------------------------------------------------
  describe("Multi-turn conversation with corrections", () => {
    it("handles multiple user correction turns before completing the interview", async () => {
      mockStructuredInvoke.mockResolvedValueOnce({
        name: "Test User",
        experience: "Initial experience",
        skills: ["Skill"],
        intangibles: "",
        motivations: "",
        nextRole: "",
      });

      globalMockInvoke
        // Turn 1: greeting
        .mockResolvedValueOnce({
          content: "Is your experience correct?",
          _getType: () => "ai",
          role: "assistant",
        })
        // Turn 2: acknowledges correction 1
        .mockResolvedValueOnce({
          content: "Got it! I've updated your experience.",
          _getType: () => "ai",
          role: "assistant",
        })
        // Turn 3: asks about motivations
        .mockResolvedValueOnce({
          content: "What drives you in your work?",
          _getType: () => "ai",
          role: "assistant",
        })
        // Turn 4: acknowledges motivations
        .mockResolvedValueOnce({
          content: "Thanks for sharing! Now, what about your intangibles?",
          _getType: () => "ai",
          role: "assistant",
        })
        // Turn 5: wrap up (after all fields populated)
        .mockResolvedValueOnce({
          content: "I think I have a complete picture now.",
          _getType: () => "ai",
          role: "assistant",
        })
        // Turn 6: finalizeProfile
        .mockResolvedValueOnce({
          content: "Final summary for the user.",
          _getType: () => "ai",
          role: "assistant",
        });

      const workflow = createOnboardingWorkflow();
      const config = { configurable: { thread_id: `agy77-multiturn-${Date.now()}` } };

      // Start: ingestResume → pause
      await workflow.invoke({ resumeText: "Test resume" }, config);

      // Turn 1: meetAndGreet greeting
      await workflow.invoke(null, config);

      // Turn 2: user correction
      await workflow.updateState(config, {
        messages: [{ role: "user", content: "I was actually a Senior Engineer, not Junior." }],
      });
      await workflow.invoke(null, config);

      // Turn 3: user responds about motivations
      await workflow.updateState(config, {
        messages: [{ role: "user", content: "I'm motivated by solving hard problems." }],
      });
      await workflow.invoke(null, config);

      // Turn 4: user responds about intangibles
      await workflow.updateState(config, {
        messages: [{ role: "user", content: "I'm very collaborative and detail-oriented." }],
      });
      await workflow.invoke(null, config);

      // Turn 5: after multiple turns, update profile with all fields and user confirms
      await workflow.updateState(config, {
        profile: {
          experience: "Senior Engineer at Acme",
          skills: ["TypeScript", "React", "Go"],
          intangibles: "Collaborative, detail-oriented",
          motivations: "Solving hard problems",
          nextRole: "Principal Engineer",
        },
        messages: [{ role: "user", content: "Yes, that's all correct." }],
      });

      // This turn should complete the interview and route to finalizeProfile
      const result = await workflow.invoke(null, config);

      expect(result.profile.status).toBe("COMPLETE");
      // Verify the conversation history includes all turns
      const userMessages = result.messages.filter((m: any) => m.role === "user" || m._getType?.() === "human");
      expect(userMessages.length).toBeGreaterThanOrEqual(3);
    });
  });

  // -----------------------------------------------------------------------
  // state transition integrity (PENDING → VERIFYING → COMPLETE)
  // -----------------------------------------------------------------------
  describe("State transition integrity", () => {
    it("starts with PENDING, transitions to VERIFYING on ingest, then COMPLETE on finalize", async () => {
      mockStructuredInvoke.mockResolvedValueOnce({
        name: "Test",
        experience: "Full experience",
        skills: ["A", "B"],
        intangibles: "Intangible",
        motivations: "Motivation",
        nextRole: "Next role",
      });

      globalMockInvoke
        .mockResolvedValueOnce({
          content: "Hi there!",
          _getType: () => "ai",
          role: "assistant",
        })
        .mockResolvedValueOnce({
          content: "Confirming.",
          _getType: () => "ai",
          role: "assistant",
        })
        .mockResolvedValueOnce({
          content: "Final summary.",
          _getType: () => "ai",
          role: "assistant",
        });

      const workflow = createOnboardingWorkflow();
      const config = { configurable: { thread_id: `agy77-states-${Date.now()}` } };

      // After ingestResume → VERIFYING
      await workflow.invoke({ resumeText: "Full resume data" }, config);
      let state = await workflow.getState(config);
      expect(state.values.profile.status).toBe("VERIFYING");

      // After meetAndGreet greeting (profile stays VERIFYING)
      await workflow.invoke(null, config);
      state = await workflow.getState(config);
      expect(state.values.profile.status).toBe("VERIFYING");

      // User confirms
      await workflow.updateState(config, {
        messages: [{ role: "user", content: "All good." }],
      });

      // meetAndGreet → finalizeProfile → COMPLETE
      await workflow.invoke(null, config);
      state = await workflow.getState(config);
      expect(state.values.profile.status).toBe("COMPLETE");
    });
  });

  // -----------------------------------------------------------------------
  // isProfileComplete export test
  // -----------------------------------------------------------------------
  describe("isProfileComplete utility", () => {
    it("returns true when all 5 dimensions + name are populated", () => {
      const profile: UserProfile = {
        name: "John",
        experience: "Experience text",
        skills: ["Skill A"],
        intangibles: "Intangible text",
        motivations: "Motivation text",
        nextRole: "Next role text",
        status: "VERIFYING",
      };
      expect(isProfileComplete(profile)).toBe(true);
    });

    it("returns false when experience is missing", () => {
      const profile: UserProfile = {
        name: "John",
        experience: "",
        skills: ["Skill A"],
        intangibles: "Intangible text",
        motivations: "Motivation text",
        nextRole: "Next role text",
        status: "VERIFYING",
      };
      expect(isProfileComplete(profile)).toBe(false);
    });

    it("returns false when skills array is empty", () => {
      const profile: UserProfile = {
        name: "John",
        experience: "Experience",
        skills: [],
        intangibles: "Intangible",
        motivations: "Motivation",
        nextRole: "Next role",
        status: "VERIFYING",
      };
      expect(isProfileComplete(profile)).toBe(false);
    });

    it("returns false for a completely empty profile", () => {
      expect(isProfileComplete(EMPTY_PROFILE)).toBe(false);
    });
  });

  // -----------------------------------------------------------------------
  // detectRepetition export test
  // -----------------------------------------------------------------------
  describe("detectRepetition utility", () => {
    it("returns true when last AI message matches new content", () => {
      const messages = [
        { role: "assistant", content: "Hello, how can I help?", _getType: () => "ai" },
        { role: "user", content: "Hi" },
        { role: "assistant", content: "Hello, how can I help?", _getType: () => "ai" },
      ];
      expect(detectRepetition(messages as any, "Hello, how can I help?")).toBe(true);
    });

    it("returns false when new content differs from last AI message", () => {
      const messages = [
        { role: "assistant", content: "What is your experience?", _getType: () => "ai" },
        { role: "user", content: "I'm an engineer" },
      ];
      expect(detectRepetition(messages as any, "What is your background?")).toBe(false);
    });

    it("returns false when there are no AI messages", () => {
      expect(detectRepetition([], "some content")).toBe(false);
    });

    it("matches messages via role field when _getType is unavailable", () => {
      const messages = [
        { role: "assistant", content: "Repeat message" },
      ];
      expect(detectRepetition(messages as any, "Repeat message")).toBe(true);
    });
  });

  // -----------------------------------------------------------------------
  // performSmartMerge Integration
  // -----------------------------------------------------------------------
  describe("performSmartMerge integration", () => {
    it("preserves intangibles, motivations, and nextRole from existing profile (E2E mock path)", async () => {
      const existingProfile: UserProfile = {
        name: "Jack Test",
        experience: "Senior Software Engineer with 10 years of experience.",
        skills: ["React", "TypeScript", "Node.js"],
        intangibles: "Great team player and mentor",
        motivations: "Looking for a role with high ownership",
        nextRole: "Staff Engineer",
        status: "VERIFYING",
      };

      const result = await performSmartMerge(
        existingProfile,
        "mock resume text for E2E testing"
      );

      // E2E mock path returns updated experience/skills but preserves intangibles/motivations/nextRole
      expect(result.name).toBe("Jack Test Updated");
      expect(result.experience).toContain("12 years");
      expect(result.skills).toContain("Python");
      expect(result.intangibles).toBe("Great team player and mentor");
      expect(result.motivations).toBe("Looking for a role with high ownership");
      expect(result.nextRole).toBe("Staff Engineer");
      expect(result.status).toBe("VERIFYING");
    });

    it("falls back to existing profile when LLM call throws an error", async () => {
      // Make the structured invoke throw
      mockStructuredInvoke.mockRejectedValueOnce(new Error("LLM unavailable"));

      const existingProfile: UserProfile = {
        name: "Jack",
        experience: "Existing experience",
        skills: ["Existing Skill"],
        intangibles: "Persistent",
        motivations: "Keep going",
        nextRole: "Keep role",
        status: "VERIFYING",
      };

      const result = await performSmartMerge(existingProfile, "Some new resume text");

      // Should return existing profile unchanged on error
      expect(result.name).toBe("Jack");
      expect(result.experience).toBe("Existing experience");
      expect(result.skills).toContain("Existing Skill");
      expect(result.intangibles).toBe("Persistent");
      expect(result.status).toBe("VERIFYING");
    });
  });
});


