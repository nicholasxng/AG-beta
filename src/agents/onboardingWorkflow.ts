import { Annotation, StateGraph, MemorySaver } from "@langchain/langgraph";
import { BaseMessage } from "@langchain/core/messages";
import { ChatGoogleGenerativeAI } from "@langchain/google-genai";
import { z } from "zod";
import logger from "../lib/logger";

export interface UserProfile {
  id?: string;
  experience?: string;
  skills?: string[];
  intangibles?: string;
  motivations?: string;
  nextRole?: string;
  status: "PENDING" | "VERIFYING" | "COMPLETE";
}

export const OnboardingStateAnnotation = Annotation.Root({
  messages: Annotation<BaseMessage[]>({
    reducer: (x, y) => x.concat(y),
    default: () => [],
  }),
  profile: Annotation<UserProfile>({
    reducer: (x, y) => ({ ...x, ...y }),
    default: () => ({ status: "PENDING" }),
  }),
  resumeText: Annotation<string>({
    reducer: (x, y) => y ?? x,
    default: () => "",
  }),
});

export function createOnboardingWorkflow() {
  const llm = new ChatGoogleGenerativeAI({
    model: "gemini-2.5-flash",
    temperature: 0,
    apiKey: process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY || "dummy-key",
  });

  const profileSchema = z.object({
    experience: z.string().describe("Extracted professional history. Summarize key roles and achievements."),
    skills: z.array(z.string()).describe("List of hard and soft skills extracted from the resume."),
    intangibles: z.string().describe("Behavioral/working style characteristics inferred from the resume."),
    motivations: z.string().describe("Driving factors or potential career motivations."),
    nextRole: z.string().describe("Desired future position based on career trajectory."),
  });

  const ingestResumeNode = async (state: typeof OnboardingStateAnnotation.State) => {
    if (!state.resumeText) {
      logger.error("ingestResumeNode failed: No resume text provided");
      throw new Error("No resume text provided");
    }

    logger.info("ingestResumeNode started", { resumeLength: state.resumeText.length });

    const structuredLlm = llm.withStructuredOutput(profileSchema);

    const prompt = `You are an expert technical recruiter and account partner.
Extract a comprehensive professional profile from the following resume text.
If any information is not explicitly stated, make a reasonable, professional inference based on their background.

Resume Text:
${state.resumeText}
`;

    logger.debug("ingestResumeNode invoking LLM", { promptLength: prompt.length });

    try {
      const extractedProfile = await structuredLlm.invoke(prompt);

      logger.info("ingestResumeNode completed successfully", {
        extractedProfileKeys: Object.keys(extractedProfile),
      });
      logger.debug("ingestResumeNode result details", { profile: extractedProfile });

      return {
        profile: {
          ...extractedProfile,
          status: "VERIFYING" as const,
        },
      };
    } catch (error: any) {
      logger.error("ingestResumeNode extraction failed", {
        error: error.message,
        stack: error.stack,
      });
      throw new Error("EXTRACTION_FAILED");
    }
  };

  const workflow = new StateGraph(OnboardingStateAnnotation)
    .addNode("ingestResume", ingestResumeNode)
    .addNode("meetAndGreet", async (state) => state)
    .addNode("finalizeProfile", async (state) => state)
    .addEdge("__start__", "ingestResume")
    .addEdge("ingestResume", "meetAndGreet")
    .addEdge("meetAndGreet", "finalizeProfile")
    .addEdge("finalizeProfile", "__end__");

  const checkpointer = new MemorySaver();
  return workflow.compile({ checkpointer });
}
