import { MemoryGraph, MemoryEntry, MemoryGraphSchema } from "./memory_schema";
import { adminDb } from "./firestore-admin";
import { ChatGoogleGenerativeAI } from "@langchain/google-genai";
import { z } from "zod";

/**
 * Approximates the number of tokens in a JSON serializable object.
 * A common heuristic is 1 token ≈ 4 characters.
 */
export function estimateTokens(obj: any): number {
  const str = JSON.stringify(obj);
  return Math.ceil((str ? str.length : 0) / 4);
}

interface TaggedEntry extends MemoryEntry {
  _type: "entities" | "concepts" | "workstreams";
}

/**
 * Prunes a MemoryGraph so that its JSON stringified representation is under maxTokens.
 * Pruning drops the lowest priority and oldest items first.
 *
 * @param graph The MemoryGraph to prune.
 * @param maxTokens The maximum allowed tokens (default 2000).
 * @returns A new pruned MemoryGraph.
 */
export function pruneMemoryGraph(
  graph: MemoryGraph,
  maxTokens: number = 2000
): MemoryGraph {
  // If the whole graph is already under the limit, return it as is.
  if (estimateTokens(graph) <= maxTokens) {
    return graph;
  }

  // 1. Flatten all entries with their source type tagged
  const allEntries: TaggedEntry[] = [
    ...(graph.entities || []).map((e) => ({ ...e, _type: "entities" as const })),
    ...(graph.concepts || []).map((e) => ({ ...e, _type: "concepts" as const })),
    ...(graph.workstreams || []).map((e) => ({
      ...e,
      _type: "workstreams" as const,
    })),
  ];

  // 2. Sort from most important to keep -> least important to keep
  // Priority: high > medium > low
  // Date: Newer (larger timestamp) > Older (smaller timestamp)
  const priorityWeight: Record<string, number> = {
    high: 3,
    medium: 2,
    low: 1,
  };

  allEntries.sort((a, b) => {
    const weightA = priorityWeight[a.priority as string] || 1;
    const weightB = priorityWeight[b.priority as string] || 1;

    if (weightA !== weightB) {
      return weightB - weightA; // higher weight first
    }

    const dateA = new Date(a.updated_at || a.created_at || 0).getTime();
    const dateB = new Date(b.updated_at || b.created_at || 0).getTime();

    // In case of invalid dates, NaN will be treated carefully, but falling back to 0 works.
    return (isNaN(dateB) ? 0 : dateB) - (isNaN(dateA) ? 0 : dateA);
  });

  // 3. Reconstruct the graph greedily
  const prunedGraph: MemoryGraph = {
    ...graph,
    entities: [],
    concepts: [],
    workstreams: [],
  };

  for (const entry of allEntries) {
    const type = entry._type;
    // Remove the internal _type tag before adding
    const { _type, ...cleanEntry } = entry;

    prunedGraph[type].push(cleanEntry as MemoryEntry);

    // Check if adding this entry exceeded the token limit
    if (estimateTokens(prunedGraph) > maxTokens) {
      // Revert the addition and continue (we might be able to fit a smaller string)
      prunedGraph[type].pop();
    }
  }

  return prunedGraph;
}

const intentClassifier = new ChatGoogleGenerativeAI({
  model: "gemini-2.5-flash",
  apiKey: process.env.GEMINI_API_KEY,
  temperature: 0,
}).withStructuredOutput(z.object({
  hasActionableFacts: z.boolean().describe("True if the events contain factual preferences, active workstreams, or entity relationships that should be remembered."),
  reasoning: z.string().describe("Brief explanation of why facts were or were not found.")
}));

const semanticMerger = new ChatGoogleGenerativeAI({
  model: "gemini-2.5-flash",
  apiKey: process.env.GEMINI_API_KEY,
  temperature: 0.1,
}).withStructuredOutput(MemoryGraphSchema);

