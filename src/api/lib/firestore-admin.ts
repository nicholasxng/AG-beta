import { initializeApp, applicationDefault, getApps } from 'firebase-admin/app';
import { getFirestore, FieldValue } from 'firebase-admin/firestore';
import { getAuth } from 'firebase-admin/auth';
import logger from '../../lib/logger.ts';
import { mockAdminDb, mockAdminAuth } from './firestore-mock.ts';

if (getApps().length === 0 && process.env.E2E_MOCK_FIRESTORE !== 'true') {
  initializeApp({
    credential: applicationDefault(),
    projectId: process.env.GOOGLE_CLOUD_PROJECT || 'ai-career-agency-dev-2026'
  });
  logger.info("[FirestoreAdmin] Initialized with applicationDefault()");
}

export const adminDb = process.env.E2E_MOCK_FIRESTORE === 'true'
  ? mockAdminDb
  : getFirestore();

export const adminAuth = process.env.E2E_MOCK_FIRESTORE === 'true'
  ? mockAdminAuth
  : getAuth();

export interface ChatLogMessage {
  id?: string;
  text: string;
  sender: 'user' | 'coach';
  timestamp?: any;
}

export async function saveChatMessageAdmin(
  userId: string, 
  message: { text: string; sender: 'user' | 'coach' }
): Promise<void> {
  if (!userId || userId.trim() === '') {
    throw new Error('userId is required to save chat message');
  }

  const messagesRef = adminDb.collection('user_profiles').doc(userId).collection('messages');
  await messagesRef.add({
    text: message.text,
    sender: message.sender,
    timestamp: FieldValue.serverTimestamp(),
  });
}

export async function queueMemoryEventAdmin(
  userId: string,
  event: { text: string; sender: 'user' | 'coach' }
): Promise<void> {
  if (!userId || userId.trim() === '') {
    throw new Error('userId is required to queue memory event');
  }

  const eventsRef = adminDb.collection('user_profiles').doc(userId).collection('memory_events');
  await eventsRef.add({
    text: event.text,
    sender: event.sender,
    created_at: new Date().toISOString(),
    retry_count: 0
  });
}

export async function getChatHistoryAdmin(
  userId: string, 
  maxResults = 50
): Promise<ChatLogMessage[]> {
  if (!userId || userId.trim() === '') {
    return [];
  }

  const messagesRef = adminDb.collection('user_profiles').doc(userId).collection('messages');
  const snapshot = await messagesRef.orderBy('timestamp', 'desc').limit(maxResults).get();

  return snapshot.docs.reverse().map((doc: any) => ({
    id: doc.id,
    ...(doc.data() as Omit<ChatLogMessage, 'id'>)
  }));
}
