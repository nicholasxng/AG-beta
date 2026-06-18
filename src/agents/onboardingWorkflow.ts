import { Annotation, StateGraph, MemorySaver } from "@langchain/langgraph";
import { BaseMessage } from "@langchain/core/messages";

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
  const workflow = new StateGraph(OnboardingStateAnnotation)
    .addNode("ingestResume", async (state) => state)
    .addNode("meetAndGreet", async (state) => state)
    .addNode("finalizeProfile", async (state) => state)
    .addEdge("__start__", "ingestResume")
    .addEdge("ingestResume", "meetAndGreet")
    .addEdge("meetAndGreet", "finalizeProfile")
    .addEdge("finalizeProfile", "__end__");

  const checkpointer = new MemorySaver();
  return workflow.compile({ checkpointer });
}
