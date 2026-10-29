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
        let checkpoint: Checkpoint;
        let metadata: CheckpointMetadata;
        try {
          checkpoint = (await this.serde.loadsTyped('json', data.checkpointData)) as Checkpoint;
          metadata = data.metadataData
            ? ((await this.serde.loadsTyped('json', data.metadataData)) as CheckpointMetadata)
            : ({} as CheckpointMetadata);
        } catch (e) {
          // Fallback for older checkpoints written with JSON.stringify
          checkpoint = JSON.parse(data.checkpointData);
          metadata = data.metadataData ? JSON.parse(data.metadataData) : {};
        }

        // Fetch all pending writes for this thread and filter in JS by checkpoint.id
        // Avoids requiring composite indexes on Firestore and handles fallback/default IDs defensively
        const pendingWrites = await this._loadPendingWrites(thread_id, checkpoint.id);

        return {
          config,
          checkpoint,
          metadata,
          pendingWrites,
        };
      }
    }
    return undefined;
  }

  private async _loadPendingWrites(threadId: string, checkpointId: string): Promise<[string, string, any][]> {
    try {
      const writesCollection = adminDb.collection('checkpoints').doc(threadId).collection('writes');
      const writesSnapshot = await writesCollection.get();

      if (writesSnapshot.empty) {
        return [];
      }

      const pendingWrites: [string, string, any][] = [];

      for (const doc of writesSnapshot.docs) {
        const d = doc.data();
        // Match writes specifically for this checkpoint or legacy unkeyed writes
        if (d.checkpoint_id === checkpointId || !d.checkpoint_id) {
          const rawWrites: Array<{ channel: string; value: string; idx: number }> = d.writes || [];
          // Preserve idx creation order for channel reducers
          const sortedWrites = [...rawWrites].sort((a, b) => a.idx - b.idx);

          for (const w of sortedWrites) {
            let deserializedVal;
            try {
              deserializedVal = await this.serde.loadsTyped('json', w.value);
            } catch (err) {
              deserializedVal = typeof w.value === 'string' ? JSON.parse(w.value) : w.value;
            }
            pendingWrites.push([d.taskId, w.channel, deserializedVal]);
          }
        }
      }

      return pendingWrites;
    } catch (err: any) {
      // If subcollection read fails, return empty array rather than failing whole getTuple
      return [];
    }
  }

  async *list(config: RunnableConfig, _options?: any): AsyncGenerator<CheckpointTuple> {
    const thread_id = config.configurable?.thread_id;
    if (!thread_id) return;

    const docRef = adminDb.collection('checkpoints').doc(thread_id);
    const snapshot = await docRef.get();
    if (snapshot.exists) {
      const data = snapshot.data() as any;
      if (data && data.checkpointData) {
        let checkpoint: Checkpoint;
        let metadata: CheckpointMetadata;
        try {
          checkpoint = (await this.serde.loadsTyped('json', data.checkpointData)) as Checkpoint;
          metadata = data.metadataData
            ? ((await this.serde.loadsTyped('json', data.metadataData)) as CheckpointMetadata)
            : ({} as CheckpointMetadata);
        } catch (e) {
          checkpoint = JSON.parse(data.checkpointData);
          metadata = data.metadataData ? JSON.parse(data.metadataData) : {};
        }

        const pendingWrites = await this._loadPendingWrites(thread_id, checkpoint.id);

        yield {
          config,
          checkpoint,
          metadata,
          pendingWrites,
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

    // Parent-scoped purge: delete writes created against the parent checkpoint that was just committed/folded
    // In-flight tasks writing against the new checkpoint or other active branches are preserved.
    const parentCheckpointId = config.configurable?.checkpoint_id;
    if (parentCheckpointId) {
      try {
        const writesCollection = adminDb.collection('checkpoints').doc(thread_id).collection('writes');
        const writesSnap = await writesCollection.get();
        if (!writesSnap.empty) {
          const batch = adminDb.batch();
          let hasDeletes = false;
          writesSnap.docs.forEach((doc: any) => {
            const d = doc.data();
            if (d.checkpoint_id === parentCheckpointId) {
              batch.delete(doc.ref);
              hasDeletes = true;
            }
          });
          if (hasDeletes) {
            await batch.commit().catch(() => {});
          }
        }
      } catch (purgeErr: any) {
        // Non-blocking: failure to purge should not fail checkpoint commitment
      }
    }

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
    // Unique document key prevents silent overwrites if multiple batches are written for the same task
    const uniqueSuffix = `${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
    const writeDocRef = writesCollection.doc(`${taskId}_${checkpoint_id || 'default'}_${uniqueSuffix}`);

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
      const writesSnap = await threadDocRef
        .collection('writes')
        .get()
        .catch(() => null);
      if (writesSnap && !writesSnap.empty) {
        const batch = adminDb.batch();
        writesSnap.docs.forEach((doc: any) => batch.delete(doc.ref));
        await batch.commit().catch(() => {});
      }
      await threadDocRef.delete().catch(() => {});
    }
  }
}
