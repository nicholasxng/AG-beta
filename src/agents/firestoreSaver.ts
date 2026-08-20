import { adminDb } from '../api/lib/firestore-admin';
import { BaseCheckpointSaver, Checkpoint, CheckpointMetadata, CheckpointTuple } from '@langchain/langgraph-checkpoint';
import { RunnableConfig } from '@langchain/core/runnables';

export class FirestoreSaver extends BaseCheckpointSaver {
  constructor() {
    super();
  }

  async getTuple(config: RunnableConfig): Promise<CheckpointTuple | undefined> {
    const thread_id = config.configurable?.thread_id;
    if (!thread_id) return undefined;

    // Simplest approach: one document per thread
    const docRef = adminDb.collection('checkpoints').doc(thread_id);
    const snapshot = await docRef.get();

    if (snapshot.exists) {
      const data = snapshot.data() as any;
      if (data && data.checkpointData) {
        let checkpoint;
        let metadata;
        try {
          checkpoint = await this.serde.loadsTyped('json', data.checkpointData);
          metadata = data.metadataData ? await this.serde.loadsTyped('json', data.metadataData) : {};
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

    const docRef = adminDb.collection('checkpoints').doc(thread_id);
    const snapshot = await docRef.get();
    if (snapshot.exists) {
      const data = snapshot.data() as any;
      if (data && data.checkpointData) {
        let checkpoint;
        let metadata;
        try {
          checkpoint = await this.serde.loadsTyped('json', data.checkpointData);
          metadata = data.metadataData ? await this.serde.loadsTyped('json', data.metadataData) : {};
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

    const docRef = adminDb.collection('checkpoints').doc(thread_id);

    // Utilize the langgraph checkpointer's serde to properly serialize LangChain Message classes
    const [[, serializedCheckpoint], [, serializedMetadata]] = await Promise.all([
      this.serde.dumpsTyped(checkpoint),
      this.serde.dumpsTyped(metadata),
    ]);

    // Firestore accepts strings or objects, the default JSON serde returns strings
    const checkData =
      typeof serializedCheckpoint === 'string'
        ? serializedCheckpoint
        : new TextDecoder().decode(serializedCheckpoint as Uint8Array);

    const metaData =
      typeof serializedMetadata === 'string'
        ? serializedMetadata
        : new TextDecoder().decode(serializedMetadata as Uint8Array);

    await docRef.set({
      checkpointData: checkData,
      metadataData: metaData,
      updatedAt: new Date().toISOString(),
    });

    return config;
  }

  async putWrites(config: RunnableConfig, writes: [string, any][], taskId: string, taskPath?: string): Promise<void> {
    const thread_id = config.configurable?.thread_id;
    const checkpoint_ns = config.configurable?.checkpoint_ns ?? '';
    const checkpoint_id = config.configurable?.checkpoint_id ?? '';
    if (!thread_id) return;

    const serializedWrites = await Promise.all(
      writes.map(async ([channel, value], idx) => {
        const [, serializedValue] = await this.serde.dumpsTyped(value);
        const valData =
          typeof serializedValue === 'string'
            ? serializedValue
            : new TextDecoder().decode(serializedValue as Uint8Array);
        return {
          channel,
          value: valData,
          idx,
        };
      }),
    );

    const writesCollection = adminDb.collection('checkpoints').doc(thread_id).collection('writes');
    const writeDocRef = writesCollection.doc(`${taskId}_${checkpoint_id || 'default'}`);

    await writeDocRef.set({
      taskId,
      taskPath: taskPath ?? '',
      checkpoint_ns,
      checkpoint_id,
      writes: serializedWrites,
      updatedAt: new Date().toISOString(),
    });
  }

  async deleteThread(threadId: string): Promise<void> {
    if (!threadId) return;

    const threadDocRef = adminDb.collection('checkpoints').doc(threadId);

    if (typeof adminDb.recursiveDelete === 'function') {
      try {
        await adminDb.recursiveDelete(threadDocRef);
      } catch (err: any) {
        // Idempotent: ignore errors if doc or subcollections don't exist
      }
    } else {
      const writesSnap = await threadDocRef.collection('writes').get().catch(() => null);
      if (writesSnap && !writesSnap.empty) {
        const batch = adminDb.batch();
        writesSnap.docs.forEach((doc: any) => batch.delete(doc.ref));
        await batch.commit().catch(() => {});
      }
      await threadDocRef.delete().catch(() => {});
    }
  }
}
