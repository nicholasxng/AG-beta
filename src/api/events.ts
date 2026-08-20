import { EventEmitter } from 'events';
import { adminDb } from './lib/firestore-admin.js';
import { MemoryService } from './memoryService.js';
import logger from '../lib/logger.js';

import crypto from 'crypto';

export const sessionEventEmitter = new EventEmitter();

export interface SessionEndedPayload {
  userId: string;
  messageId: string;
  text: string;
  replyText?: string;
}

export function emitSessionEnded(
  userId: string,
  options: {
    state?: any;
    message?: string;
    messageId?: string;
    replyText?: string;
  },
) {
  if (!userId) return;

  let text = options.message;
  let replyText = options.replyText;
  let messageId = options.messageId;

  if (options.state && options.state.messages) {
    const lastAiMsg = options.state.messages
      .filter((m: any) => m.role === 'assistant' || m._getType?.() === 'ai')
      .pop();
    const lastUserMsg = options.state.messages
      .filter((m: any) => m.role === 'user' || m._getType?.() === 'human')
      .pop();

    if (lastUserMsg && lastUserMsg.content) {
      text = lastUserMsg.content.toString();
      if (!messageId) {
        messageId = lastUserMsg.id;
      }
    }
    if (lastAiMsg && lastAiMsg.content && !replyText) {
      replyText = lastAiMsg.content.toString();
    }
  }

  if (!text || text.startsWith('(System Note:')) {
    return;
  }

  if (!messageId) {
    messageId = crypto
      .createHash('md5')
      .update(`${userId}:${text}:${Date.now()}`)
      .digest('hex');
  }

  sessionEventEmitter.emit('session_ended', {
    userId,
    messageId,
    text,
    ...(replyText ? { replyText } : {}),
  });
}

let isSetup = false;
const threadBuffers = new Map<string, { role: 'user' | 'assistant'; content: string }[]>();
const failedFlushes = new Map<string, number>();

export function setupEventListeners() {
  if (isSetup) return;
  isSetup = true;

  sessionEventEmitter.on('session_ended', async (payload: SessionEndedPayload) => {
    try {
      const { userId, messageId, text, replyText } = payload;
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

      let buffer = threadBuffers.get(userId) || [];

      if (isNew) {
        buffer.push({ role: 'user', content: text });
      } else {
        logger.info(`[Events] Message ${messageId} already processed for user ${userId}. Deduping user turn.`);
      }

      if (replyText) {
        buffer.push({ role: 'assistant', content: replyText });
      }

      threadBuffers.set(userId, buffer);

      if (replyText) {
        if (buffer.length > 0) {
          try {
            logger.info(`[Events] Flushing batch of ${buffer.length} messages for user ${userId}`);
            await MemoryService.add(userId, buffer, {
              customInstructions: "store only durable career facts; ignore greetings/confirmations; prefer the most recent statement when facts conflict"
            });
            threadBuffers.delete(userId);
            failedFlushes.delete(userId);
          } catch (error) {
            logger.error(`[Events] Failed to flush buffer for user ${userId}`, error);
            const fails = (failedFlushes.get(userId) || 0) + 1;
            if (fails >= 2 || buffer.length > 10) {
              logger.error(`[Events] Dropping buffer for user ${userId} due to ${fails} fails or size ${buffer.length}`);
              threadBuffers.delete(userId);
              failedFlushes.delete(userId);
            } else {
              failedFlushes.set(userId, fails);
            }
          }
        }
      }
    } catch (error) {
      logger.error('[Events] Error during background extraction:', error);
    }
  });
}
