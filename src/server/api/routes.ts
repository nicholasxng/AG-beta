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
import logger from '../lib/logger';

import jobsRoutes from './routes.jobs';
import marketIntelRoutes from './routes.market-intel';

import { phemeService } from '../agents/market-pulse/phemeService';
import { JobContextPayloadSchema, JobContextPayload } from '../../shared/types';

const router = express.Router();

router.use('/onboarding', onboardingRoutes);

router.use('/jobs', jobsRoutes);
router.use('/market-intel', marketIntelRoutes);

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



export default router;
