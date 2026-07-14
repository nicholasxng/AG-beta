import { createOnboardingWorkflow } from "./src/agents/onboardingWorkflow.ts";
import { HumanMessage } from "@langchain/core/messages";
import { config } from "dotenv";

config();

async function run() {
  const workflow = createOnboardingWorkflow();
  const threadId = "test-thread-01";
  const cfg = { configurable: { thread_id: threadId } };
  
  // 1. Manually set state to COMPLETE profile and start the graph
  await workflow.updateState(cfg, {
    profile: { status: "COMPLETE", name: "Test User" },
  });
  
  console.log("Invoking with empty messages to trigger start...");
  await workflow.invoke({ resumeText: "", messages: [] }, cfg);
  
  // 2. The graph should now be paused before casualChat.
  const state1 = await workflow.getState(cfg);
  console.log("State after invoke:", state1.next);
  
  // 3. User sends a message
  console.log("User sending message...");
  await workflow.updateState(cfg, {
    messages: [new HumanMessage("Hello, I am testing")]
  });
  
  // 4. Stream events
  console.log("Streaming events...");
  try {
    const stream = await workflow.streamEvents(null, { ...cfg, version: "v2" });
    for await (const event of stream) {
      if (event.event === "on_chat_model_stream") {
        process.stdout.write(event.data.chunk?.content || "");
      }
    }
  } catch (e: any) {
    console.error("\nError during streamEvents:", e.message);
  }
}
run();
