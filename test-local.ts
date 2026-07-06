import "dotenv/config";
import { createOnboardingWorkflow } from "./src/agents/onboardingWorkflow.js";

async function runTest() {
  console.log("Starting script...");
  const workflow = createOnboardingWorkflow();
  const threadId = "thread-local-" + Date.now();
  const config = { configurable: { thread_id: threadId } };

  // 1. Initialize
  console.log("Initializing...");
  // Inject mock resume so we get a profile!
  await workflow.invoke({ resumeText: "mock resume text for E2E testing", messages: [] }, config);
  
  const state = await workflow.getState(config);
  console.log("Initial profile:", state.values.profile);

  // 2. Stream events
  console.log("Streaming initial...");
  let stream = await workflow.streamEvents(null, { ...config, version: "v2" });
  for await (const event of stream) {
    if (event.event === "on_chat_model_stream") {
      process.stdout.write(event.data.chunk?.content || "");
    }
  }
  console.log("\n--- Initial Stream Done ---");

  // 3. User message
  console.log("Updating state with user message...");
  await workflow.updateState(config, {
    messages: [{ role: "user", content: "Yes, that is accurate. My motivation is helping people." }]
  });

  // 4. Stream response
  console.log("Streaming response...");
  stream = await workflow.streamEvents(null, { ...config, version: "v2" });
  for await (const event of stream) {
    if (event.event === "on_chat_model_stream") {
      process.stdout.write(event.data.chunk?.content || "");
    }
  }
  console.log("\n--- Response Stream Done ---");
  
  // Print final state
  const finalState = await workflow.getState(config);
  console.log("Final State Profile:", finalState.values.profile.status);
}

runTest().catch(console.error);
