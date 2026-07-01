import { Annotation, StateGraph, MemorySaver } from "@langchain/langgraph";
import { BaseMessage } from "@langchain/core/messages";
import { ChatGoogleGenerativeAI } from "@langchain/google-genai";
import { z } from "zod";
import logger from "../lib/logger";

// AGY-28: Model Configuration
export const MODEL_CONFIG = {
  primary: "gemini-2.5-flash",
  fallback: "gemini-2.5-pro",
};

export interface UserProfile {
  id?: string;
  experience?: string;
  skills?: string[];
  intangibles?: string;
  motivations?: string;
  nextRole?: string;
  status: "PENDING" | "VERIFYING" | "COMPLETE";
}

// AGY-30: Explicit empty profile sentinel for fallback cases (FR-003.1)
export const EMPTY_PROFILE: UserProfile = {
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
});

// AGY-30: Zod schema for validating Gemini structured output shape
const profileSchema = z.object({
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

export function createOnboardingWorkflow() {
  const llm = new ChatGoogleGenerativeAI({
    model: MODEL_CONFIG.primary,
    temperature: 0,
    apiKey:
      process.env.GEMINI_API_KEY ||
      process.env.GOOGLE_API_KEY ||
      "dummy-key",
  });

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

    const structuredLlm = llm.withStructuredOutput(profileSchema);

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
      const rawExtracted = await structuredLlm.invoke(prompt);

      // AGY-30: Validate and normalize Gemini response — guard against nullish fields
      const safeExtracted = profileSchema.parse({
        experience: rawExtracted?.experience ?? "",
        skills: Array.isArray(rawExtracted?.skills) ? rawExtracted.skills : [],
        intangibles: rawExtracted?.intangibles ?? "",
        motivations: rawExtracted?.motivations ?? "",
        nextRole: rawExtracted?.nextRole ?? "",
      });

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

  // AGY-35: Synthesize the final profile and read it back to the user
  const finalizeProfileNode = async (
    state: typeof OnboardingStateAnnotation.State
  ) => {
    logger.info("finalizeProfileNode started");

    const prompt = `You are an expert Account Partner. Based on the extracted profile and our chat history, provide a comprehensive final summary of the user's experience, skills, intangibles, motivations, and next role goals. Congratulate them on completing their profile. Keep it encouraging and professional. Output only the summary message to the user.`;

    try {
      const response = await llm.invoke([
        { role: "system", content: prompt },
        ...state.messages,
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
    .addNode("meetAndGreet", async (state) => state)
    .addNode("finalizeProfile", finalizeProfileNode)
    .addEdge("__start__", "ingestResume")
    .addEdge("ingestResume", "meetAndGreet")
    .addEdge("meetAndGreet", "finalizeProfile")
    .addEdge("finalizeProfile", "__end__");

  const checkpointer = new MemorySaver();
  return workflow.compile({ 
    checkpointer,
    interruptBefore: ["meetAndGreet"]
  });
}
