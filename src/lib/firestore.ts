import { 
  collection, 
  addDoc, 
  getDocs, 
  query, 
  orderBy, 
  limit as limitQuery, 
  serverTimestamp,
  doc,
  setDoc,
  deleteDoc
} from 'firebase/firestore';
import { db } from './auth';
import { Profile } from '../types';

export async function saveUserProfile(userId: string, profile: Profile): Promise<void> {
  if (!userId || userId.trim() === '') {
    throw new Error('userId is required to save user profile');
  }
  const profileRef = doc(db, 'user_profiles', userId);
  await setDoc(profileRef, profile, { merge: true });
}

export async function deleteUserProfile(userId: string): Promise<void> {
  if (!userId || userId.trim() === '') {
    throw new Error('userId is required to delete user profile');
  }
  const profileRef = doc(db, 'user_profiles', userId);
  await deleteDoc(profileRef);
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

  const messagesRef = collection(db, 'user_profiles', threadId, 'messages');
  await addDoc(messagesRef, {
    text: message.text,
    sender: message.sender,
    timestamp: serverTimestamp(),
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

  const messagesRef = collection(db, 'user_profiles', threadId, 'messages');
  const q = query(messagesRef, orderBy('timestamp', 'asc'), limitQuery(maxResults));
  const snapshot = await getDocs(q);

  return snapshot.docs.map(doc => ({
    id: doc.id,
    ...(doc.data() as Omit<ChatLogMessage, 'id'>)
  }));
}
