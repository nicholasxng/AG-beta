import express from 'express';
import { AccountPartnerWorkflow } from '../agents/onboardingWorkflow';
import { HumanMessage } from '@langchain/core/messages';

import logger from '../lib/logger';
import { withSSE } from '../lib/sse';
import { saveChatMessageAdmin, getChatHistoryAdmin, adminDb, adminStorage } from './lib/firestore-admin';
import { persistProfileSnapshot, coerceProfileString } from './lib/profilePersistence';
import { normalizeSearchBriefShape } from '@/shared/lib/searchBriefShape';
import { readProfileFromCheckpoint } from './lib/profileCheckpoint';
import { buildResumeDataFromText } from '../agents/job-finder/briefNormalization';
import { emitSessionEnded } from './events';
import { SEARCH_BRIEF_DESCRIPTOR, SearchBriefSection, SearchBriefSignal, SearchBriefZodSchema } from '../types';
import { normalize, createEmptySearchBrief } from '@/shared/lib/mergeSearchBrief';
import crypto from 'crypto';
import { SUPPORTED_MIME_TYPES, extractResumeText } from './lib/resume';
import { looksLikeResume } from './lib/resumeGuards';
import {
  assertResumeId,
  deleteResumeObject,
  downloadResume,
  legacyResumeObjectPath,
  resumeObjectPath,
} from './lib/resumeStorage';
import { llmSessionMiddleware } from '../lib/llm';
import {
  ArticleContextPayload,
  ArticleContextPayloadSchema,
  JobContextPayload,
  JobContextPayloadSchema,
} from '@/shared/types';

export function formatProfileForClient(profile: any) {
  if (!profile) return null;
  const clone = { ...profile };
  if (typeof clone.experience === 'string') {
    try {
      const parsed = JSON.parse(clone.experience);
      if (Array.isArray(parsed)) {
        clone.experience = parsed;
      } else {
        clone.experience = [
          {
            id: '1',
            role: 'Extracted Experience',
            company: 'Analyzed from Resume',
            period: 'Past - Present',
            aiNote: clone.experience,
          },
        ];
      }
    } catch {
      clone.experience = [
        {
          id: '1',
          role: 'Extracted Experience',
          company: 'Analyzed from Resume',
          period: 'Past - Present',
          aiNote: clone.experience,
        },
      ];
    }
  }

  // Lazy read-time migration / default structure for SearchBrief
  if (clone.searchBrief && clone.searchBrief.schemaVersion !== 2) {
    // If old 4x4 or unversioned, upgrade cleanly to an initialized v2 container
    const v2Brief = createEmptySearchBrief();
    clone.searchBrief = v2Brief;
  }

  if (clone.searchBrief) {
    clone.searchBrief = normalizeSearchBriefShape(clone.searchBrief, clone.nextRole) ?? clone.searchBrief;
  }

  // Legacy checkpoints may hold an object-shaped nextRole. ProfileZodSchema
  // only accepts a string, so coerce at the client boundary.
  if (clone.nextRole !== undefined) {
    clone.nextRole = coerceProfileString(clone.nextRole);
  }

  return clone;
}

import { verifyThreadOwnership } from './auth';
import { isMockEnv } from '../config/env';
export { verifyThreadOwnership, isMockEnv };

/**
 * Reads the active resume path from the read model.
 *
 * `existingProfile` comes from the LangGraph checkpoint, which never receives
 * file metadata, so the superseded blob must be resolved from `user_profiles`
 * before this request overwrites it.
 */
async function readPreviousResumeStoragePath(uid: string): Promise<string | undefined> {
  if (!adminDb || process.env.E2E_MOCK_FIRESTORE === 'true') return undefined;
  try {
    const snapshot = await adminDb.collection('user_profiles').doc(uid).get();
    const path = (snapshot.data() as any)?.resumeStoragePath;
    return typeof path === 'string' && path.trim().length > 0 ? path : undefined;
  } catch {
    return undefined;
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
      { merge: true },
    );
    logger.info('[MirrorWrite] Mirrored profile to user_profiles', { uid, status: profile.status });
  } catch (err: any) {
    logger.warn('[MirrorWrite] Failed to mirror user profile', { uid, error: err.message });
  }
}

const router = express.Router();

