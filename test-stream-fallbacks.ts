import "dotenv/config";
import { ChatGoogleGenerativeAI } from "@langchain/google-genai";
import { RunnableLambda } from "@langchain/core/runnables";

async function testStream() {
  const primaryLlm = new ChatGoogleGenerativeAI({
    model: "gemini-2.5-flash",
    temperature: 0,
    apiKey: process.env.GEMINI_API_KEY,
  });
  
  const fallbackLlm = new ChatGoogleGenerativeAI({
    model: "gemini-2.5-pro",
    temperature: 0,
    apiKey: process.env.GEMINI_API_KEY,
  });

  const llmWithFallbacks = primaryLlm.withFallbacks({ fallbacks: [fallbackLlm] });
  
  console.log("Streaming with fallbacks...");
  const streamEvents = await llmWithFallbacks.streamEvents("Say hello", { version: "v2" });
  let count = 0;
  for await (const event of streamEvents) {
    if (event.event === "on_chat_model_stream") {
      count++;
      process.stdout.write(event.data.chunk?.content || "");
    }
  }
  console.log(`\nStream with fallbacks yielded ${count} chunks.`);

  console.log("\nStreaming without fallbacks...");
  const streamEvents2 = await primaryLlm.streamEvents("Say hello", { version: "v2" });
  let count2 = 0;
  for await (const event of streamEvents2) {
    if (event.event === "on_chat_model_stream") {
      count2++;
      process.stdout.write(event.data.chunk?.content || "");
    }
  }
  console.log(`\nStream without fallbacks yielded ${count2} chunks.`);
}

testStream().catch(console.error);
