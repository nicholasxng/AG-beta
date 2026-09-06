import express, { Response } from 'express';
import crypto from 'crypto';
import { GoogleGenAI } from '@google/genai';
import { HumanMessage } from '@langchain/core/messages';
import { WorkflowService } from './WorkflowService';
import { SupervisorWorkflow } from '../agents/account-partner/AccountPartner';
import { withSSE } from '../lib/sse';
import onboardingRoutes from './onboarding';
import { sessionEventEmitter, emitSessionEnded } from './events';
import { MemoryService } from './memoryService';
import { verifyThreadOwnership, requireAuth, isMockEnv } from './auth';
import { runJobDiscovery } from '../agents/job-finder/jobFinderRunner';
import { findActiveCandidatesWithBriefs } from '../agents/job-finder/contextSource';
import { getTrackedJobs, updateJobListing, archiveJobListing } from './jobTrackerService';
import {
  TrackedJobApplicationPatchSchema,
  ArchiveFeedbackSchema,
  JobContextPayloadSchema,
  JobContextPayload,
} from '../../shared/types';
import { adminDb } from './lib/firestore-admin';
import { phemeService } from '../agents/market-pulse/phemeService';
import { PhemeContextSource } from '../agents/market-pulse/contextSource';
import { runMarketPulseSweep } from '../agents/market-pulse/marketPulseRunner';
import { createAndDispatchMission } from '../agents/market-pulse/missionWorker';
import { distillContent, PaywallOrInaccessibleError } from '../agents/market-pulse/distillationService';
import { DossierFeedbackTelemetrySchema } from '../agents/market-pulse/types';
import logger from '../lib/logger';

const router = express.Router();

router.use('/onboarding', onboardingRoutes);

// Health check
router.get('/health', (req, res) => {
  res.json({ status: 'ok' });
});

