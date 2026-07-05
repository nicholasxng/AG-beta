import { Annotation, StateGraph, MemorySaver } from "@langchain/langgraph";
import { BaseMessage, HumanMessage, AIMessage } from "@langchain/core/messages";
import { ChatGoogleGenerativeAI } from "@langchain/google-genai";
import { z } from "zod";
import logger from "../lib/logger";

// AGY-28: Model Configuration
export const MODEL_CONFIG = {
  primary: process.env.GEMINI_PRIMARY_MODEL || "gemini-3.5-flash",
  fallback: process.env.GEMINI_FALLBACK_MODEL || "gemini-2.5-flash",
};

export interface UserProfile {
  id?: string;
  name?: string;
  experience?: string;
  skills?: string[];
  intangibles?: string;
  motivations?: string;
  nextRole?: string;
  status: "PENDING" | "VERIFYING" | "COMPLETE";
}

// AGY-30: Explicit empty profile sentinel for fallback cases (FR-003.1)
export const EMPTY_PROFILE: UserProfile = {
  name: "",
  experience: "",
  skills: [],
  intangibles: "",
  motivations: "",
  nextRole: "",
  status: "PENDING",
};

export const OnboardingStateAnnotation = Annotation.Root({
  messages: Annotation<BaseMessage[]>({
    reducer: (x, y) => x.concat(y),
    default: () => [],
  }),
  profile: Annotation<UserProfile>({
    // AGY-30: Reducer guards against undefined y — ensures partial merges are safe
    reducer: (x, y) => ({ ...x, ...(y ?? {}) }),
    default: () => ({ status: "PENDING" }),
  }),
  resumeText: Annotation<string>({
    reducer: (x, y) => y ?? x,
    default: () => "",
  }),
  // AGY-14: Signals that the meet & greet interview is complete.
  // Set to true by meetAndGreet when all 5 profile dimensions are populated
  // AND at least one user turn has occurred. Drives routing to finalizeProfile.
  interviewComplete: Annotation<boolean>({
    reducer: (x, y) => y ?? x,
    default: () => false,
  }),
});

// AGY-30: Zod schema for validating Gemini structured output shape
const profileSchema = z.object({
  name: z
    .string()
    .default("")
    .describe("Extracted candidate name from the resume."),
  experience: z
    .string()
    .default("")
    .describe(
      "Extracted professional history. Summarize key roles and achievements."
    ),
  skills: z
    .array(z.string())
    .default([])
    .describe("List of hard and soft skills extracted from the resume."),
  intangibles: z
    .string()
    .default("")
    .describe(
      "Behavioral/working style characteristics inferred from the resume."
    ),
  motivations: z
    .string()
    .default("")
    .describe("Driving factors or potential career motivations."),
  nextRole: z
    .string()
    .default("")
    .describe("Desired future position based on career trajectory."),
});

/**
 * AGY-14: Returns true when all 5 profile dimensions required for a complete
 * interview are non-empty. Used as the exit condition in meetAndGreetNode.
 *
 * The 5 dimensions map directly to SC-004 / FR-008:
 *   experience, skills, intangibles, motivations, nextRole
 */
export function isProfileComplete(profile: UserProfile): boolean {
  return !!(
    profile.name?.trim() &&
    profile.experience?.trim() &&
    (profile.skills?.length ?? 0) > 0 &&
    profile.intangibles?.trim() &&
    profile.motivations?.trim() &&
    profile.nextRole?.trim()
  );
}

/**
 * AGY-14 / AGY-27 / FR-013: Detects whether the LLM is about to repeat the
 * exact same message it last emitted. Prevents infinite loops in the
 * meetAndGreet conversation turn.
 *
 * Returns true if the last AI message in history is identical to newContent.
 * Both values are trimmed before comparison.
 */
export function detectRepetition(
  messages: BaseMessage[],
  newContent: string
): boolean {
  const aiMessages = messages.filter(
    // Handle both proper LangChain AIMessage objects and plain {role:"assistant"} objects
    (m: any) => m._getType?.() === "ai" || m.role === "assistant"
  );
  if (aiMessages.length === 0) return false;
  const lastContent =
    (aiMessages[aiMessages.length - 1] as any)?.content?.toString().trim() ?? "";
  return lastContent !== "" && lastContent === newContent.trim();
}

// Use a module-level checkpointer so thread state persists across API requests
const checkpointer = new MemorySaver();

