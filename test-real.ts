import { createOnboardingWorkflow } from "./src/agents/onboardingWorkflow.ts";
import { HumanMessage } from "@langchain/core/messages";
import * as dotenv from "dotenv";
dotenv.config();

async function run() {
  const workflow = createOnboardingWorkflow();
  const threadId = "thread-" + Date.now();
  const config = { configurable: { thread_id: threadId } };

  console.log("--- Turn 1 (Upload Mock) ---");
  const result1 = await workflow.invoke({
    resumeText: "Senior Software Engineer with 10 years of experience. Python, React.",
  }, config);
  console.log("Profile:", result1.profile);
  console.log("Messages length:", result1.messages.length);

  console.log("--- Turn 2 (User replies) ---");
  // Inject user message
  await workflow.updateState(config, {
    messages: [new HumanMessage("yes. you seemed to have captured it accurately")]
  });

  // Resume graph
  try {
    const stream = await workflow.streamEvents(null, { ...config, version: "v2" });
    for await (const event of stream) {
      if (event.event === "on_chat_model_stream") {
        console.log("STREAM CHUNK:", event.data.chunk?.content);
      }
    }
  } catch (e: any) {
    console.error("STREAM ERROR:", e.message);
  }

  const finalState = await workflow.getState(config);
  const lastAi = finalState.values.messages.filter((m: any) => m.role === 'assistant' || m._getType?.() === 'ai').pop();
  console.log("LAST AI MESSAGE:", lastAi?.content);
}

run();
