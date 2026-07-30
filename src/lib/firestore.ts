import { adminDb } from '../api/lib/firestore-admin.ts';
import { Profile } from '../types';
import { BaseCheckpointSaver, Checkpoint, CheckpointMetadata, CheckpointTuple } from "@langchain/langgraph-checkpoint";
import { RunnableConfig } from "@langchain/core/runnables";

export async function saveUserProfile(userId: string, profile: Profile): Promise<void> {
  if (!userId || userId.trim() === '') {
    throw new Error('userId is required to save user profile');
  }
  const profileRef = adminDb.collection('user_profiles').doc(userId);
  await profileRef.set(profile, { merge: true });
}

export async function deleteUserProfile(userId: string): Promise<void> {
  if (!userId || userId.trim() === '') {
    throw new Error('userId is required to delete user profile');
  }
  const profileRef = adminDb.collection('user_profiles').doc(userId);
  await profileRef.delete();
}

export interface ChatLogMessage {
  id?: string;
  text: string;
  sender: 'user' | 'coach';
  timestamp?: any;
}

/**
 * Saves a single chat message to the subcollection `users/{userId}/messages`
 */
export async function saveChatMessage(
  threadId: string, 
  message: { text: string; sender: 'user' | 'coach' }
): Promise<void> {
  if (!threadId || threadId.trim() === '') {
    throw new Error('threadId is required to save chat message');
  }

  const messagesRef = adminDb.collection('user_profiles').doc(threadId).collection('messages');
  await messagesRef.add({
    text: message.text,
    sender: message.sender,
    timestamp: new Date().toISOString(),
  });
}

/**
 * Retrieves the chat history for a user from `user_profiles/{userId}/messages`, ordered by timestamp.
 */
export async function getChatHistory(
  threadId: string, 
  maxResults = 50
): Promise<ChatLogMessage[]> {
  if (!threadId || threadId.trim() === '') {
    return [];
  }

  const messagesRef = adminDb.collection('user_profiles').doc(threadId).collection('messages');
  const snapshot = await messagesRef.orderBy('timestamp', 'asc').limit(maxResults).get();

  return snapshot.docs.map((doc: any) => ({
    id: doc.id,
    ...(doc.data() as Omit<ChatLogMessage, 'id'>)
  }));
}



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
      return {
        config,
        checkpoint: data.checkpoint as Checkpoint,
        metadata: data.metadata as CheckpointMetadata,
      };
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
      yield {
        config,
        checkpoint: data.checkpoint as Checkpoint,
        metadata: data.metadata as CheckpointMetadata,
      };
    }
  }

  async put(config: RunnableConfig, checkpoint: Checkpoint, metadata: CheckpointMetadata): Promise<RunnableConfig> {
    const thread_id = config.configurable?.thread_id;
    if (!thread_id) return config;

    const docRef = adminDb.collection("checkpoints").doc(thread_id);
    await docRef.set({
      checkpoint,
      metadata,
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
