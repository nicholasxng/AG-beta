import { adminDb } from '../api/lib/firestore-admin';
import { BaseCheckpointSaver, Checkpoint, CheckpointMetadata, CheckpointTuple } from "@langchain/langgraph-checkpoint";
import { RunnableConfig } from "@langchain/core/runnables";

export class FirestoreSaver extends BaseCheckpointSaver {
  constructor() {
    super();
  }

  async getTuple(config: RunnableConfig): Promise<CheckpointTuple | undefined> {
    const thread_id = config.configurable?.thread_id;
    if (!thread_id) return undefined;
    
    // Simplest approach: one document per thread
    const docRef = adminDb.collection("checkpoints").doc(thread_id);
    const snapshot = await docRef.get();
    
    if (snapshot.exists) {
      const data = snapshot.data() as any;
      if (data && data.checkpointData) {
        return {
          config,
          checkpoint: JSON.parse(data.checkpointData) as Checkpoint,
          metadata: (data.metadataData ? JSON.parse(data.metadataData) : {}) as CheckpointMetadata,
        };
      }
    }
    return undefined;
  }

  async *list(config: RunnableConfig, options?: any): AsyncGenerator<CheckpointTuple> {
    const thread_id = config.configurable?.thread_id;
    if (!thread_id) return;
    
    const docRef = adminDb.collection("checkpoints").doc(thread_id);
    const snapshot = await docRef.get();
    if (snapshot.exists) {
      const data = snapshot.data() as any;
      if (data && data.checkpointData) {
        yield {
          config,
          checkpoint: JSON.parse(data.checkpointData) as Checkpoint,
          metadata: (data.metadataData ? JSON.parse(data.metadataData) : {}) as CheckpointMetadata,
        };
      }
    }
  }

  async put(config: RunnableConfig, checkpoint: Checkpoint, metadata: CheckpointMetadata): Promise<RunnableConfig> {
    const thread_id = config.configurable?.thread_id;
    if (!thread_id) return config;

    const docRef = adminDb.collection("checkpoints").doc(thread_id);
    await docRef.set({
      checkpointData: JSON.stringify(checkpoint),
      metadataData: JSON.stringify(metadata),
      updatedAt: new Date().toISOString()
    });

    return config;
  }

  async putWrites(config: RunnableConfig, writes: any[], taskId: string): Promise<void> {
    // Basic implementation to satisfy abstract interface
  }

  async deleteThread(threadId: string): Promise<void> {
    // Basic implementation to satisfy abstract interface
  }
}