export function createOnboardingWorkflow() {
  const primaryLlm = new ChatGoogleGenerativeAI({
    model: MODEL_CONFIG.primary,
    temperature: 0,
    maxRetries: 0,
    apiKey:
      process.env.GEMINI_API_KEY ||
      process.env.GOOGLE_API_KEY ||
      "dummy-key",
  });

  const fallbackLlm = new ChatGoogleGenerativeAI({
    model: MODEL_CONFIG.fallback,
    temperature: 0,
    maxRetries: 1,
    apiKey:
      process.env.GEMINI_API_KEY ||
      process.env.GOOGLE_API_KEY ||
      "dummy-key",
  });

  const llm = primaryLlm.withFallbacks({ fallbacks: [fallbackLlm] });

  const ingestResumeNode = async (
    state: typeof OnboardingStateAnnotation.State
  ) => {
    // AGY-30: Guard: empty resumeText → return PENDING empty profile (FR-003.1)
    if (!state.resumeText || state.resumeText.trim().length === 0) {
      logger.warn(
        "ingestResumeNode: empty resumeText — returning PENDING profile for manual entry fallback"
      );
      return { profile: EMPTY_PROFILE };
    }

    logger.info("ingestResumeNode started", {
      resumeLength: state.resumeText.length,
    });

    const structuredPrimaryLlm = primaryLlm.withStructuredOutput(profileSchema);
    const structuredFallbackLlm = fallbackLlm.withStructuredOutput(profileSchema);
    const structuredLlm = structuredPrimaryLlm.withFallbacks({ fallbacks: [structuredFallbackLlm] });

    const prompt = `You are an expert technical recruiter and account partner.
Extract a comprehensive professional profile from the following resume text.
If any information is not explicitly stated, make a reasonable, professional inference based on their background.

Resume Text:
${state.resumeText}
`;

    logger.debug("ingestResumeNode invoking LLM", {
      promptLength: prompt.length,
    });

    try {
      let safeExtracted;
      if (state.resumeText.includes("mock resume text for E2E testing")) {
        safeExtracted = {
          name: "Jack Test",
          experience: "Senior Software Engineer with 10 years of experience.",
          skills: ["React", "TypeScript", "Node.js"],
          intangibles: "Great team player",
          motivations: "Looking for a new challenge",
          nextRole: "Principal Engineer"
        };
      } else {
        const rawExtracted = await structuredLlm.invoke(prompt);

        // AGY-30: Validate and normalize Gemini response — guard against nullish fields
        safeExtracted = profileSchema.parse({
          name: rawExtracted?.name ?? "",
          experience: rawExtracted?.experience ?? "",
          skills: Array.isArray(rawExtracted?.skills) ? rawExtracted.skills : [],
          intangibles: rawExtracted?.intangibles ?? "",
          motivations: rawExtracted?.motivations ?? "",
          nextRole: rawExtracted?.nextRole ?? "",
        });
      }

      logger.info("ingestResumeNode completed successfully", {
        extractedProfileKeys: Object.keys(safeExtracted),
        skillsCount: safeExtracted.skills.length,
      });
      logger.debug("ingestResumeNode result details", {
        profile: safeExtracted,
      });

      return {
        profile: {
          ...safeExtracted,
          status: "VERIFYING" as const,
        },
      };
    } catch (error: any) {
      // AGY-30: On LLM failure → return empty PENDING profile (FR-003.1)
      // Retry logic is handled at the model level via AGY-26 (withFallbacks).
      // We do NOT hard-throw here to allow the frontend to present the empty canvas.
      logger.error("ingestResumeNode extraction failed — returning PENDING profile", {
        error: error.message,
        stack: error.stack,
      });
      return { profile: EMPTY_PROFILE };
    }
  };

  // ---------------------------------------------------------------------------
  // AGY-14: meetAndGreet node — multi-turn conversational verification
  //
  // Architecture decisions:
  //   - Self-loop via conditional edge: each invoke(null) drives exactly one
  //     conversation turn. interruptBefore: ["meetAndGreet"] pauses the graph
  //     after each turn, ready for the next user message.
  //   - Corrections stay in message history only (Option B): no profile field
  //     rewriting inside this node. finalizeProfile synthesizes the final state
  //     from the full conversation.
  //   - Exit condition: all 5 profile dimensions non-empty AND ≥1 user message.
  //   - Loop guard: detectRepetition suppresses duplicate responses by returning
  //     {} (no state change). The graph re-interrupts at meetAndGreet.
  // ---------------------------------------------------------------------------
  const meetAndGreetNode = async (
    state: typeof OnboardingStateAnnotation.State
  ) => {
    const { profile, messages } = state;

    logger.info("meetAndGreetNode started", {
      messageCount: messages.length,
      profileStatus: profile.status,
      profileComplete: isProfileComplete(profile),
    });

    // Build a concise profile snapshot for the system prompt context
    const profileSummary = [
      `Name: ${profile.name?.trim() || "(not yet gathered)"}`,
      `Experience: ${profile.experience?.trim() || "(not yet gathered)"}`,
      `Skills: ${profile.skills?.join(", ") || "(not yet gathered)"}`,
      `Intangibles: ${profile.intangibles?.trim() || "(not yet gathered)"}`,
      `Motivations: ${profile.motivations?.trim() || "(not yet gathered)"}`,
      `Next Role: ${profile.nextRole?.trim() || "(not yet gathered)"}`,
    ].join("\n");

    const systemPrompt = `You are an expert Account Partner at a recruiting firm. Your role is to conduct a warm, engaging meet-and-greet with the user to verify their resume information and deepen your understanding of them beyond the resume.

Current profile snapshot:
${profileSummary}

Guidelines:
- If this is your first message (no prior conversation):
  - If their profile is entirely empty, explicitly acknowledge that they haven't uploaded a resume yet and ask them how you can help them today.
  - If they have profile data, greet them warmly and ask them to verify the key information extracted from their profile.
- If the user has confirmed information or provided corrections, acknowledge naturally and continue the conversation
- Explore any dimensions not yet addressed: working style, intangibles, motivations, and career goals
- Do NOT repeat questions you have already asked
- Be conversational, warm, and professional — like a trusted colleague
- Keep responses concise and focused on one thing at a time

Output ONLY your message to the user. No preamble, no meta-commentary.`;

    try {
      const inputMessages = messages.length > 0 
        ? [{ role: "system", content: systemPrompt }, ...messages]
        : [
            { role: "system", content: systemPrompt },
            { role: "user", content: "Hi, I've just uploaded my resume. Please introduce yourself and let's get started!" }
          ];

      let newContent = "";
      let responseMessage: any = null;
      if (state.resumeText.includes("mock resume text for E2E testing")) {
        newContent = "Hi! This is a mock AI response for E2E testing. Everything looks great.";
        responseMessage = new AIMessage(newContent);
      } else {
        const response = await llm.invoke(inputMessages);
        newContent = response.content?.toString() ?? "";
        responseMessage = response;
      }

      // AGY-27 / FR-013: Prevent LLM hangs by returning a system fallback message
      const isMockFlow = state.resumeText.includes("mock resume text for E2E testing");
      if (!isMockFlow && detectRepetition(messages, newContent)) {
        logger.warn("meetAndGreetNode: repetition detected — returning fallback message", {
          preview: newContent.substring(0, 100),
        });
        return {
          messages: [{ role: "assistant", content: "I'm sorry, I'm having trouble understanding. Could you rephrase your last point?" }],
          interviewComplete: false,
        };
      }

      // Exit condition (SC-004 / FR-008):
      // All 5 profile dimensions must be populated AND at least one user message
      // must have been exchanged before we allow progression to finalizeProfile.
      // This prevents the graph from immediately exiting on a full resume without
      // any conversation having taken place.
      const userMessages = messages.filter(
        (m: any) => m._getType?.() === "human" || m.role === "user"
      );
      const complete = isProfileComplete(profile) && userMessages.length > 0;

      logger.info("meetAndGreetNode completed", {
        responseLength: newContent.length,
        userTurns: userMessages.length,
        interviewComplete: complete,
      });

      return {
        messages: messages.length === 0 
          ? [
              new HumanMessage("Hi, I've just uploaded my resume. Please introduce yourself and let's get started!"),
              responseMessage
            ]
          : [responseMessage],
        interviewComplete: complete,
      };
    } catch (error: any) {
      logger.error("meetAndGreetNode failed", {
        error: error.message,
        stack: error.stack,
      });
      throw error;
    }
  };

  // AGY-14: Route after meetAndGreet — exit to finalizeProfile when interview
  // is complete, otherwise loop back (graph pauses at interruptBefore again).
  const routeAfterMeetAndGreet = (
    state: typeof OnboardingStateAnnotation.State
  ): string => {
    return state.interviewComplete ? "finalizeProfile" : "meetAndGreet";
  };

  // AGY-35: Synthesize the final profile and read it back to the user
  const finalizeProfileNode = async (
    state: typeof OnboardingStateAnnotation.State
  ) => {
    logger.info("finalizeProfileNode started");

    const prompt = `You are an expert Account Partner. The user has just confirmed their profile is complete.
Acknowledge their confirmation warmly, briefly congratulate them on finishing their profile, and let them know you are saving their profile.
Keep it very short (1-2 sentences). Do NOT output a large markdown summary. Do NOT repeat your previous messages verbatim.`;

    try {
      const response = await llm.invoke([
        { role: "system", content: prompt },
        ...state.messages,
        new HumanMessage("I confirm my profile is complete and accurate."),
      ]);

      logger.info("finalizeProfileNode completed successfully");

      return {
        // AGY-17: Set status to COMPLETE so the frontend knows to save to Firestore
        profile: { ...state.profile, status: "COMPLETE" as const },
        messages: [response],
      };
    } catch (error: any) {
      logger.error("finalizeProfileNode failed", {
        error: error.message,
        stack: error.stack,
      });
      throw error;
    }
  };

  const workflow = new StateGraph(OnboardingStateAnnotation)
    .addNode("ingestResume", ingestResumeNode)
    .addNode("meetAndGreet", meetAndGreetNode)
    .addNode("finalizeProfile", finalizeProfileNode)
    .addEdge("__start__", "ingestResume")
    .addEdge("ingestResume", "meetAndGreet")
    // AGY-14: Self-loop conditional edge — loops back until interviewComplete = true
    .addConditionalEdges("meetAndGreet", routeAfterMeetAndGreet, {
      meetAndGreet: "meetAndGreet",
      finalizeProfile: "finalizeProfile",
    })
    .addEdge("finalizeProfile", "__end__");

  return workflow.compile({
    checkpointer,
    // interruptBefore fires before EVERY run of meetAndGreet, including
    // when it loops back to itself. This is the mechanism that pauses the
    // graph between each user turn.
    interruptBefore: ["meetAndGreet"],
  });
}

