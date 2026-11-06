import { initializeApp, applicationDefault, getApps } from 'firebase-admin/app';
import { getFirestore, FieldValue } from 'firebase-admin/firestore';
import { getAuth } from 'firebase-admin/auth';
import logger from '../../lib/logger';
import { isMockEnv } from '../../config/env';
import { mockAdminDb, mockAdminAuth } from './firestore-mock';

const useMock = isMockEnv();

if (getApps().length === 0 && !useMock) {
  initializeApp({
    credential: applicationDefault(),
    projectId: process.env.GOOGLE_CLOUD_PROJECT || 'ai-career-agency-dev-2026',
  });
  logger.info('[FirestoreAdmin] Initialized with applicationDefault()');
}

export const adminDb = useMock ? mockAdminDb : getFirestore();
if (!useMock) {
  try {
    adminDb.settings({ ignoreUndefinedProperties: true });
  } catch (_) {}
}

export const adminAuth = useMock ? mockAdminAuth : getAuth();

import { getStorage } from 'firebase-admin/storage';
// In E2E tests, we won't call this or we mock it in the route
export const adminStorage = useMock ? null : getStorage();

export interface ChatLogMessage {
  id?: string;
  text: string;
  sender: 'user' | 'coach';
  timestamp?: any;
  jobContext?: any;
  articleContext?: any;
}

export async function saveChatMessageAdmin(
  userId: string,
  message: { text: string; sender: 'user' | 'coach'; jobContext?: any; articleContext?: any },
): Promise<void> {
  if (!userId || userId.trim() === '') {
    throw new Error('userId is required to save chat message');
  }

  const messagesRef = adminDb.collection('user_profiles').doc(userId).collection('messages');
  const data: Record<string, any> = {
    text: message.text,
    sender: message.sender,
    timestamp: FieldValue.serverTimestamp(),
  };
  if (message.jobContext) {
    data.jobContext = message.jobContext;
  }
  if (message.articleContext) {
    data.articleContext = message.articleContext;
  }
  await messagesRef.add(data);
}

export async function getChatHistoryAdmin(userId: string, maxResults = 50): Promise<ChatLogMessage[]> {
  if (!userId || userId.trim() === '') {
    return [];
  }

  const messagesRef = adminDb.collection('user_profiles').doc(userId).collection('messages');
  const snapshot = await messagesRef.orderBy('timestamp', 'desc').limit(maxResults).get();

  return snapshot.docs.reverse().map((doc: any) => ({
    id: doc.id,
    ...(doc.data() as Omit<ChatLogMessage, 'id'>),
  }));
}
