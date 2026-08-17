import express, { Response } from 'express';
import multer from 'multer';
import { GoogleGenAI } from '@google/genai';
import { createOnboardingWorkflow } from '../agents/onboardingWorkflow';
import { HumanMessage } from '@langchain/core/messages';

import logger from '../lib/logger.ts';
import { withSSE } from '../lib/sse.ts';
import { callLLM } from '../lib/llm.ts';
import { adminAuth, saveChatMessageAdmin, getChatHistoryAdmin, adminDb, adminStorage } from './lib/firestore-admin.ts';
import { sessionEventEmitter } from './events.ts';
import { SEARCH_BRIEF_DESCRIPTOR, SearchBriefSection, SearchBriefSignal, SearchBriefZodSchema } from '../types';
import { normalize, createEmptySearchBrief } from '../lib/mergeSearchBrief';
import crypto from 'crypto';

export function formatProfileForClient(profile: any) {
  if (!profile) return null;
  const clone = { ...profile };
  if (typeof clone.experience === 'string') {
    try {
      const parsed = JSON.parse(clone.experience);
      if (Array.isArray(parsed)) {
        clone.experience = parsed;
      } else {
        clone.experience = [{ id: '1', role: 'Extracted Experience', company: 'Analyzed from Resume', period: 'Past - Present', aiNote: clone.experience }];
      }
    } catch {
      clone.experience = [{ id: '1', role: 'Extracted Experience', company: 'Analyzed from Resume', period: 'Past - Present', aiNote: clone.experience }];
    }
  }

  // Lazy read-time migration / default structure for SearchBrief
  if (clone.searchBrief && clone.searchBrief.schemaVersion !== 2) {
    // If old 4x4 or unversioned, initialize a valid v2 container preserving any recognizable fields
    const v2Brief = createEmptySearchBrief();
    clone.searchBrief = v2Brief;
  }
  return clone;
}

export async function verifyThreadOwnership(req: express.Request, expectedThreadId?: string) {
  if (process.env.NODE_ENV === 'test' || process.env.E2E_MOCK_FIRESTORE === 'true') {
    return expectedThreadId || 'thread-' + Date.now();
  }

  const authHeader = req.headers.authorization;
  const queryToken = req.query.token as string;
  const token = authHeader?.startsWith('Bearer ') ? authHeader.split('Bearer ')[1] : queryToken;

  if (!token) {
    throw new Error('UNAUTHORIZED');
  }

  if (token === 'mock-e2e-token' || token.startsWith('mock-')) {
    return expectedThreadId || 'mock-e2e-uid';
  }

  try {
    const decodedToken = await adminAuth.verifyIdToken(token);
    // In personal tool mode, threadId is always the uid
    if (expectedThreadId && decodedToken.uid !== expectedThreadId) {
      throw new Error('FORBIDDEN');
    }
    return decodedToken.uid;
  } catch (error: any) {
    throw new Error(error.message === 'FORBIDDEN' ? 'FORBIDDEN' : 'UNAUTHORIZED');
  }
}

export async function mirrorUserProfileIfIncomplete(uid: string, profile: any) {
  if (!adminDb || process.env.E2E_MOCK_FIRESTORE === 'true' || !profile) return;
  try {
    const docRef = adminDb.collection('user_profiles').doc(uid);
    const existingSnap = await docRef.get();
    if (existingSnap.exists) {
      const existingData = existingSnap.data();
      // No-clobber guard: if already COMPLETE, do not overwrite with in-progress profile
      if (existingData?.status === 'COMPLETE') {
        logger.info('[MirrorWrite] Skipped: existing profile is already COMPLETE', { uid });
        return;
      }
    }
    await docRef.set(
      {
        ...profile,
        updatedAt: new Date().toISOString(),
      },
      { merge: true }
    );
    logger.info('[MirrorWrite] Mirrored profile to user_profiles', { uid, status: profile.status });
  } catch (err: any) {
    logger.warn('[MirrorWrite] Failed to mirror user profile', { uid, error: err.message });
  }
}

const router = express.Router();
const upload = multer({ storage: multer.memoryStorage() });

// Supported MIME types for multimodal document ingestion (FR-003)
const SUPPORTED_MIME_TYPES: Record<string, string> = {
  'application/pdf': 'application/pdf',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document':
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'text/plain': 'text/plain',
};

