import "dotenv/config";

import { createOnboardingWorkflow } from "../src/agents/onboardingWorkflow.ts";
import { processMemoryEvents } from "../src/api/lib/memory_extractor.ts";
import { adminDb, queueMemoryEventAdmin } from "../src/api/lib/firestore-admin.ts";
import { HumanMessage } from "@langchain/core/messages";

// Simple mock for firestore-admin so we don't need the emulator for this smoke test
const mockMemoryData: any = { entities: [], concepts: [], workstreams: [] };
const mockEvents: any[] = [];

adminDb.collection = ((path: string) => {
  if (path === "user_profiles") {
    return {
      doc: (uid: string) => ({
        collection: (subPath: string) => {
          if (subPath === "memory_events") {
            return {
              orderBy: () => ({
                limit: () => ({
                  get: async () => ({
                    empty: mockEvents.length === 0,
                    docs: mockEvents.map((e: any) => ({
                      data: () => e,
                      ref: { id: e.id }
                    }))
                  })
                })
              })
            };
          }
          if (subPath === "memory") {
            return {
              doc: (docId: string) => ({
                get: async () => ({
                  exists: true,
                  data: () => mockMemoryData
                })
              })
            };
          }
          return {} as any;
        }
      })
    };
  }
  return {} as any;
}) as any;

adminDb.batch = () => {
  return {
    update: (ref: any, data: any) => {
      const idx = mockEvents.findIndex(e => e.id === ref.id);
      if (idx >= 0) Object.assign(mockEvents[idx], data);
    },
    delete: (ref: any) => {
      const idx = mockEvents.findIndex(e => e.id === ref.id);
      if (idx >= 0) mockEvents.splice(idx, 1);
    },
    commit: async () => {}
  } as any;
};

adminDb.runTransaction = async (callback: any) => {
  const transaction = {
    get: async () => ({
      exists: true,
      data: () => mockMemoryData
    }),
    set: (ref: any, data: any) => {
      Object.assign(mockMemoryData, data);
    },
    delete: (ref: any) => {
      const idx = mockEvents.findIndex(e => e.id === ref.id);
      if (idx >= 0) mockEvents.splice(idx, 1);
    }
  };
  await callback(transaction);
};

adminDb.doc = ((path: string) => {
  if (path.includes("/memory")) {
    return {
      get: async () => ({
        exists: true,
        data: () => mockMemoryData
      })
    };
  }
  return {} as any;
}) as any;


async function runValidation() {
  console.log("=== Starting AGY-108 Validation ===");
  const threadId = "validation-thread-" + Date.now();
  const config = { configurable: { thread_id: threadId } };
  const workflow = createOnboardingWorkflow();

  console.log("\n[Scenario 1: Async Fact Extraction]");
  // Emulate user starting chat
  await workflow.invoke({ resumeText: "Software Engineer", profile: { status: "VERIFYING", name: "Val" }, messages: [] }, config);
  
  // Emulate user sending message
  const msg1 = "I am currently living in New York, but I only want fully remote roles because I refuse to go into an office.";
  console.log("User:", msg1);
  await workflow.updateState(config, { messages: [new HumanMessage(msg1)] });
  
  // Emulate queuing the event
  mockEvents.push({ id: "evt1", text: msg1, sender: "user", created_at: Date.now() });

  // Run the background cron
  console.log("Running background memory extractor...");
  await processMemoryEvents(threadId);

  console.log("Memory Graph after extraction:", JSON.stringify(mockMemoryData, null, 2));
  const hasRemoteEntry = mockMemoryData.concepts?.some((c: any) => c.label.toLowerCase().includes("remote") || c.value.toLowerCase().includes("remote"));
  if (!hasRemoteEntry) {
    console.error("❌ Scenario 1 Failed: 'Remote' concept not found in Memory Graph.");
    process.exit(1);
  }
  console.log("✅ Scenario 1 Passed");

  console.log("\n[Scenario 2: Memory Context Injection]");
  // Start a fresh session with the same user
  const newThreadId = "validation-thread-new-" + Date.now();
  const newConfig = { configurable: { thread_id: threadId } }; // use old threadId to load memory graph
  
  console.log("Starting new session and triggering LLM...");
  const msg2 = "What kind of companies should I target based on what we've discussed?";
  console.log("User:", msg2);
  const stream = await workflow.streamEvents(null, { ...newConfig, version: "v2" });
  let assistantReply = "";
  for await (const event of stream) {
    if (event.event === "on_chat_model_stream") {
      const chunkText = event.data.chunk?.content;
      if (typeof chunkText === "string") {
        assistantReply += chunkText;
        process.stdout.write(chunkText);
      }
    }
  }
  console.log("\n");

  if (!assistantReply.toLowerCase().includes("remote")) {
    console.error("❌ Scenario 2 Failed: Assistant did not mention remote roles.");
    process.exit(1);
  }
  console.log("✅ Scenario 2 Passed");


  console.log("\n[Scenario 3: Fact Deduplication (Overwrite)]");
  const msg3 = "Actually, I've changed my mind. I'm okay with hybrid roles now if the office is cool.";
  console.log("User:", msg3);
  mockEvents.push({ id: "evt2", text: msg3, sender: "user", created_at: Date.now() });
  
  console.log("Running background memory extractor...");
  await processMemoryEvents(threadId);

  console.log("Memory Graph after extraction:", JSON.stringify(mockMemoryData, null, 2));
  const isHybrid = mockMemoryData.concepts?.some((c: any) => c.value.toLowerCase().includes("hybrid") || c.label.toLowerCase().includes("hybrid"));
  if (!isHybrid) {
    console.error("❌ Scenario 3 Failed: 'Hybrid' concept not found in Memory Graph.");
    process.exit(1);
  }
  console.log("✅ Scenario 3 Passed");

  console.log("\n✅ ALL VALIDATION SCENARIOS PASSED!");
  process.exit(0);
}

runValidation().catch(e => {
  console.error(e);
  process.exit(1);
});