// AGY-5 / AGY-67: Resume upload — local-first extraction using Firebase Storage URL (Option A)
router.post('/upload', express.json(), llmSessionMiddleware(), async (req, res) => {
  const { resumeStorageUrl, resumeId, fileName, mimeType, intent, threadId: providedThreadId } = req.body;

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

  let newResumeId: string;
  try {
    newResumeId = assertResumeId(resumeId);
  } catch {
    logger.warn('[Upload] Missing or invalid resumeId');
    return res.status(400).json({ error: 'resumeId is required' });
  }

  try {
    // Auth guard (FR-006 / IDOR prevention). Resolve the owner before touching
    // storage: the blob path is derived from the verified uid.
    const uid = await verifyThreadOwnership(req, providedThreadId);
    const threadId = providedThreadId || uid;

    // AGY-67: Fetch the file from Storage by derived path
    let resumeText = '';
    if (isMockEnv() && resumeStorageUrl.includes('mock-unreadable')) {
      logger.info('[Upload] E2E test detected, simulating an unreadable PDF');
      resumeText = '';
    } else if (isMockEnv() && resumeStorageUrl.includes('mock-token')) {
      logger.info('[Upload] E2E test detected, skipping extraction');
      resumeText =
        'Jordan Lee\njordan.lee@example.com | +64 21 555 0199\nSenior Software Engineer\nApril 2021 - Present\nEngineering Manager\n2017 - 2021';
    } else {
      const { buffer } = await downloadResume(uid, newResumeId, resumeStorageUrl);

      // FR-007/FR-008: Local-only PDF text extraction; unreadable documents resolve to PENDING
      resumeText = await extractResumeText(buffer, mimeType);
    }

    if (!resumeText || resumeText.trim().length === 0) {
      logger.warn('[Upload] Resume extraction returned no readable text');
      await deleteResumeObject(resumeObjectPath(uid, newResumeId));
      // Return empty profile canvas per FR-003.1 — frontend handles fallback UX
      return res.status(200).json({
        thread_id: null,
        profile: { status: 'PENDING' },
        extraction_warning:
          'This PDF appears to be a scan or has no readable text. Please paste or type your resume details so Atlas can continue.',
      });
    }

    // Content gate: a readable PDF is not necessarily a resume. Without this,
    // any text-bearing document becomes the profile Atlas matches against.
    if (!looksLikeResume(resumeText)) {
      logger.warn('[Upload] Extracted text does not look like a resume', {
        charCount: resumeText.length,
      });
      await deleteResumeObject(resumeObjectPath(uid, newResumeId));
      return res.status(200).json({
        thread_id: null,
        profile: { status: 'PENDING' },
        extraction_warning:
          'This file does not look like a resume. Please upload your resume, or paste or type your details so Atlas can continue.',
      });
    }

    logger.debug('[Upload] Extracted resume text', {
      textLength: resumeText.length,
    });

    const workflow = AccountPartnerWorkflow;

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

    emitSessionEnded(threadId, { state: result });

    await mirrorUserProfileIfIncomplete(threadId, result.profile);

    // Denormalise the resume metadata so the Documents view can show the real
    // filename and upload time without a second read.
    const previousResumePath = await readPreviousResumeStoragePath(threadId);
    const newStoragePath = resumeObjectPath(uid, newResumeId);
    await persistProfileSnapshot(
      threadId,
      {
        activeResumeId: newResumeId,
        resumeFileName:
          typeof fileName === 'string' && fileName.trim() ? fileName.trim().slice(0, 200) : 'resume.pdf',
        resumeStoragePath: newStoragePath,
        resumeUploadedAt: new Date().toISOString(),
      },
      { source: 'upload-resume-metadata' },
    );

    // One resume at a time: drop the superseded blob and the legacy fixed key.
    if (previousResumePath && previousResumePath !== newStoragePath) {
      await deleteResumeObject(previousResumePath);
    }
    await deleteResumeObject(legacyResumeObjectPath(uid));

    res.json({ thread_id: threadId, profile: formatProfileForClient(result.profile) });
  } catch (error: any) {
    logger.error('[Upload] Upload endpoint failed', {
      error: error.message,
      stack: error.stack,
    });
    if (error.message && error.message.includes('EXTRACTION_FAILED')) {
      return res.status(502).json({ error: 'EXTRACTION_FAILED' });
    }
    if (error.message === 'UNAUTHORIZED') return res.status(401).json({ error: 'Unauthorized' });
    if (error.message === 'FORBIDDEN') return res.status(403).json({ error: 'Forbidden' });
    res.status(500).json({ error: error.message });
  }
});