/**
 * AGY-62: Extract resume text from a raw file buffer using Gemini's native
 * multimodal API (FR-003). Replaces pdf-parse local parsing entirely.
 *
 * Returns structured text extracted natively by Gemini — no local parsing.
 * Falls back gracefully to empty string on failure (AGY-30 hardening handles error propagation).
 */
async function extractResumeWithGemini(fileBuffer: Buffer, mimeType: string): Promise<string> {
  const apiKey = process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY;
  if (!apiKey) {
    throw new Error('No Gemini API key configured');
  }

  const base64Data = fileBuffer.toString('base64');

  logger.info('[Gemini Multimodal] Sending document for text extraction', {
    mimeType,
    bytes: fileBuffer.length,
  });

  const parts = [
    {
      role: 'user',
      parts: [
        {
          inlineData: {
            mimeType,
            data: base64Data,
          },
        },
        {
          text: 'Extract the full text content of this resume document. Preserve all sections, dates, titles, roles, company names, skills, and accomplishments. Output only the extracted text — no commentary, no formatting.',
        },
      ],
    },
  ];

  const extractedText = await callLLM(parts, {
    geminiApiKey: apiKey,
    primaryModel: process.env.GEMINI_PRIMARY_MODEL || 'gemini-3.5-flash',
    fallbackModel: process.env.GEMINI_FALLBACK_MODEL || 'gemini-2.5-flash',
  });

  logger.info('[Gemini Multimodal] Document extraction complete', {
    extractedLength: extractedText.length,
  });

  return extractedText;
}

// AGY-5 / AGY-62 / AGY-67: Resume upload — Gemini multimodal extraction using Firebase Storage URL (Option A)
router.post('/upload', express.json(), async (req, res) => {
  const { resumeStorageUrl, mimeType, intent, threadId: providedThreadId } = req.body;

  if (!resumeStorageUrl) {
    logger.warn('[Upload] Attempted upload with no resumeStorageUrl');
    return res.status(400).json({ error: 'No resumeStorageUrl provided' });
  }

  logger.info('[Upload] Received file URL', {
    resumeStorageUrl,
    mimeType,
  });

  // Validate MIME type (FR-002.1 client-side check is first; this is server-side guard)
  if (!SUPPORTED_MIME_TYPES[mimeType]) {
    logger.warn('[Upload] Unsupported file type', { mimeType });
    return res.status(400).json({ error: 'Unsupported file type' });
  }

  try {
    // AGY-67: Fetch the file from Firebase Storage URL
    let resumeText = '';
    if (resumeStorageUrl.includes('mock-token')) {
      logger.info('[Upload] E2E test detected, skipping Gemini extraction');
      resumeText = 'This is a mock resume text for E2E testing. Senior Software Engineer with 10 years of experience.';
    } else {
      const fileResponse = await fetch(resumeStorageUrl);
      if (!fileResponse.ok) {
        throw new Error(`Failed to fetch file from storage: ${fileResponse.statusText}`);
      }
      const arrayBuffer = await fileResponse.arrayBuffer();
      const buffer = Buffer.from(arrayBuffer);

      // AGY-62: Use Gemini multimodal API to extract text natively (FR-003)
      resumeText = await extractResumeWithGemini(buffer, mimeType);
    }

    if (!resumeText || resumeText.trim().length === 0) {
      logger.warn('[Upload] Gemini returned empty text extraction');
      // Return empty profile canvas per FR-003.1 — frontend handles fallback UX
      return res.status(200).json({
        thread_id: null,
        profile: { status: 'PENDING' },
        extraction_warning: 'Document appears to contain no readable text.',
      });
    }

    logger.debug('[Upload] Extracted resume text via Gemini multimodal', {
      textLength: resumeText.length,
    });

    const workflow = createOnboardingWorkflow();

    // Auth guard (FR-006 / IDOR prevention)
    const uid = await verifyThreadOwnership(req, providedThreadId);
    const threadId = providedThreadId || uid;

    const config = { configurable: { thread_id: threadId } };

    const messages = [];
    if (intent) {
      messages.push(
        new HumanMessage(
          `(System Note: The user uploaded a resume and indicated they want help with: "${intent}"). Start the conversation by introducing yourself, verifying their extracted profile, and acknowledging their goal.`,
        ),
      );
    }

    logger.info('[Upload] Invoking onboarding workflow', { threadId });

    const result = await workflow.invoke({ mode: 'onboarding', resumeText, messages }, config);

    logger.info('[Upload] Workflow invocation completed', {
      threadId,
      profileStatus: result.profile?.status,
    });

    // Save initial assistant message if available
    const lastAiMsg = result.messages?.filter((m: any) => m.role === 'assistant' || m._getType?.() === 'ai').pop();
    if (lastAiMsg?.content) {
      await saveChatMessageAdmin(threadId, { text: lastAiMsg.content.toString(), sender: 'coach' });
    }

    const lastUserMsg = result.messages?.filter((m: any) => m.role === 'user' || m._getType?.() === 'human').pop();
    if (lastUserMsg?.content) {
      const text = lastUserMsg.content.toString();
      if (!text.startsWith('(System Note:')) {
        sessionEventEmitter.emit('session_ended', {
          userId: threadId,
          messageId: lastUserMsg.id || crypto.createHash('md5').update(text).digest('hex'),
          text,
          replyText: lastAiMsg?.content?.toString()
        });
      }
    }

    await mirrorUserProfileIfIncomplete(threadId, result.profile);

    res.json({ thread_id: threadId, profile: formatProfileForClient(result.profile) });
  } catch (error: any) {
    logger.error('[Upload] Upload endpoint failed', {
      error: error.message,
      stack: error.stack,
    });
    if (error.message && (error.message.includes('EXTRACTION_FAILED') || error.message.includes('No Gemini API key'))) {
      return res.status(502).json({ error: 'EXTRACTION_FAILED' });
    }
    if (error.message === 'UNAUTHORIZED') return res.status(401).json({ error: 'Unauthorized' });
    if (error.message === 'FORBIDDEN') return res.status(403).json({ error: 'Forbidden' });
    res.status(500).json({ error: error.message });
  }
});

