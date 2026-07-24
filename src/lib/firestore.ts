import { 
  collection, 
  addDoc, 
  getDocs, 
  query, 
  orderBy, 
  limit as limitQuery, 
  serverTimestamp 
} from 'firebase/firestore';
import { db } from './auth';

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
  userId: string, 
  message: { text: string; sender: 'user' | 'coach' }
): Promise<void> {
  if (!userId || userId.trim() === '') {
    throw new Error('userId is required to save chat message');
  }

  const messagesRef = collection(db, 'user_profiles', userId, 'messages');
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
  userId: string, 
  maxResults = 50
): Promise<ChatLogMessage[]> {
  if (!userId || userId.trim() === '') {
    return [];
  }

  const messagesRef = collection(db, 'user_profiles', userId, 'messages');
  const q = query(messagesRef, orderBy('timestamp', 'asc'), limitQuery(maxResults));
  const snapshot = await getDocs(q);

  return snapshot.docs.map(doc => ({
    id: doc.id,
    ...(doc.data() as Omit<ChatLogMessage, 'id'>)
  }));
}