// Models configuration
router.get('/models', requireAuth, async (req, res) => {
  try {
    const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
    const availableModels = [];
    const modelsEndpoint = await ai.models.list();
    for await (const model of modelsEndpoint) {
      if (model.name && (model.name.includes('gemini') || model.name.includes('gemma'))) {
        availableModels.push({
          name: model.name.replace('models/', ''),
          displayName: model.displayName || model.name.replace('models/', ''),
        });
      }
    }
    res.json({
      models: availableModels,
      primaryModel: process.env.GEMINI_PRIMARY_MODEL || '',
      fallbackModel: process.env.GEMINI_FALLBACK_MODEL || '',
    });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// Run Workflow Step: Start Assessment (Recruiter)
router.post('/workflow/start', requireAuth, async (req, res) => {
  const { background, jobs, llmConfig, thread_id } = req.body;

  if (req.query.stream === 'true') {
    console.log(`[Workflow] Starting Workflow Stream for thread: ${thread_id}`);
    withSSE(res, async (onChunk) => {
      const state = await WorkflowService.startAssessment({
        background,
        jobs,
        llmConfig,
        threadId: thread_id,
        onChunk,
      });
      console.log(`[Workflow] Assessment Complete. Next nodes: ${state.next.join(', ')}`);
      return state.values;
    });
    return;
  }

  try {
    const state = await WorkflowService.startAssessment({
      background,
      jobs,
      llmConfig,
      threadId: thread_id,
    });
    res.json(state.values);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// Run Workflow Step: Resume Graph
router.post('/workflow/resume', requireAuth, async (req, res) => {
  const { thread_id, stateUpdates, llmConfig } = req.body;

  if (req.query.stream === 'true') {
    console.log(`[Workflow] Resuming Workflow for thread: ${thread_id}`);
    withSSE(res, async (onChunk) => {
      const state = await WorkflowService.resumeWorkflow({
        threadId: thread_id,
        stateUpdates,
        llmConfig,
        onChunk,
      });
      console.log(`[Workflow] Resume Complete. Next nodes: ${state.next.join(', ')}`);
      return state.values;
    });
    return;
  }

  try {
    const state = await WorkflowService.resumeWorkflow({
      threadId: thread_id,
      stateUpdates,
      llmConfig,
    });
    res.json(state.values);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// Real-time AI resume tailoring
router.post('/tailor/resume', requireAuth, async (req, res) => {
  const { originalResume, jobTitle } = req.body;
  if (!originalResume || !jobTitle) {
    return res.status(400).json({ error: 'originalResume and jobTitle are required' });
  }

  try {
    const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });

    const prompt = `You are an expert resume writer. The user wants to tailor their resume for a "${jobTitle}" role.
Original Resume:
Role: ${originalResume.role}
Company: ${originalResume.company}
Period: ${originalResume.period}
Bullets:
${originalResume.bullets.map((b: string) => '- ' + b).join('\n')}

Return a JSON object with:
{
  "role": "Tailored role title",
  "company": "Company name",
  "period": "Period",
  "bullets": ["bullet 1", "bullet 2", ...],
  "edits": [
    {
      "id": "e1",
      "heading": "Summary of edit",
      "text": "Detailed explanation of why this edit was made",
      "originalText": "original string replaced",
      "suggestedText": "new string replacing it",
      "atsLogic": "Why this improves ATS"
    }
  ]
}
Return ONLY valid JSON. Do not use markdown blocks.`;

    const response = await ai.models.generateContent({
      model: process.env.GEMINI_PRIMARY_MODEL as string,
      contents: prompt,
      config: {
        responseMimeType: 'application/json',
      },
    });

    const text = response.text || '{}';
    res.json(JSON.parse(text));
  } catch (error: any) {
    console.error('Tailor Error:', error);
    res.status(500).json({ error: error.message });
  }
});

// Chatbot endpoint
router.post('/chat/partner', requireAuth, async (req, res) => {
  const { messages } = req.body;
  if (!messages) {
    return res.status(400).json({ error: 'messages array is required' });
  }

  try {
    const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });

    const prompt =
      "You are an expert account partner. Respond helpfully to the user's questions based on their chat history.\\n\\n" +
      messages.map((m: any) => `${m.sender.toUpperCase()}: ${m.text}`).join('\\n');

    const response = await ai.models.generateContent({
      model: process.env.GEMINI_PRIMARY_MODEL as string,
      contents: prompt,
    });

    res.json({ reply: response.text });
  } catch (error: any) {
    console.error('Chat Error:', error);
    res.status(500).json({ error: error.message });
  }
});

// Test route to inspect mock db
if (process.env.E2E_MOCK_FIRESTORE === 'true') {
  if (process.env.NODE_ENV === 'production') {
    throw new Error(
      'CRITICAL SECURITY RISK: E2E_MOCK_FIRESTORE is enabled in production! This exposes internal database state and must be disabled.',
    );
  }

  router.get('/test/db/:collection/:doc/:subcollection', requireAuth, async (req, res) => {
    const { collection, doc, subcollection } = req.params;
    const adminDb = (await import('./lib/firestore-admin')).adminDb;
    const snapshot = await adminDb.collection(collection).doc(doc).collection(subcollection).get();
    res.json({ empty: snapshot.empty, count: snapshot.docs?.length || 0 });
  });
}

/**
 * POST /api/chat — LangGraph Supervisor Workflow (Headless / Agentic Router)
 *
 * NOTE (Architecture & Route Boundary — See docs/adr/003-chat-route-dichotomy-and-headless-multiagent-boundary.md):
 * - This endpoint invokes `SupervisorWorkflow` (`src/server/agents/account-partner/AccountPartner.ts`),
 *   which runs the multi-agent supervisor (Researcher, Evaluator, HITL HumanReview, etc.).
 * - It is designed and maintained for headless CLI scripts, agentic tool invocations, and E2E specs
 *   (e.g., `e2e/quickstart.spec.ts`, `specs/AGY-113-agent-registry-router`).
 * - In contrast, the interactive React web application (`AppShell` -> `ChatInterface` -> `useChatManager`)
 *   interacts with the Atlas career coach via the conversational SSE streaming pipeline:
 *   `POST /api/onboarding/message/:threadId` and `GET /api/onboarding/stream/:threadId`.
 * - While both endpoints support typed `jobContext` validation (via `JobContextPayloadSchema`),
 *   the web SPA does not call `/api/chat`. Any client-side testing of job consultation or chat flows
 *   must exercise the `/api/onboarding/message/:threadId` route.
 */
router.post('/chat', async (req, res) => {
  const { thread_id, message, jobContext } = req.body;
  if (!thread_id || !message) {
    return res.status(400).json({ error: 'thread_id and message are required' });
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

  try {
    await verifyThreadOwnership(req, thread_id);
    const config = { configurable: { thread_id } };

    // Fetch relevant memories for the conversation
    let memoryContext = '';
    try {
      memoryContext = await MemoryService.search(thread_id, message);
    } catch (err: any) {
      console.warn('[Supervisor] Failed to fetch memory context', err.message);
    }

    // Hydrate market context via PhemeService (T020)
    let marketContext = null;
    try {
      marketContext = await phemeService.getAtlasBriefingContext(thread_id);
    } catch (pulseErr: any) {
      logger.warn('[Supervisor] Failed to hydrate market context', { error: pulseErr.message });
    }

    // Pre-flight chat intent detection for market intelligence (T031 / T042 / US2 & US3)
    const chatIntent = phemeService.detectChatIntelligenceIntent(message);
    if (chatIntent.type === 'COMMISSION_MISSION') {
      try {
        await phemeService.commissionMission(thread_id, chatIntent.prompt);
      } catch (missionErr: any) {
        logger.warn('[Supervisor] Failed to dispatch research mission', { error: missionErr.message });
      }
    } else if (chatIntent.type === 'DISTILL_URL' || chatIntent.type === 'DISTILL_TEXT') {
      try {
        const distillResult = await phemeService.distillInChatContent(
          thread_id,
          chatIntent.type === 'DISTILL_URL' ? { url: chatIntent.url } : { textExcerpt: chatIntent.excerpt }
        );
        if (distillResult?.takeaways && distillResult.takeaways.length > 0) {
          const formattedTakeaways = distillResult.takeaways
            .map((t) => `• ${t.insight} (Tactical Advice: ${t.tacticalApplication})`)
            .join('\n');
          const distillationBlock = `\n\n[PHEME IN-CHAT DISTILLATION TAKEAWAYS]:\n${distillResult.summaryMessage}\n${formattedTakeaways}\n`;
          memoryContext = (memoryContext ? memoryContext + '\n' : '') + distillationBlock;
        }
      } catch (distillErr: any) {
        logger.warn('[Supervisor] In-chat distillation failed or paywalled', { error: distillErr.message });
      }
    }

    // Start or resume with the user's message, active job context, and market context.
    let state = await SupervisorWorkflow.invoke(
      {
        mode: 'chat',
        messages: [new HumanMessage({ content: message, id: crypto.randomUUID() })],
        user_context: memoryContext,
        job_context: validatedJobContext,
        market_context: marketContext,
      },
      config,
    );

    // Auto-resume if parked before casualChat (and not parked at HumanReview)
    const snapshot = await SupervisorWorkflow.getState(config);
    if (snapshot?.next?.includes('casualChat')) {
      state = await SupervisorWorkflow.invoke(null, config);
    }

    // Emit session_ended for extraction
    emitSessionEnded(thread_id, { state });

    res.json({ success: true, ...state });
  } catch (error: any) {
    console.error('Chat Error:', error);
    if (error.message === 'UNAUTHORIZED') {
      return res.status(401).json({ error: 'Unauthorized' });
    }
    if (error.message === 'FORBIDDEN') {
      return res.status(403).json({ error: 'Forbidden' });
    }
    res.status(500).json({ error: error.message });
  }
});

// Resume HITL Graph for Supervisor
router.post('/chat/resume', async (req, res) => {
  const { thread_id, action, payload } = req.body;
  if (!thread_id || !action) {
    return res.status(400).json({ error: 'thread_id and action are required' });
  }

  if (!['approve', 'reject', 'modify'].includes(action)) {
    return res.status(400).json({ error: 'Invalid action' });
  }

  try {
    await verifyThreadOwnership(req, thread_id);
    const config = { configurable: { thread_id } };

    // Inject the human's response into the graph's state.
    const stateUpdate: Record<string, any> = { human_feedback: { action, payload } };
    if ((action === 'modify' || action === 'reject') && payload) {
      const currentState = await SupervisorWorkflow.getState(config);
      const existing = currentState.values?.user_context ?? '';
      const label = action === 'reject' ? 'Rejection feedback' : 'Modification request';
      stateUpdate.user_context = `[${label}: ${payload}]\n${existing}`;
    }

    await SupervisorWorkflow.updateState(config, stateUpdate);

    // Resume the graph
    let state = await SupervisorWorkflow.invoke(null, config);

    // Auto-resume post-approval if re-parked before casualChat
    const snapshot = await SupervisorWorkflow.getState(config);
    if (snapshot?.next?.includes('casualChat')) {
      state = await SupervisorWorkflow.invoke(null, config);
    }

    // Emit session_ended for extraction
    emitSessionEnded(thread_id, { state });

    res.json({ resumed: true, ...state });
  } catch (error: any) {
    console.error('Resume Error:', error);
    res.status(500).json({ error: error.message });
  }
});

// Autonomous & On-Demand Job Discovery Route (Feature 008 / Artemis / AGY-184)
router.post('/jobs/discover', async (req, res) => {
  let candidateId: string | undefined = req.body?.candidateId;
  const schedulerSecretHeader = req.headers['x-scheduler-secret'];

  // 1. Dual-Channel Authentication
  let isSchedulerAuth = false;
  if (schedulerSecretHeader) {
    if (!process.env.SCHEDULER_SECRET || schedulerSecretHeader !== process.env.SCHEDULER_SECRET) {
      return res.status(401).json({ success: false, error: 'Unauthorized: Invalid scheduler secret' });
    }
    isSchedulerAuth = true;
  } else if (req.headers.authorization) {
    try {
      const uid = await verifyThreadOwnership(req, candidateId);
      candidateId = candidateId || uid;
    } catch {
      return res.status(401).json({ success: false, error: 'Unauthorized: Invalid ID token' });
    }
  } else if (isMockEnv()) {
    isSchedulerAuth = true;
  } else {
    return res.status(401).json({ success: false, error: 'Unauthorized: Missing authentication credentials' });
  }

  const forceRun = req.body?.forceRun === true || req.query?.forceRun === 'true';

  // 2. Multi-Candidate Sweep Mode (triggered when candidateId is omitted in scheduler / admin invocation)
  if (!candidateId && isSchedulerAuth) {
    try {
      const candidateIds = await findActiveCandidatesWithBriefs();
      if (candidateIds.length === 0) {
        return res.json({
          success: true,
          mode: 'SWEEP',
          sweptCount: 0,
          totalJobsPersisted: 0,
          results: [],
        });
      }

      const results = [];
      let totalJobsPersisted = 0;

      for (const uid of candidateIds) {
        try {
          const runResult = await runJobDiscovery(uid, { forceRun });
          results.push({
            candidateId: uid,
            status: runResult.status,
            jobsDiscoveredCount: runResult.jobsDiscoveredCount,
            jobsPersistedCount: runResult.jobsPersistedCount,
            diagnostics: runResult.diagnostics,
          });
          totalJobsPersisted += runResult.jobsPersistedCount;
        } catch (err: any) {
          logger.warn('[JobDiscovery] Error during candidate sweep iteration', {
            candidateId: uid,
            error: err.message,
          });
          results.push({
            candidateId: uid,
            status: 'FAILED',
            jobsDiscoveredCount: 0,
            jobsPersistedCount: 0,
            error: err.message || 'Error during candidate discovery run',
          });
        }
      }

      return res.json({
        success: true,
        mode: 'SWEEP',
        sweptCount: results.length,
        totalJobsPersisted,
        results,
      });
    } catch (error: any) {
      return res.status(500).json({
        success: false,
        error: error.message || 'Internal server error during discovery sweep',
      });
    }
  }

  // 3. Single Candidate Mode
  candidateId = candidateId || process.env.ADMIN_UID || 'admin-user';

  try {
    const result = await runJobDiscovery(candidateId, { forceRun });
    return res.json({
      success: true,
      executionRecord: {
        date: result.date,
        status: result.status,
        jobsDiscoveredCount: result.jobsDiscoveredCount,
        jobsPersistedCount: result.jobsPersistedCount,
        contextSourceFlags: result.contextSourceFlags,
        piiAssertionPassed: result.piiAssertionPassed,
        diagnostics: result.diagnostics,
      },
    });
  } catch (error: any) {
    if (error.message && error.message.includes('ACTIVE_LOCK_HELD')) {
      return res.status(409).json({
        success: false,
        error: 'Discovery run already in progress for this candidate',
        leaseExpiresAt: new Date(Date.now() + 15 * 60 * 1000).toISOString(),
      });
    }
    return res.status(500).json({
      success: false,
      error: error.message || 'Internal server error during discovery run',
    });
  }
});

// ============================================================================
// Job Application Pipeline Endpoints (Feature 009 / AGY-158 / AGY-167)
// ============================================================================

// List tracked jobs
router.get('/jobs', requireAuth, async (req, res) => {
  const userId = (req as any).user?.uid;
  try {
    const rawJobs = await getTrackedJobs(userId);
    const stageFilter = req.query.stage as string | undefined;
    const includeArchived = req.query.includeArchived === 'true';

    let filtered = rawJobs;
    if (stageFilter && stageFilter !== 'all') {
      filtered = filtered.filter((j) => j.stage === stageFilter);
    } else if (!includeArchived && (!stageFilter || stageFilter === 'all')) {
      filtered = filtered.filter((j) => j.stage !== 'archived');
    }

    res.json({
      jobs: filtered,
      total: filtered.length,
    });
  } catch (error: any) {
    logger.error(`[GET /api/jobs] Error fetching jobs for ${userId}: ${error.message}`);
    res.status(500).json({ error: error.message });
  }
});

// Update tracked job
router.patch('/jobs/:identityHash', requireAuth, async (req, res) => {
  const userId = (req as any).user?.uid;
  const { identityHash } = req.params;

  try {
    const validatedPatch = TrackedJobApplicationPatchSchema.parse(req.body);
    const updated = await updateJobListing(userId, identityHash, validatedPatch);
    res.json(updated);
  } catch (error: any) {
    if (error.name === 'ZodError') {
      return res.status(400).json({ error: 'Validation error', details: error.errors });
    }
    if (error.message === 'Job listing not found') {
      return res.status(404).json({ error: 'Job listing not found' });
    }
    logger.error(`[PATCH /api/jobs/${identityHash}] Error: ${error.message}`);
    res.status(500).json({ error: error.message });
  }
});

// Archive tracked job
router.post('/jobs/:identityHash/archive', requireAuth, async (req, res) => {
  const userId = (req as any).user?.uid;
  const { identityHash } = req.params;

  try {
    const feedback =
      req.body && Object.keys(req.body).length > 0
        ? ArchiveFeedbackSchema.parse(req.body)
        : undefined;

    const result = await archiveJobListing(userId, identityHash, feedback);
    res.json({
      success: result.success,
      identityHash: result.identityHash,
      memoryUpdated: result.memoryUpdated ?? false,
      exclusionsAppended: result.exclusionsAppended ?? [],
    });

  } catch (error: any) {
    if (error.name === 'ZodError') {
      return res.status(400).json({ error: 'Validation error', details: error.errors });
    }
    if (error.message === 'Job listing not found') {
      return res.status(404).json({ error: 'Job listing not found' });
    }
    logger.error(`[POST /api/jobs/${identityHash}/archive] Error: ${error.message}`);
    res.status(500).json({ error: error.message });
  }
});

// ============================================================================
// Market Intelligence Routes (AGY-204 / US1 / T018)
// ============================================================================

// 1. GET /api/market-intel/briefing
router.get('/market-intel/briefing', requireAuth, async (req, res) => {
  const candidateId = (req as any).user?.uid;
  if (!candidateId) {
    return res.status(401).json({ error: 'Unauthorized' });
  }

  try {
    // 1. Fetch active market signals (limit 5)
    const signalsRef = adminDb.collection(`user_profiles/${candidateId}/market_signals`);
    let snap;
    try {
      snap = await signalsRef
        .where('status', '==', 'active')
        .orderBy('retrievedAt', 'desc')
        .limit(5)
        .get();
    } catch (queryErr) {
      snap = await signalsRef.where('status', '==', 'active').get();
    }

    const signals = snap.docs.map((d: any) => ({
      id: d.id,
      ...d.data(),
    }));

    // 2. Fetch curation telemetry for provenance counter
    const telemetrySnap = await adminDb
      .doc(`user_profiles/${candidateId}/market_telemetry/curation`)
      .get();
    const telemetry = telemetrySnap.exists ? telemetrySnap.data() : null;

    const evaluatedCount = telemetry?.evaluatedCount ?? signals.length;
    const passedGateCount = telemetry?.passedGateCount ?? signals.length;
    const lastSweepDate = telemetry?.lastSweepDate ?? signals[0]?.retrievedAt ?? null;

    const provenance = {
      lastSweepDate,
      evaluatedCount,
      passedGateCount,
      provenanceMessage: `${evaluatedCount} candidate ${evaluatedCount === 1 ? 'signal' : 'signals'} evaluated, ${passedGateCount} passed relevance gate`,
    };

    // 3. Sparse Profile Check (FR-015)
    const contextSource = new PhemeContextSource();
    const context = await contextSource.hydrate(candidateId);

    res.json({
      signals,
      provenance,
      isSparseProfile: context.isSparse,
      sparseReason: context.sparseReason,
    });
  } catch (error: any) {
    logger.error('[GET /api/market-intel/briefing] Error:', { error: error.message });
    res.status(500).json({ error: error.message });
  }
});

// 2. POST /api/market-intel/signals/:signalId/dismiss
router.post('/market-intel/signals/:signalId/dismiss', requireAuth, async (req, res) => {
  const candidateId = (req as any).user?.uid;
  const { signalId } = req.params;

  if (!candidateId) {
    return res.status(401).json({ error: 'Unauthorized' });
  }

  try {
    const signalRef = adminDb.doc(`user_profiles/${candidateId}/market_signals/${signalId}`);
    const snap = await signalRef.get();
    if (!snap.exists) {
      return res.status(404).json({ error: 'Signal not found' });
    }

    const reason = req.body?.reason || 'irrelevant';
    const notes = req.body?.notes || '';
    const nowIso = new Date().toISOString();

    await signalRef.update({
      status: 'dismissed',
      dismissalFeedback: notes ? `${reason}: ${notes}` : reason,
      dismissalReason: reason,
      dismissalNotes: notes,
      dismissedAt: nowIso,
      updatedAt: nowIso,
    });

    res.json({
      success: true,
      signalId,
      status: 'dismissed',
    });
  } catch (error: any) {
    logger.error(`[POST /api/market-intel/signals/${signalId}/dismiss] Error:`, { error: error.message });
    res.status(500).json({ error: error.message });
  }
});

// 3. POST /api/market-intel/signals/:signalId/save-to-prep
router.post('/market-intel/signals/:signalId/save-to-prep', requireAuth, async (req, res) => {
  const candidateId = (req as any).user?.uid;
  const { signalId } = req.params;

  if (!candidateId) {
    return res.status(401).json({ error: 'Unauthorized' });
  }

  try {
    const signalRef = adminDb.doc(`user_profiles/${candidateId}/market_signals/${signalId}`);
    const snap = await signalRef.get();
    if (!snap.exists) {
      return res.status(404).json({ error: 'Signal not found' });
    }

    const data = snap.data() || {};
    const savedToCompany = data.targetEntity || 'Target Company';
    const nowIso = new Date().toISOString();

    await signalRef.update({
      status: 'saved_to_prep',
      savedToPrepAt: nowIso,
      savedAt: nowIso,
      updatedAt: nowIso,
    });

    res.json({
      success: true,
      signalId,
      status: 'saved_to_prep',
      savedToCompany,
    });
  } catch (error: any) {
    logger.error(`[POST /api/market-intel/signals/${signalId}/save-to-prep] Error:`, { error: error.message });
    res.status(500).json({ error: error.message });
  }
});

// 4. POST /api/market-intel/sweep (Dual-Channel Auth: T024A / CR-HIGH-2)
router.post('/market-intel/sweep', async (req, res) => {
  let candidateId: string | undefined = req.body?.candidateId;
  const schedulerSecretHeader = req.headers['x-scheduler-secret'];

  // 1. Dual-Channel Authentication
  if (schedulerSecretHeader) {
    if (!process.env.SCHEDULER_SECRET || schedulerSecretHeader !== process.env.SCHEDULER_SECRET) {
      return res.status(401).json({ success: false, error: 'Unauthorized: Invalid scheduler secret' });
    }
  } else if (req.headers.authorization) {
    try {
      const uid = await verifyThreadOwnership(req, candidateId);
      candidateId = candidateId || uid;
    } catch {
      return res.status(401).json({ success: false, error: 'Unauthorized: Invalid ID token' });
    }
  } else {
    return res.status(401).json({ success: false, error: 'Unauthorized: Missing authentication credentials' });
  }

  const resolvedCandidateId: string =
    candidateId || (req as any).user?.uid || process.env.ADMIN_UID || 'default-candidate';
  const cadence = req.body?.cadence || 'weekly';

  try {
    const sweepResult = await runMarketPulseSweep(resolvedCandidateId, { cadence });
    res.json({
      success: sweepResult.status === 'SUCCESS',
      ...sweepResult,
    });
  } catch (error: any) {
    logger.error('[POST /api/market-intel/sweep] Error:', { error: error.message });
    res.status(500).json({ success: false, error: error.message });
  }
});

// 5. POST /api/market-intel/missions (T026 / T033)
router.post('/market-intel/missions', requireAuth, async (req, res) => {
  const prompt = req.body?.prompt || req.body?.rawPrompt;
  if (!prompt || typeof prompt !== 'string' || prompt.trim().length === 0) {
    return res.status(400).json({ error: 'A valid research prompt is required' });
  }

  const candidateId = (req as any).user.uid;
  try {
    const result = await createAndDispatchMission(candidateId, prompt.trim());
    res.status(202).json({
      missionId: result.missionId,
      status: 'queued',
      acknowledgedMessage: result.acknowledgedMessage,
    });
  } catch (error: any) {
    logger.error('[POST /api/market-intel/missions] Error:', { error: error.message });
    res.status(500).json({ error: error.message });
  }
});

// 6. GET /api/market-intel/missions/:id (T026 / T033)
router.get('/market-intel/missions/:id', requireAuth, async (req, res) => {
  const missionId = req.params.id;
  const candidateId = (req as any).user.uid;

  try {
    const missionRef = adminDb.doc(`user_profiles/${candidateId}/research_missions/${missionId}`);
    const missionSnap = await missionRef.get();

    if (!missionSnap.exists) {
      return res.status(404).json({ error: 'Research mission not found' });
    }

    const mission = { id: missionSnap.id, ...missionSnap.data() };

    // MEDIUM-7: Stale queued mission TTL recovery (auto-fail if queued > 15m)
    if ((mission as any).status === 'queued' && (mission as any).requestedAt) {
      const ageMs = Date.now() - new Date((mission as any).requestedAt).getTime();
      if (ageMs > 15 * 60 * 1000) {
        const timeoutDiagnostics = {
          reason: 'QUEUED_TIMEOUT',
          message: 'Mission timed out in queue without being processed by a worker.',
          timestamp: new Date().toISOString(),
        };
        await missionRef.update({
          status: 'failed',
          progressState: 'Failed',
          errorDiagnostics: timeoutDiagnostics,
        });
        (mission as any).status = 'failed';
        (mission as any).progressState = 'Failed';
        (mission as any).errorDiagnostics = timeoutDiagnostics;
      }
    }

    let dossier = null;

    if ((mission as any).dossierId) {
      const dossierRef = adminDb.doc(`user_profiles/${candidateId}/intelligence_dossiers/${(mission as any).dossierId}`);
      const dossierSnap = await dossierRef.get();
      if (dossierSnap.exists) {
        dossier = { id: dossierSnap.id, ...dossierSnap.data() };
      }
    }

    res.json({ mission, dossier });
  } catch (error: any) {
    logger.error(`[GET /api/market-intel/missions/${missionId}] Error:`, { error: error.message });
    res.status(500).json({ error: error.message });
  }
});

// 7. POST /api/market-intel/missions/:id/feedback (T026 / T033 / SC-006)
router.post('/market-intel/missions/:id/feedback', requireAuth, async (req, res) => {
  const missionOrDossierId = req.params.id;
  const candidateId = (req as any).user.uid;
  const { usefulnessRating, feedbackNotes, traceableActions } = req.body;

  try {
    const rawPayload = {
      dossierId: missionOrDossierId,
      candidateId,
      usefulnessRating,
      feedbackNotes: typeof feedbackNotes === 'string' ? feedbackNotes : undefined,
      traceableActions: Array.isArray(traceableActions)
        ? traceableActions.map((a: any) => ({
            actionType: a.actionType || 'other',
            description: a.description || '',
            recordedAt: a.recordedAt || new Date().toISOString(),
          }))
        : [],
      recordedAt: new Date().toISOString(),
    };

    const parseResult = DossierFeedbackTelemetrySchema.safeParse(rawPayload);
    if (!parseResult.success) {
      return res.status(400).json({
        error: 'Validation failed',
        details: parseResult.error.flatten(),
      });
    }

    const telemetryPayload = parseResult.data;
    // SC-006: Intentional write-only telemetry collection path for candidate feedback & traceable actions
    const telemetryRef = adminDb.doc(`user_profiles/${candidateId}/market_telemetry/dossier_${missionOrDossierId}`);
    await telemetryRef.set(telemetryPayload);

    res.json({ success: true, telemetry: telemetryPayload });
  } catch (error: any) {
    logger.error(`[POST /api/market-intel/missions/${missionOrDossierId}/feedback] Error:`, { error: error.message });
    res.status(500).json({ error: error.message });
  }
});

// 8. GET /api/market-intel/dossiers/:id (T033 convenience)
router.get('/market-intel/dossiers/:id', requireAuth, async (req, res) => {
  const dossierId = req.params.id;
  const candidateId = (req as any).user.uid;

  try {
    const dossierRef = adminDb.doc(`user_profiles/${candidateId}/intelligence_dossiers/${dossierId}`);
    const dossierSnap = await dossierRef.get();

    if (!dossierSnap.exists) {
      return res.status(404).json({ error: 'Intelligence dossier not found' });
    }

    res.json({ dossier: { id: dossierSnap.id, ...dossierSnap.data() } });
  } catch (error: any) {
    logger.error(`[GET /api/market-intel/dossiers/${dossierId}] Error:`, { error: error.message });
    res.status(500).json({ error: error.message });
  }
});

// 9. POST /api/market-intel/distill (AGY-204 / US3 / T041)
router.post('/market-intel/distill', requireAuth, async (req, res) => {
  const candidateId = (req as any).user?.uid;
  const { url, textExcerpt } = req.body || {};

  if (!url && !textExcerpt) {
    return res.status(400).json({ error: 'url or textExcerpt is required' });
  }

  try {
    const result = await distillContent(candidateId, { url, textExcerpt });
    res.json({
      success: true,
      insightId: result.insightId,
      title: result.title,
      takeaways: result.takeaways,
      confidence: result.confidence,
    });
  } catch (error: any) {
    if (error instanceof PaywallOrInaccessibleError || error.code === 'PAYWALLED_OR_INACCESSIBLE') {
      return res.status(422).json({
        success: false,
        code: 'PAYWALLED_OR_INACCESSIBLE',
        error: error.message || 'Unable to access content from this URL. Please copy and paste the article text directly into chat.',
      });
    }

    logger.error('[POST /api/market-intel/distill] Error:', { error: error.message });
    res.status(500).json({ error: error.message });
  }
});

export default router;