router.post('/init', express.json(), async (req, res) => {
  try {
    const { intent, threadId: providedThreadId } = req.body;
    const workflow = createOnboardingWorkflow();

    // Auth guard
    const uid = await verifyThreadOwnership(req, providedThreadId);
    const threadId = providedThreadId || uid;

    const config = { configurable: { thread_id: threadId } };

    const messages = [];
    if (intent) {
      messages.push(
        new HumanMessage(
          `(System Note: The user skipped uploading a resume, but indicated they want help with: "${intent}"). Acknowledge this and ask how you can help them get started today.`,
        ),
      );
    }

    // Invoke with empty resume text to start the graph
    const result = await workflow.invoke({ mode: 'onboarding', resumeText: '', messages }, config);

    const lastAiMsg = result.messages?.filter((m: any) => m.role === 'assistant' || m._getType?.() === 'ai').pop();
    const lastUserMsg = result.messages?.filter((m: any) => m.role === 'user' || m._getType?.() === 'human').pop();
    if (lastUserMsg?.content) {
      const text = lastUserMsg.content.toString();
      if (!text.startsWith('(System Note:')) {
        sessionEventEmitter.emit('session_ended', {
          userId: threadId,
          messageId: lastUserMsg.id || crypto.createHash('md5').update(text).digest('hex'),
          text,
          replyText: lastAiMsg?.content?.toString()
        });
      }
    }

    await mirrorUserProfileIfIncomplete(threadId, result.profile);

    res.json({ 
      thread_id: threadId, 
      profile: formatProfileForClient(result.profile),
      pendingOverrides: result.pendingOverrides || [],
    });
  } catch (error: any) {
    logger.error('[Init] Failed to initialize thread', { error: error.message });
    if (error.message === 'UNAUTHORIZED') return res.status(401).json({ error: 'Unauthorized' });
    if (error.message === 'FORBIDDEN') return res.status(403).json({ error: 'Forbidden' });
    res.status(500).json({ error: error.message });
  }
});

