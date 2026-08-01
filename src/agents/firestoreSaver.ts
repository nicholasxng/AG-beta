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
        let checkpoint;
        let metadata;
        try {
          checkpoint = await this.serde.loadsTyped("json", data.checkpointData);
          metadata = data.metadataData ? await this.serde.loadsTyped("json", data.metadataData) : {};
        } catch (e) {
          // Fallback for older checkpoints written with JSON.stringify
          checkpoint = JSON.parse(data.checkpointData);
          metadata = data.metadataData ? JSON.parse(data.metadataData) : {};
        }

        return {
          config,
          checkpoint: checkpoint as Checkpoint,
          metadata: metadata as CheckpointMetadata,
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
        let checkpoint;
        let metadata;
        try {
          checkpoint = await this.serde.loadsTyped("json", data.checkpointData);
          metadata = data.metadataData ? await this.serde.loadsTyped("json", data.metadataData) : {};
        } catch (e) {
          checkpoint = JSON.parse(data.checkpointData);
          metadata = data.metadataData ? JSON.parse(data.metadataData) : {};
        }

        yield {
          config,
          checkpoint: checkpoint as Checkpoint,
          metadata: metadata as CheckpointMetadata,
        };
      }
    }
  }

  async put(config: RunnableConfig, checkpoint: Checkpoint, metadata: CheckpointMetadata): Promise<RunnableConfig> {
    const thread_id = config.configurable?.thread_id;
    if (!thread_id) return config;

    const docRef = adminDb.collection("checkpoints").doc(thread_id);
    
    // Utilize the langgraph checkpointer's serde to properly serialize LangChain Message classes
    const [[, serializedCheckpoint], [, serializedMetadata]] = await Promise.all([
      this.serde.dumpsTyped(checkpoint),
      this.serde.dumpsTyped(metadata)
    ]);

    // Firestore accepts strings or objects, the default JSON serde returns strings
    const checkData = typeof serializedCheckpoint === "string" 
      ? serializedCheckpoint 
      : new TextDecoder().decode(serializedCheckpoint as Uint8Array);
      
    const metaData = typeof serializedMetadata === "string" 
      ? serializedMetadata 
      : new TextDecoder().decode(serializedMetadata as Uint8Array);

    await docRef.set({
      checkpointData: checkData,
      metadataData: metaData,
      updatedAt: new Date().toISOString()
    });

    return config;
  }

  async putWrites(config: RunnableConfig, writes: any[], taskId: string): Promise<void> {
    // TODO: Basic implementation to satisfy abstract interface.
    // If parallel fan-out nodes are added later, writes will silently drop. Needs full implementation.
  }

  async deleteThread(threadId: string): Promise<void> {
    // TODO: Basic implementation to satisfy abstract interface.
  }
}