export async function processMemoryEvents(uid: string) {
  const eventsRef = adminDb.collection("user_profiles").doc(uid).collection("memory_events");
  
  // 1. Fetch up to 10 events ordered by created_at (ascending)
  const snapshot = await eventsRef
    .orderBy("created_at", "asc")
    .limit(10)
    .get();

  if (snapshot.empty) {
    return;
  }

  const now = Date.now();
  const LOCK_TIMEOUT_MS = 5 * 60 * 1000;
  const processingAtIso = new Date().toISOString();

  // 2. Safely acquire locks within a transaction
  const lockedDocsData = await adminDb.runTransaction(async (t: any) => {
    const freshDocs = await Promise.all(snapshot.docs.map((doc: any) => t.get(doc.ref)));
    
    let poisonPills: any[] = [];
    let validDocs: any[] = [];

    for (const freshDoc of freshDocs) {
      if (!freshDoc.exists) continue;
      
      const data = freshDoc.data();
      const lockTime = data.processing_at ? new Date(data.processing_at as string).getTime() : 0;
      
      if (!data.processing_at || (now - lockTime) > LOCK_TIMEOUT_MS) {
        if ((data.processing_attempts || 0) >= 3) {
          poisonPills.push(freshDoc);
        } else {
          validDocs.push(freshDoc);
        }
      }
    }

    // Process poison pills
    poisonPills.forEach((doc: any) => {
      const dlqRef = adminDb.collection("user_profiles").doc(uid).collection("memory_events_dlq").doc(doc.id);
      t.set(dlqRef, { ...doc.data(), failed_at: new Date().toISOString() });
      t.delete(doc.ref);
    });

    // Lock valid docs
    validDocs.forEach((doc: any) => {
      const data = doc.data();
      t.update(doc.ref, { 
        processing_at: processingAtIso,
        processing_attempts: (data.processing_attempts || 0) + 1
      });
    });

    // Return the locked valid docs (and their references) so we can process them
    return validDocs.map((doc: any) => ({ ref: doc.ref, data: doc.data() }));
  });

  if (lockedDocsData.length === 0) return;

  // Combine events into a single transcript
  const eventsText = lockedDocsData.map((doc: any) => {
    const data = doc.data;
    return `[${(data.sender || "unknown").toUpperCase()}]: ${data.text}`;
  }).join("\n");

  // 2. Filter using intent classifier
  let intentResult;
  try {
    intentResult = await intentClassifier.invoke([
      { role: "system", content: "You are an AI assistant that determines if a conversation transcript contains actionable facts (e.g., factual preferences, active workstreams, or entity relationships) worth remembering. Ignore phatic chatter." },
      { role: "user", content: `Transcript:\n${eventsText}` }
    ]);
  } catch (err) {
    console.error("Intent classifier failed:", err);
    return;
  }

  if (!intentResult.hasActionableFacts) {
    // Delete processed events (phatic chatter)
    const deleteBatch = adminDb.batch();
    lockedDocsData.forEach((doc: any) => {
      deleteBatch.delete(doc.ref);
    });
    await deleteBatch.commit();
    return;
  }

  const MAX_RETRIES = 3;
  for (let attempt = 1; attempt <= MAX_RETRIES; attempt++) {
    // 3. Read existing memory graph outside transaction
    const memoryRef = adminDb.collection("user_profiles").doc(uid).collection("memory").doc("graph");
    const memoryDoc = await memoryRef.get();
    let currentGraph: MemoryGraph = { entities: [], concepts: [], workstreams: [], version: 0 };
    
    if (memoryDoc.exists) {
      currentGraph = memoryDoc.data() as MemoryGraph;
    }

    // 4. Prompt Semantic Merge LLM outside transaction
    const prompt = `
    Merge the following new conversational facts into the existing memory graph.
    Update existing entries where applicable, or add new ones.
    
    Existing Graph:
    ${JSON.stringify(currentGraph, null, 2)}
    
    New Transcript:
    ${eventsText}
    `;

    let mergedGraph;
    try {
      mergedGraph = await semanticMerger.invoke([
        { role: "user", content: prompt }
      ]);
    } catch (err) {
      console.error("Semantic merger failed:", err);
      return; // Do not throw, return so next cron sweep retries
    }

    // Apply token-aware semantic pruning
    const prunedGraph = pruneMemoryGraph(mergedGraph as MemoryGraph, 2000);
    
    // Increment version for OCC
    prunedGraph.version = (currentGraph.version || 0) + 1;
    prunedGraph.uid = uid;
    prunedGraph.last_extracted_at = new Date().toISOString();

    // 5. Use Optimistic Concurrency Control (OCC) logic inside transaction
    try {
      await adminDb.runTransaction(async (transaction: any) => {
        // Re-verify that we still hold the lock on all events before merging
        const freshEvents = await Promise.all(lockedDocsData.map((doc: any) => transaction.get(doc.ref)));
        for (const freshEvent of freshEvents) {
          if (!freshEvent.exists) {
            throw new Error("OCC collision: Event already deleted by another worker");
          }
          if (freshEvent.data()?.processing_at !== processingAtIso) {
            throw new Error("OCC collision: Lock was stolen by another worker");
          }
        }

        const freshDoc = await transaction.get(memoryRef);
        const freshVersion = freshDoc.exists ? (freshDoc.data()?.version || 0) : 0;
        const currentVersion = currentGraph.version || 0;
        
        if (freshVersion !== currentVersion) {
          throw new Error("OCC collision: Memory graph version mismatch");
        }
        
        // Write back
        transaction.set(memoryRef, prunedGraph);
        
        // 6. Delete processed events
        lockedDocsData.forEach((doc: any) => {
          transaction.delete(doc.ref);
        });
      });
      break; // Success, break out of retry loop
    } catch (err: any) {
      if (err.message && err.message.includes("OCC collision")) {
        console.warn(`OCC collision on attempt ${attempt} for user ${uid}: ${err.message}`);
        if (attempt === MAX_RETRIES) {
          console.error("Max OCC retries reached.");
          return; // Let next cron sweep retry
        }
        // Will retry
      } else {
        console.error("Memory graph OCC transaction failed:", err);
        return; // Unhandled error, let next sweep retry
      }
    }
  }
}