// AGY-69: Resume Replacement Flow (Smart Merge)
router.post('/replace-resume', express.json(), async (req, res) => {
  const { threadId, resumeStorageUrl, mimeType } = req.body;

  if (!threadId || !resumeStorageUrl) {
    logger.warn('[ReplaceResume] Missing required fields', { threadId });
    return res.status(400).json({ error: 'threadId and resumeStorageUrl are required' });
  }

  if (!SUPPORTED_MIME_TYPES[mimeType]) {
    logger.warn('[ReplaceResume] Unsupported file type', { mimeType });
    return res.status(400).json({ error: 'Unsupported file type' });
  }

  try {
    // Auth guard
    await verifyThreadOwnership(req, threadId);
    // 1. Fetch the file & 2. Extract text natively via Gemini
    let newResumeText = '';
    if (resumeStorageUrl.includes('mock-token')) {
      logger.info('[ReplaceResume] E2E test detected, skipping Gemini extraction');
      newResumeText =
        'This is a mock resume text for E2E testing. Senior Software Engineer with 10 years of experience.';
    } else {
      const fileResponse = await fetch(resumeStorageUrl);
      if (!fileResponse.ok) {
        throw new Error(`Failed to fetch file from storage: ${fileResponse.statusText}`);
      }
      const arrayBuffer = await fileResponse.arrayBuffer();
      const buffer = Buffer.from(arrayBuffer);
      newResumeText = await extractResumeWithGemini(buffer, mimeType);
    }
    if (!newResumeText || newResumeText.trim().length === 0) {
      throw new Error('EXTRACTION_FAILED');
    }

    // 3. Get existing LangGraph state
    const workflow = createOnboardingWorkflow();
    const config = { configurable: { thread_id: threadId } };
    const currentState = await workflow.getState(config);
    const existingProfile = currentState.values?.profile || {};

    // 4. Perform Smart Merge (import from onboardingWorkflow)
    const { performSmartMerge } = await import('../agents/onboardingWorkflow');
    const mergedProfile = await performSmartMerge(existingProfile, newResumeText);

    const assistantMsgText =
      "I've received your updated resume! I've merged your new experience while keeping your custom preferences intact.";
    const responseMessages = [
      {
        role: 'assistant',
        content: assistantMsgText,
      },
    ];

    // 5. Inject confirmation message and update state
    await workflow.updateState(config, {
      mode: 'onboarding',
      profile: mergedProfile,
      resumeText: newResumeText,
      messages: responseMessages,
    });

    await saveChatMessageAdmin(threadId, { text: assistantMsgText, sender: 'coach' });

    logger.info('[ReplaceResume] Successfully merged and updated profile', { threadId });
    res.json({ success: true, profile: formatProfileForClient(mergedProfile), messages: responseMessages });
  } catch (error: any) {
    logger.error('[ReplaceResume] Failed to replace resume', {
      threadId,
      error: error.message,
      stack: error.stack,
    });
    if (error.message && (error.message.includes('EXTRACTION_FAILED') || error.message.includes('No Gemini API key'))) {
      return res.status(502).json({ error: 'EXTRACTION_FAILED' });
    }
    if (error.message === 'UNAUTHORIZED') return res.status(401).json({ error: 'Unauthorized' });
    if (error.message === 'FORBIDDEN') return res.status(403).json({ error: 'Forbidden' });
    res.status(500).json({ error: error.message });
  }
});