router.post('/init', express.json(), llmSessionMiddleware(), async (req, res) => {
  try {
    const { intent, threadId: providedThreadId } = req.body;
    const workflow = AccountPartnerWorkflow;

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

    emitSessionEnded(threadId, { state: result });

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
router.post('/replace-resume', express.json(), llmSessionMiddleware(), async (req, res) => {
  const { threadId, resumeId, fileName, resumeStorageUrl, mimeType } = req.body;

  if (!threadId || !resumeStorageUrl) {
    logger.warn('[ReplaceResume] Missing required fields', { threadId });
    return res.status(400).json({ error: 'threadId and resumeStorageUrl are required' });
  }

  if (!SUPPORTED_MIME_TYPES[mimeType]) {
    logger.warn('[ReplaceResume] Unsupported file type', { mimeType });
    return res.status(400).json({ error: 'Unsupported file type' });
  }

  let newResumeId: string;
  try {
    newResumeId = assertResumeId(resumeId);
  } catch {
    logger.warn('[ReplaceResume] Missing or invalid resumeId', { threadId });
    return res.status(400).json({ error: 'resumeId is required' });
  }

  try {
    // Auth guard. Resolve the owner first: the blob path is derived from the
    // verified uid, never from a client-supplied URL.
    const uid = await verifyThreadOwnership(req, threadId);

    // 1. Fetch the file & 2. Extract text locally
    let newResumeText = '';
    if (isMockEnv() && resumeStorageUrl.includes('mock-unreadable')) {
      logger.info('[ReplaceResume] E2E test detected, simulating an unreadable PDF');
      newResumeText = '';
    } else if (isMockEnv() && resumeStorageUrl.includes('mock-token')) {
      logger.info('[ReplaceResume] E2E test detected, skipping extraction');
      newResumeText =
        'Jordan Lee\njordan.lee@example.com | +64 21 555 0199\nSenior Software Engineer\nApril 2021 - Present\nEngineering Manager\n2017 - 2021';
    } else {
      const { buffer } = await downloadResume(uid, newResumeId, resumeStorageUrl);
      newResumeText = await extractResumeText(buffer, mimeType);
    }
    // 3. Get existing LangGraph state
    const workflow = AccountPartnerWorkflow;
    const config = { configurable: { thread_id: threadId } };
    const currentState = await workflow.getState(config);
    const existingProfile = currentState.values?.profile || {};

    if (!newResumeText || newResumeText.trim().length === 0) {
      logger.warn('[ReplaceResume] Replacement document is unreadable — preserving existing profile', { threadId });
      await deleteResumeObject(resumeObjectPath(uid, newResumeId));
      return res.status(200).json({
        success: false,
        extraction_warning:
          'This replacement PDF appears to be a scan or has no readable text. Your existing profile has been kept unchanged.',
        profile: formatProfileForClient(existingProfile),
      });
    }

    // Content gate: a readable PDF is not necessarily a resume. Reject documents
    // that lack contact details, dated roles, and job titles before they can
    // overwrite the user's existing profile and resume.
    if (!looksLikeResume(newResumeText)) {
      logger.warn('[ReplaceResume] Extracted text does not look like a resume — preserving existing profile', {
        threadId,
        charCount: newResumeText.length,
      });
      await deleteResumeObject(resumeObjectPath(uid, newResumeId));
      return res.status(200).json({
        success: false,
        extraction_warning:
          'This file does not look like a resume. Your existing profile and resume have been kept unchanged.',
        profile: formatProfileForClient(existingProfile),
      });
    }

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

    // 6. Write through the rebuilt resume so the job finder's copy is current
    // immediately, without waiting for a later chat turn to mirror it. The
    // resume metadata is denormalised onto the profile so Documents can show
    // the real filename and upload time without a second read.
    const newStoragePath = resumeObjectPath(uid, newResumeId);
    const resumeUploadedAt = new Date().toISOString();
    const previousResumePath = await readPreviousResumeStoragePath(threadId);
    await persistProfileSnapshot(
      threadId,
      {
        ...mergedProfile,
        activeResumeId: newResumeId,
        resumeFileName: typeof fileName === 'string' && fileName.trim() ? fileName.trim().slice(0, 200) : 'resume.pdf',
        resumeStoragePath: newStoragePath,
        resumeUploadedAt,
      },
      {
        resume: buildResumeDataFromText(
          newResumeText,
          mergedProfile.searchBrief?.targetJobs?.exampleRoleTitles?.[0]?.text,
        ),
        source: 'replace-resume',
      },
    );

    // One resume at a time: drop the superseded blob and the legacy fixed key.
    if (previousResumePath && previousResumePath !== newStoragePath) {
      await deleteResumeObject(previousResumePath);
    }
    await deleteResumeObject(legacyResumeObjectPath(uid));

    await saveChatMessageAdmin(threadId, { text: assistantMsgText, sender: 'coach' });

    logger.info('[ReplaceResume] Successfully merged and updated profile', { threadId });
    res.json({ success: true, profile: formatProfileForClient(mergedProfile), messages: responseMessages });
  } catch (error: any) {
    logger.error('[ReplaceResume] Failed to replace resume', {
      threadId,
      error: error.message,
      stack: error.stack,
    });
    if (error.message && error.message.includes('EXTRACTION_FAILED')) {
      return res.status(502).json({ error: 'EXTRACTION_FAILED' });
    }
    if (error.message === 'UNAUTHORIZED') return res.status(401).json({ error: 'Unauthorized' });
    if (error.message === 'FORBIDDEN') return res.status(403).json({ error: 'Forbidden' });
    res.status(500).json({ error: error.message });
  }
});

// AGY-6 & AGY-15: SSE streaming endpoint for meetAndGreet tokens
router.get('/stream/:threadId', llmSessionMiddleware(), async (req, res) => {
  const { threadId } = req.params;

  let uid: string;
  try {
    uid = await verifyThreadOwnership(req, threadId);
  } catch (error: any) {
    if (error.message === 'UNAUTHORIZED') return res.status(401).json({ error: 'Unauthorized' });
    if (error.message === 'FORBIDDEN') return res.status(403).json({ error: 'Forbidden' });
    return res.status(500).json({ error: error.message });
  }

  logger.info(`[SSE] Starting Stream request`, { threadId });
  withSSE(res, async (onChunk) => {
    const workflow = AccountPartnerWorkflow;
    const config = { configurable: { thread_id: threadId, userId: uid } };

    const allowedStreamNodes = ['generateQuestion', 'clarify', 'casualChat', 'finalizeProfile'];

    const currentState = await workflow.getState(config);
    if (!currentState?.values || Object.keys(currentState.values).length === 0) {
      logger.warn('[SSE] Thread not initialized in checkpointer', { threadId });
      throw new Error('THREAD_NOT_INITIALIZED: No active onboarding state found for this thread.');
    }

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
        throw streamError;
      }
    }

    // Fetch the final state after the graph pauses again (or finishes)
    const finalState = await workflow.getState(config);

    // The LangGraph checkpoint is the conversational source of truth. Mirror a
    // completed profile into the user_profiles read model so Artemis does not
    // start its next sweep with an empty Search Brief. This is idempotent and
    // best-effort; finalizeProfileNode also writes it.
    if (finalState.values?.profile?.status === 'COMPLETE') {
      const resume = finalState.values?.resumeText
        ? buildResumeDataFromText(
            finalState.values.resumeText,
            finalState.values.profile.searchBrief?.targetJobs?.exampleRoleTitles?.[0]?.text,
          )
        : undefined;
      await persistProfileSnapshot(uid, finalState.values.profile, {
        resume,
        source: 'onboarding-stream',
      });
    }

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

    emitSessionEnded(threadId, { state: finalState.values });

    // Check if the AI executed refresh_daily_digest in this turn
    const refreshedDigest = Boolean(finalState.values?.digest_refreshed);

    return {
      status: finalState.values?.profile?.status || 'VERIFYING',
      profile: formatProfileForClient(finalState.values?.profile) || null,
      lastAiMessage: lastAiMessage ? lastAiMessage.content?.toString() : null,
      pendingOverrides: finalState.values?.pendingOverrides || [],
      digestUpdated: refreshedDigest,
    };
  });
});

// AGY-13 & AGY-16: Resume LangGraph thread with user message
router.post('/message/:threadId', async (req, res) => {
  const { threadId } = req.params;
  const { message, jobContext, articleContext } = req.body;

  if (!message) {
    logger.warn('[Message] Message missing in request body', { threadId });
    return res.status(400).json({ error: 'message is required' });
  }

  if (jobContext != null && articleContext != null) {
    return res.status(400).json({ error: 'jobContext and articleContext are mutually exclusive' });
  }

  let validatedJobContext: JobContextPayload | null | undefined = undefined;
  if (jobContext === null) {
    validatedJobContext = null;
  } else if (jobContext) {
    const parseResult = JobContextPayloadSchema.safeParse(jobContext);
    if (!parseResult.success) {
      return res.status(400).json({
        error: 'Invalid jobContext payload',
        details: parseResult.error.format(),
      });
    }
    validatedJobContext = parseResult.data;
  }

  let validatedArticleContext: ArticleContextPayload | null | undefined = undefined;
  if (articleContext === null) {
    validatedArticleContext = null;
  } else if (articleContext) {
    const parseResult = ArticleContextPayloadSchema.safeParse(articleContext);
    if (!parseResult.success) {
      return res.status(400).json({
        error: 'Invalid articleContext payload',
        details: parseResult.error.format(),
      });
    }
    validatedArticleContext = parseResult.data;
  }

  logger.info('[Message] Resuming thread with message', {
    threadId,
    messageLength: message.length,
    hasJobContext: !!validatedJobContext,
    hasArticleContext: !!validatedArticleContext,
  });

  try {
    const uid = await verifyThreadOwnership(req, threadId);

    // If articleContext was provided, verify and resolve it from the candidate's persisted editions
    if (validatedArticleContext && process.env.E2E_MOCK_FIRESTORE !== 'true') {
      const editionDoc = await adminDb
        .doc(`user_profiles/${uid}/daily_digests/${validatedArticleContext.editionId}`)
        .get();

      if (!editionDoc.exists) {
        return res.status(400).json({
          error: `Article edition not found: ${validatedArticleContext.editionId}`,
        });
      }

      const editionData = editionDoc.data();
      const allArticles = [
        ...(editionData?.articles || []),
        ...(editionData?.overflowArticles || []),
      ];
      const matchedArticle = allArticles.find(
        (a: any) => a.id === validatedArticleContext!.articleId
      );

      if (!matchedArticle) {
        return res.status(400).json({
          error: `Article not found in edition: ${validatedArticleContext.articleId}`,
        });
      }

      // Overwrite client-supplied text with server-resolved canonical fields
      validatedArticleContext = {
        articleId: matchedArticle.id,
        editionId: validatedArticleContext.editionId,
        headline: matchedArticle.headline,
        url: matchedArticle.url,
        source: matchedArticle.source,
        publishedDate: matchedArticle.publishedDate ?? null,
        excerpt: matchedArticle.excerpt,
        whyPicked: matchedArticle.whyPicked,
      };
    }

    const workflow = AccountPartnerWorkflow;
    const config = { configurable: { thread_id: threadId, userId: uid } };

    // Unique per turn, not content-derived. A content hash (md5) made two
    // separate turns with identical text ("yes", "$180k") collide on the same
    // extracted_messages doc id, so events.ts silently deduped the second one
    // out of Mem0. Retries still dedupe correctly because the id lives on the
    // persisted HumanMessage and a /stream retry re-reads it from state.
    const messageId = crypto.randomUUID();
    const currentState = await workflow.getState(config);
    const asNode = currentState.values?.profile?.status === 'COMPLETE' ? 'casualChat' : 'generateQuestion';

    const contextStatePatch: Record<string, any> = {};
    if (validatedJobContext !== undefined) {
      contextStatePatch.job_context = validatedJobContext;
      if (validatedJobContext !== null) {
        contextStatePatch.article_context = null;
      }
    }
    if (validatedArticleContext !== undefined) {
      contextStatePatch.article_context = validatedArticleContext;
      if (validatedArticleContext !== null) {
        contextStatePatch.job_context = null;
      }
    }

    // AGY-16: Inject the user's message into the thread's memory BEFORE resuming.
    // The client will subsequently hit GET /stream to resume the graph and fetch the response.
    await workflow.updateState(
      config,
      {
        mode: 'onboarding',
        messages: [new HumanMessage({ content: message, id: messageId })],
        ...contextStatePatch,
      },
      asNode,
    );

    await saveChatMessageAdmin(threadId, {
      text: message,
      sender: 'user',
      jobContext: validatedJobContext,
      articleContext: validatedArticleContext,
    });

    // AGY-130: Emit session_ended event for real-time Mem0 extraction
    emitSessionEnded(threadId, { message, messageId });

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

    const workflow = AccountPartnerWorkflow;
    const config = { configurable: { thread_id: threadId } };

    const currentState = await workflow.getState(config);
    const existingProfile = currentState.values.profile || {};

    // Derive tombstones for user-provenance cells removed by the UI
    let searchBriefRemoved = [...(existingProfile.searchBriefRemoved || [])];

    if (existingProfile.searchBrief && profile.searchBrief) {
      for (const [sectionKey, config] of Object.entries(SEARCH_BRIEF_DESCRIPTOR) as [
        SearchBriefSection,
        { array: readonly string[]; scalar: readonly string[] },
      ][]) {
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
                  (t) =>
                    t.category === sectionKey && t.subCategory === sub && normalize(t.text) === normalize(oldSig.text),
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

    // Preserve fields omitted from the client payload. A profile editor save
    // must not downgrade a completed onboarding profile or erase data it did
    // not send. `COMPLETE` is terminal for this route; re-onboarding uses the
    // dedicated reset route.
    const requestedStatus = profile.status;
    const resolvedStatus =
      existingProfile.status === 'COMPLETE'
        ? 'COMPLETE'
        : requestedStatus || existingProfile.status || 'VERIFYING';

    const nextRole = coerceProfileString(profile.nextRole ?? existingProfile.nextRole);
    const normalizedBrief =
      normalizeSearchBriefShape(
        profile.searchBrief !== undefined ? validatedBrief : existingProfile.searchBrief,
        nextRole,
      ) ?? (profile.searchBrief !== undefined ? validatedBrief : existingProfile.searchBrief);

    const mappedUserProfile = {
      name: profile.name || existingProfile.name || '',
      experience:
        profile.experience !== undefined
          ? Array.isArray(profile.experience)
            ? JSON.stringify(profile.experience)
            : profile.experience || ''
          : existingProfile.experience || '',
      skills: Array.isArray(profile.skills) ? profile.skills : existingProfile.skills || [],
      searchBrief: normalizedBrief,
      searchBriefRemoved: searchBriefRemoved,
      intangibles: profile.intangibles ?? existingProfile.intangibles ?? '',
      motivations: profile.motivations ?? existingProfile.motivations ?? '',
      nextRole: nextRole ?? '',
      status: resolvedStatus,
    };

    await workflow.updateState(config, { mode: 'onboarding', profile: mappedUserProfile });

    // Keep the job-finder read model in sync with UI-driven profile edits.
    await persistProfileSnapshot(threadId, mappedUserProfile, { source: 'profile-sync' });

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
        ...(m.jobContext ? { jobContext: m.jobContext } : {}),
        ...(m.articleContext ? { articleContext: m.articleContext } : {}),
      }));
      return res.json({ messages: formattedMessages });
    }

    const workflow = AccountPartnerWorkflow;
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
    const workflow = AccountPartnerWorkflow;
    const config = { configurable: { thread_id: uid } };
    const state = await workflow.getState(config);
    const messages = await getMessages(state.values?.messages || []);

    // The user_profiles doc is the job-finder read model, but it can lag the
    // conversational checkpoint. If it is stale, return the completed checkpoint
    // profile so the UI does not keep showing an incomplete onboarding state.
    let profileForClient = userProfileData;
    let profileStatus = userProfileData?.status || 'VERIFYING';
    if (userProfileData && (!userProfileData.searchBrief || userProfileData.status !== 'COMPLETE')) {
      const checkpointSnapshot = await readProfileFromCheckpoint(uid);
      if (
        checkpointSnapshot?.profile?.searchBrief &&
        checkpointSnapshot.profile.status === 'COMPLETE'
      ) {
        profileForClient = {
          ...userProfileData,
          ...checkpointSnapshot.profile,
          searchBrief: checkpointSnapshot.profile.searchBrief,
        };
        profileStatus = 'COMPLETE';
      }
    }

    if (
      profileForClient &&
      (profileForClient.name ||
        (profileForClient.skills && profileForClient.skills.length > 0) ||
        profileForClient.experience ||
        profileForClient.status)
    ) {
      return res.json({
        hasActiveSession: true,
        threadId: uid,
        profile: formatProfileForClient(profileForClient),
        status: profileStatus,
        messages,
      });
    }

    if (
      state.values?.profile &&
      (state.values.profile.name ||
        (state.values.profile.skills && state.values.profile.skills.length > 0) ||
        state.values.profile.experience)
    ) {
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
        await Promise.all(files.map((file) => file.delete()));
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
            Authorization: `Token ${mem0Key}`,
          },
        });
        if (!mem0ResMemories.ok) {
          logger.warn(`[Reset] Mem0 memories deletion returned status ${mem0ResMemories.status}`);
        }

        // Delete the user entity itself
        const mem0ResEntity = await fetch(`https://api.mem0.ai/v2/entities/user/${uid}/`, {
          method: 'DELETE',
          headers: {
            Authorization: `Token ${mem0Key}`,
          },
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
