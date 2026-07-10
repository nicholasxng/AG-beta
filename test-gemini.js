import { ChatGoogleGenerativeAI } from "@langchain/google-genai";
import { SystemMessage, HumanMessage } from "@langchain/core/messages";

const llm = new ChatGoogleGenerativeAI({
  model: "gemini-3.5-flash",
  apiKey: process.env.GEMINI_API_KEY || "dummy",
});

async function run() {
  try {
    console.log("Testing only system message...");
    await llm.invoke([new SystemMessage("You are a helpful assistant")]);
    console.log("Success");
  } catch (e) {
    console.error("Error with system only:", e.message);
  }
}
run();