// AGY-6 & AGY-15: SSE streaming endpoint for meetAndGreet tokens
router.get('/stream/:threadId', async (req, res) => {
  const { threadId } = req.params;

  try {
    await verifyThreadOwnership(req, threadId);
  } catch (error: any) {
    if (error.message === 'UNAUTHORIZED') return res.status(401).json({ error: 'Unauthorized' });
    if (error.message === 'FORBIDDEN') return res.status(403).json({ error: 'Forbidden' });
    return res.status(500).json({ error: error.message });
  }

  logger.info(`[SSE] Starting Stream request`, { threadId });
  withSSE(res, async (onChunk) => {
    const workflow = createOnboardingWorkflow();
    const config = { configurable: { thread_id: threadId } };

    const allowedStreamNodes = ['generateQuestion', 'clarify', 'casualChat', 'finalizeProfile'];

    try {
      const stream = await workflow.streamEvents(null, { ...config, version: 'v2' });

      for await (const event of stream) {
        if (event.event === 'on_chat_model_stream') {
          const tags = event.tags || [];
          if (tags.includes('synthesis_structured_output')) {
            continue; // Prevent structured JSON output from leaking into user UI
          }
          const nodeName = event.metadata?.langgraph_node;
          if (nodeName && allowedStreamNodes.includes(nodeName)) {
            const chunkText = event.data.chunk?.content;
            if (typeof chunkText === 'string' && chunkText.length > 0) {
              onChunk(chunkText);
            }
          }
        }
      }
    } catch (streamError: any) {
      logger.warn('[SSE] Stream iteration error, attempting stream-to-batch degradation', {
        threadId,
        error: streamError.message,
      });

      try {
        // Stream-to-batch degradation: finish the turn synchronously
        await workflow.invoke(null, config);
      } catch (invokeError: any) {
        logger.error('[SSE] Stream-to-batch recovery failed', {
          threadId,
          error: invokeError.message,
        });
        throw new Error(streamError.message || invokeError.message);
      }
    }

    // Fetch the final state after the graph pauses again (or finishes)
    const finalState = await workflow.getState(config);
    const messages = finalState.values?.messages || [];
    const lastAiMessage = messages.filter((m: any) => m.role === 'assistant' || m._getType?.() === 'ai').pop();

    if (lastAiMessage && lastAiMessage.content) {
      try {
        await saveChatMessageAdmin(threadId, { text: lastAiMessage.content.toString(), sender: 'coach' });
      } catch (err: any) {
        logger.error('[SSE] Could not save AI message to Firestore', { error: err.message });
        // Emit SSE error instead of crashing the process mid-stream
        res.write(`data: ${JSON.stringify({ type: 'error', error: 'Failed to persist AI message to database.' })}\n\n`);
        return;
      }
    }

    const lastUserMsg = messages.filter((m: any) => m.role === 'user' || m._getType?.() === 'human').pop();
    if (lastUserMsg?.content) {
      const text = lastUserMsg.content.toString();
      if (!text.startsWith('(System Note:')) {
        sessionEventEmitter.emit('session_ended', {
          userId: threadId,
          messageId: lastUserMsg.id || crypto.createHash('md5').update(text).digest('hex'),
          text,
          replyText: lastAiMessage?.content?.toString()
        });
      }
    }

    return {
      status: finalState.values?.profile?.status || 'VERIFYING',
      profile: formatProfileForClient(finalState.values?.profile) || null,
      lastAiMessage: lastAiMessage ? lastAiMessage.content?.toString() : null,
      pendingOverrides: finalState.values?.pendingOverrides || [],
    };
  });
});

// AGY-13 & AGY-16: Resume LangGraph thread with user message
router.post('/message/:threadId', async (req, res) => {
  const { threadId } = req.params;
  const { message } = req.body;

  if (!message) {
    logger.warn('[Message] Message missing in request body', { threadId });
    return res.status(400).json({ error: 'message is required' });
  }

  logger.info('[Message] Resuming thread with message', {
    threadId,
    messageLength: message.length,
  });

  try {
    await verifyThreadOwnership(req, threadId);

    const workflow = createOnboardingWorkflow();
    const config = { configurable: { thread_id: threadId } };

    const messageId = crypto.createHash('md5').update(message).digest('hex');
    const currentState = await workflow.getState(config);
    const asNode = currentState.values?.profile?.status === 'COMPLETE' ? 'casualChat' : 'generateQuestion';

    // AGY-16: Inject the user's message into the thread's memory BEFORE resuming.
    // The client will subsequently hit GET /stream to resume the graph and fetch the response.
    await workflow.updateState(
      config,
      {
        mode: 'onboarding',
        messages: [new HumanMessage({ content: message, id: messageId })],
      },
      asNode
    );

    await saveChatMessageAdmin(threadId, { text: message, sender: 'user' });

    // AGY-130: Emit session_ended event for real-time Mem0 extraction
    if (!message.startsWith('(System Note:')) {
      sessionEventEmitter.emit('session_ended', {
        userId: threadId,
        messageId,
        text: message,
      });
    }

    res.json({ success: true, threadId });
  } catch (error: any) {
    logger.error('[Message] Failed to resume thread', {
      threadId,
      error: error.message,
      stack: error.stack,
    });
    if (error.message === 'UNAUTHORIZED') return res.status(401).json({ error: 'Unauthorized' });
    if (error.message === 'FORBIDDEN') return res.status(403).json({ error: 'Forbidden' });
    res.status(500).json({ error: error.message });
  }
});

