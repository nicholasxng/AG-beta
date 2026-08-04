import { EventEmitter } from 'events';
import { adminDb } from './lib/firestore-admin.js';
import { MemoryService } from './memoryService.js';
import logger from '../lib/logger.js';

export const sessionEventEmitter = new EventEmitter();

export interface SessionEndedPayload {
  userId: string;
  messageId: string;
  text: string;
}

let isSetup = false;

export function setupEventListeners() {
  if (isSetup) return;
  isSetup = true;

  sessionEventEmitter.on('session_ended', async (payload: SessionEndedPayload) => {
    try {
      const { userId, messageId, text } = payload;
      if (!userId || !messageId || !text) {
        logger.error('[Events] Invalid session_ended payload', payload);
        return;
      }

      const extractionDocRef = adminDb
        .collection('user_profiles')
        .doc(userId)
        .collection('extracted_messages')
        .doc(messageId);

      const isNew = await adminDb.runTransaction(async (transaction: any) => {
        const docSnapshot = await transaction.get(extractionDocRef);
        if (docSnapshot.exists) {
          return false;
        }
        transaction.set(extractionDocRef, { extractedAt: new Date().toISOString() });
        return true;
      });

      if (!isNew) {
        logger.info(`[Events] Message ${messageId} already extracted for user ${userId}. Skipping.`);
        return;
      }

      logger.info(`[Events] Triggering background extraction for message ${messageId} of user ${userId}`);
      await MemoryService.add(userId, text, 'user');
      logger.info(`[Events] Background extraction completed for message ${messageId}`);
    } catch (error) {
      logger.error('[Events] Error during background extraction:', error);
    }
  });
}