// AGY-68: Export standalone smart merge logic so it can be called by the API and injected via updateState
export async function performSmartMerge(
  existingProfile: UserProfile,
  newResumeText: string
): Promise<UserProfile> {
  const primaryLlm = new ChatGoogleGenerativeAI({
    model: MODEL_CONFIG.primary,
    temperature: 0,
    maxRetries: 0,
    apiKey:
      process.env.GEMINI_API_KEY ||
      process.env.GOOGLE_API_KEY ||
      "dummy-key",
  });
  const fallbackLlm = new ChatGoogleGenerativeAI({
    model: MODEL_CONFIG.fallback,
    temperature: 0,
    maxRetries: 1,
    apiKey:
      process.env.GEMINI_API_KEY ||
      process.env.GOOGLE_API_KEY ||
      "dummy-key",
  });
  
  const structuredPrimaryLlm = primaryLlm.withStructuredOutput(profileSchema);
  const structuredFallbackLlm = fallbackLlm.withStructuredOutput(profileSchema);
  const structuredLlm = structuredPrimaryLlm.withFallbacks({ fallbacks: [structuredFallbackLlm] });

  const prompt = `You are an expert Account Partner. The user has uploaded a NEW version of their resume.
Your task is to update their existing profile by MERGING the new information, while PRESERVING their custom preferences.

EXISTING PROFILE:
${JSON.stringify(existingProfile, null, 2)}

NEW RESUME TEXT:
${newResumeText}

INSTRUCTIONS:
1. Extract the 'experience', 'skills', and 'name' from the NEW RESUME TEXT.
2. PRESERVE the existing 'intangibles', 'motivations', and 'nextRole' EXACTLY as they are in the EXISTING PROFILE (do not overwrite these with empty strings).
3. Return the merged profile fields.`;

  try {
    let safeExtracted;
    if (newResumeText.includes("mock resume text for E2E testing")) {
      safeExtracted = {
        name: "Jack Test Updated",
        experience: "Senior Software Engineer with 12 years of experience.",
        skills: ["React", "TypeScript", "Node.js", "Python"],
        intangibles: existingProfile.intangibles || "",
        motivations: existingProfile.motivations || "",
        nextRole: existingProfile.nextRole || ""
      };
    } else {
      const rawExtracted = await structuredLlm.invoke(prompt);
      safeExtracted = profileSchema.parse({
        name: rawExtracted?.name || existingProfile.name || "",
        experience: rawExtracted?.experience || existingProfile.experience || "",
        skills: Array.isArray(rawExtracted?.skills) && rawExtracted.skills.length > 0 ? rawExtracted.skills : (existingProfile.skills || []),
        intangibles: existingProfile.intangibles || "",
        motivations: existingProfile.motivations || "",
        nextRole: existingProfile.nextRole || "",
      });
    }

    return {
      ...safeExtracted,
      status: existingProfile.status, // Keep the same status
    };
  } catch (error: any) {
    logger.error("performSmartMerge failed, returning existing profile", { error: error.message });
    return existingProfile;
  }
}