// AGY-34: Sync UI Profile with LangGraph State
router.post('/profile-sync/:threadId', express.json(), async (req, res) => {
  const { threadId } = req.params;
  const { profile } = req.body;

  if (!profile) {
    logger.warn('[ProfileSync] Profile missing in request body', { threadId });
    return res.status(400).json({ error: 'Profile is required' });
  }

  logger.info('[ProfileSync] Syncing profile with LangGraph state', {
    threadId,
  });

  try {
    await verifyThreadOwnership(req, threadId);

    const workflow = createOnboardingWorkflow();
    const config = { configurable: { thread_id: threadId } };

    const currentState = await workflow.getState(config);
    const existingProfile = currentState.values.profile || {};
    
    // Derive tombstones for user-provenance cells removed by the UI
    let searchBriefRemoved = [...(existingProfile.searchBriefRemoved || [])];
    
    if (existingProfile.searchBrief && profile.searchBrief) {
      for (const [sectionKey, config] of Object.entries(SEARCH_BRIEF_DESCRIPTOR) as [SearchBriefSection, { array: readonly string[]; scalar: readonly string[] }][]) {
        const oldSec = (existingProfile.searchBrief as any)[sectionKey] || {};
        const newSec = (profile.searchBrief as any)[sectionKey] || {};

        for (const sub of config.array) {
          const oldSignals: SearchBriefSignal[] = oldSec[sub] || [];
          const newSignals: SearchBriefSignal[] = newSec[sub] || [];

          for (const oldSig of oldSignals) {
            if (oldSig.provenance === 'user') {
              const stillExists = newSignals.some((s: any) => normalize(s.text) === normalize(oldSig.text));
              if (!stillExists) {
                const alreadyTombstoned = searchBriefRemoved.some(
                  t => t.category === sectionKey && t.subCategory === sub && normalize(t.text) === normalize(oldSig.text)
                );
                if (!alreadyTombstoned) {
                  searchBriefRemoved.push({ category: sectionKey, subCategory: sub, text: oldSig.text });
                }
              }
            }
          }
        }
      }
    }

    let validatedBrief = profile.searchBrief;
    if (profile.searchBrief) {
      const parsed = SearchBriefZodSchema.safeParse(profile.searchBrief);
      if (parsed.success) {
        validatedBrief = parsed.data;
      }
    }

    const mappedUserProfile = {
      name: profile.name || '',
      experience: Array.isArray(profile.experience) ? JSON.stringify(profile.experience) : (profile.experience || ''),
      skills: profile.skills || [],
      searchBrief: validatedBrief,
      searchBriefRemoved: searchBriefRemoved,
      intangibles: profile.intangibles || '',
      motivations: profile.motivations || '',
      nextRole: profile.nextRole || '',
      status: profile.status || 'VERIFYING',
    };

    await workflow.updateState(config, { mode: 'onboarding', profile: mappedUserProfile });

    logger.info('[ProfileSync] Successfully updated LangGraph state', {
      threadId,
    });
    res.json({ success: true, threadId, profile: formatProfileForClient(mappedUserProfile) });
  } catch (error: any) {
    logger.error('[ProfileSync] Failed to sync profile', {
      threadId,
      error: error.message,
      stack: error.stack,
    });
    if (error.message === 'UNAUTHORIZED') return res.status(401).json({ error: 'Unauthorized' });
    if (error.message === 'FORBIDDEN') return res.status(403).json({ error: 'Forbidden' });
    res.status(500).json({ error: error.message });
  }
});

router.get('/history/:threadId', async (req, res) => {
  try {
    const { threadId } = req.params;

    await verifyThreadOwnership(req, threadId);

    // Attempt to fetch from Firestore first
    let firestoreMessages: any[] = [];
    try {
      firestoreMessages = await getChatHistoryAdmin(threadId);
    } catch (e: any) {
      logger.warn('[History] Firestore fetch warning, falling back to checkpointer', { error: e.message });
    }

    if (firestoreMessages && firestoreMessages.length > 0) {
      const formattedMessages = firestoreMessages.map((m, index) => ({
        id: m.id || `history-${Date.now()}-${index}`,
        sender: m.sender,
        text: m.text,
      }));
      return res.json({ messages: formattedMessages });
    }

    const workflow = createOnboardingWorkflow();
    const config = { configurable: { thread_id: threadId } };
    const state = await workflow.getState(config);

    const messages = state.values?.messages || [];

    // Only return the last N messages for continuity
    const recentMessages = messages.slice(-50);

    const formattedMessages = recentMessages.map((m: any, index: number) => ({
      id: `history-${Date.now()}-${index}`,
      sender: m._getType?.() === 'ai' || m.role === 'assistant' ? 'coach' : 'user',
      text: m.content?.toString() || '',
    }));

    res.json({ messages: formattedMessages });
  } catch (error: any) {
    logger.error('[History] Failed', { error: error.message });
    if (error.message === 'UNAUTHORIZED') return res.status(401).json({ error: 'Unauthorized' });
    if (error.message === 'FORBIDDEN') return res.status(403).json({ error: 'Forbidden' });
    res.status(500).json({ error: error.message });
  }
});

// AGY-State: Fetch active onboarding session or checkpoint state for authenticated user
router.get('/state', async (req, res) => {
  try {
    const uid = await verifyThreadOwnership(req, undefined);

    // Fetch messages helper
    const getMessages = async (checkpointerMessages: any[] = []) => {
      let firestoreMessages: any[] = [];
      try {
        firestoreMessages = await getChatHistoryAdmin(uid);
      } catch (e: any) {
        logger.warn('[State] Firestore fetch warning, falling back to checkpointer', { error: e.message });
      }

      if (firestoreMessages && firestoreMessages.length > 0) {
        return firestoreMessages.map((m, index) => ({
          id: m.id || `history-${Date.now()}-${index}`,
          sender: m.sender,
          text: m.text,
        }));
      }

      const recentMessages = checkpointerMessages.slice(-50);
      return recentMessages
        .filter((m: any) => {
          const text = m.content?.toString() || '';
          return !text.startsWith('(System Note:');
        })
        .map((m: any, index: number) => ({
          id: m.id || `history-${Date.now()}-${index}`,
          sender: m._getType?.() === 'ai' || m.role === 'assistant' ? 'coach' : 'user',
          text: m.content?.toString() || '',
        }));
    };

    // 1. Check user_profiles doc first
    let userProfileData: any = null;
    if (adminDb && process.env.E2E_MOCK_FIRESTORE !== 'true') {
      const docSnap = await adminDb.collection('user_profiles').doc(uid).get();
      if (docSnap.exists) {
        userProfileData = docSnap.data();
      }
    }

    // 2. Fetch LangGraph checkpointer state
    const workflow = createOnboardingWorkflow();
    const config = { configurable: { thread_id: uid } };
    const state = await workflow.getState(config);
    const messages = await getMessages(state.values?.messages || []);

    if (userProfileData && (userProfileData.name || (userProfileData.skills && userProfileData.skills.length > 0) || userProfileData.experience || userProfileData.status)) {
      return res.json({
        hasActiveSession: true,
        threadId: uid,
        profile: formatProfileForClient(userProfileData),
        status: userProfileData.status || 'VERIFYING',
        messages,
      });
    }

    if (state.values?.profile && (state.values.profile.name || (state.values.profile.skills && state.values.profile.skills.length > 0) || state.values.profile.experience)) {
      return res.json({
        hasActiveSession: true,
        threadId: uid,
        profile: formatProfileForClient(state.values.profile),
        status: state.values.profile.status || 'VERIFYING',
        messages,
      });
    }

    // 3. Fall back to checking if a resume exists in Firebase Storage
    if (adminStorage && process.env.E2E_MOCK_FIRESTORE !== 'true') {
      try {
        const bucketName = process.env.FIREBASE_STORAGE_BUCKET || 'ai-career-agency-dev-2026.firebasestorage.app';
        const bucket = adminStorage.bucket(bucketName);
        const [files] = await bucket.getFiles({ prefix: `resumes/${uid}/` });
        if (files.length > 0) {
          return res.json({
            hasActiveSession: true,
            hasUploadedResume: true,
            threadId: uid,
            profile: null,
            status: 'VERIFYING',
            messages,
          });
        }
      } catch (err: any) {
        logger.warn('[State] Storage check warning', { error: err.message });
      }
    }

    return res.json({ hasActiveSession: false, threadId: uid, profile: null, messages: [] });
  } catch (error: any) {
    logger.error('[State] Failed to fetch onboarding state', { error: error.message });
    if (error.message === 'UNAUTHORIZED') return res.status(401).json({ error: 'Unauthorized' });
    if (error.message === 'FORBIDDEN') return res.status(403).json({ error: 'Forbidden' });
    res.status(500).json({ error: error.message });
  }
});

// AGY-Reset: Prototype reset profile endpoint
router.post('/reset', express.json(), async (req, res) => {
  try {
    const { threadId } = req.body;
    const uid = await verifyThreadOwnership(req, threadId);

    logger.info('[Reset] Wiping data for user', { uid });

    // 1. Recursive delete of user profile and subcollections
    if (adminDb && process.env.E2E_MOCK_FIRESTORE !== 'true') {
      const userProfileRef = adminDb.collection('user_profiles').doc(uid);
      await adminDb.recursiveDelete(userProfileRef);
      logger.info('[Reset] Deleted user_profiles recursively', { uid });

      // 2. Delete checkpoint recursively
      await adminDb.recursiveDelete(adminDb.collection('checkpoints').doc(uid)).catch(() => {});

      // 3. Batch delete seen_jobs
      const seenJobsQuery = await adminDb.collection('seen_jobs').where('userId', '==', uid).get();
      if (!seenJobsQuery.empty) {
        const batch = adminDb.batch();
        seenJobsQuery.docs.forEach((doc: any) => batch.delete(doc.ref));
        await batch.commit();
        logger.info(`[Reset] Deleted ${seenJobsQuery.size} seen_jobs`, { uid });
      }
    }

    // 4. Delete from Storage
    if (adminStorage && process.env.E2E_MOCK_FIRESTORE !== 'true') {
      try {
        const bucketName = process.env.FIREBASE_STORAGE_BUCKET || 'ai-career-agency-dev-2026.firebasestorage.app';
        const bucket = adminStorage.bucket(bucketName);
        const [files] = await bucket.getFiles({ prefix: `resumes/${uid}/` });
        await Promise.all(files.map(file => file.delete()));
        logger.info(`[Reset] Deleted ${files.length} files from storage`, { uid });
      } catch (err: any) {
         logger.warn('[Reset] Failed to delete storage files', { error: err.message });
      }
    }

    // 5. Delete from Mem0 (fail-open)
    const mem0Key = process.env.MEM0_ATLAS_API_KEY;
    if (mem0Key) {
      try {
        // Delete all memories for the user
        const mem0ResMemories = await fetch(`https://api.mem0.ai/v1/memories/?user_id=${uid}`, {
          method: 'DELETE',
          headers: {
            Authorization: `Token ${mem0Key}`
          }
        });
        if (!mem0ResMemories.ok) {
           logger.warn(`[Reset] Mem0 memories deletion returned status ${mem0ResMemories.status}`);
        }
        
        // Delete the user entity itself
        const mem0ResEntity = await fetch(`https://api.mem0.ai/v2/entities/user/${uid}/`, {
          method: 'DELETE',
          headers: {
            Authorization: `Token ${mem0Key}`
          }
        });
        if (!mem0ResEntity.ok) {
           logger.warn(`[Reset] Mem0 entity deletion returned status ${mem0ResEntity.status}`);
        }
        
        logger.info('[Reset] Wiped Mem0 memory and entity', { uid });
      } catch (e: any) {
        logger.warn('[Reset] Failed to wipe mem0', { error: e.message });
      }
    }

    res.json({ success: true });
  } catch (error: any) {
    logger.error('[Reset] Failed', { error: error.message });
    if (error.message === 'UNAUTHORIZED') return res.status(401).json({ error: 'Unauthorized' });
    if (error.message === 'FORBIDDEN') return res.status(403).json({ error: 'Forbidden' });
    res.status(500).json({ error: error.message });
  }
});

export default router;
