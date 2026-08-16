import express, { Response } from 'express';
import crypto from 'crypto';
import { GoogleGenAI } from '@google/genai';
import { readJobOpportunities } from '../lib/sheets.ts';
import { readGoogleDoc, createGoogleDoc } from '../lib/docs.ts';
import { HumanMessage } from '@langchain/core/messages';
import { WorkflowService } from './WorkflowService.ts';
import { SupervisorWorkflow } from '../agents/account-partner/AccountPartner.ts';
import { withSSE } from '../lib/sse.ts';
import onboardingRoutes from './onboarding.ts';
import { runBackgroundJobs } from './cron.ts';
import { sessionEventEmitter } from './events.ts';
import { MemoryService } from './memoryService.ts';
import { verifyThreadOwnership } from './onboarding.ts';

const router = express.Router();

router.use('/onboarding', onboardingRoutes);

// Health check
router.get('/health', (req, res) => {
  res.json({ status: 'ok' });
});

// Trigger background jobs via Cloud Scheduler
router.post('/cron/trigger', async (req, res) => {
  const authHeader = req.headers.authorization;
  // If CRON_SECRET is not set in the environment, default to denying all to be safe.
  if (!process.env.CRON_SECRET || authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
    return res.status(401).json({ error: 'Unauthorized' });
  }

  try {
    // We must await this so Cloud Run doesn't sleep the container mid-execution
    await runBackgroundJobs();
    res.json({ status: 'ok' });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// Read Google Doc
router.post('/docs/read', async (req, res) => {
  const { documentId, accessToken } = req.body;
  if (!documentId || !accessToken) {
    return res.status(400).json({ error: 'documentId and accessToken are required' });
  }

  try {
    const text = await readGoogleDoc(documentId, accessToken);
    res.json({ text });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// Create Google Doc
router.post('/docs/create', async (req, res) => {
  const { title, content, accessToken } = req.body;
  if (!title || !content || !accessToken) {
    return res.status(400).json({ error: 'title, content, and accessToken are required' });
  }

  try {
    const documentId = await createGoogleDoc(title, content, accessToken);
    res.json({ documentId });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// Read Google Sheets
router.get('/models', async (req, res) => {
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

router.post('/sheets/jobs', async (req, res) => {
  const { sheetId, accessToken } = req.body;
  if (!sheetId || !accessToken) {
    return res.status(400).json({ error: 'sheetId and accessToken are required' });
  }

  try {
    const jobs = await readJobOpportunities(sheetId, accessToken);
    res.json({ jobs });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// Run Workflow Step: Start Assessment (Recruiter)
router.post('/workflow/start', async (req, res) => {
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
router.post('/workflow/resume', async (req, res) => {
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
router.post('/tailor/resume', async (req, res) => {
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
${originalResume.bullets.map((b: string) => '- ' + b).join('\\n')}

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
router.post('/chat/partner', async (req, res) => {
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

  router.get('/test/db/:collection/:doc/:subcollection', async (req, res) => {
    const { collection, doc, subcollection } = req.params;
    const adminDb = (await import('./lib/firestore-admin.ts')).adminDb;
    const snapshot = await adminDb.collection(collection).doc(doc).collection(subcollection).get();
    res.json({ empty: snapshot.empty, count: snapshot.docs?.length || 0 });
  });
}

// Start Supervisor Workflow
router.post('/chat', async (req, res) => {
  const { thread_id, message } = req.body;
  if (!thread_id || !message) {
    return res.status(400).json({ error: 'thread_id and message are required' });
  }

  try {
    await verifyThreadOwnership(req, thread_id);
    const config = { configurable: { thread_id } };

    // Fetch long-term memory context
    let memoryContext = '';
    try {
      memoryContext = await MemoryService.search(thread_id, message);
    } catch (err: any) {
      console.warn('[Supervisor] Failed to fetch memory context', err.message);
    }

    // Start or resume with the user's message.
    let state = await SupervisorWorkflow.invoke(
      {
        mode: 'chat',
        messages: [new HumanMessage({ content: message, id: crypto.randomUUID() })],
        user_context: memoryContext,
      },
      config,
    );

    // Auto-resume if parked before casualChat (and not parked at HumanReview)
    const snapshot = await SupervisorWorkflow.getState(config);
    if (snapshot?.next?.includes('casualChat')) {
      state = await SupervisorWorkflow.invoke(null, config);
    }

    // Emit session_ended for extraction
    const lastAiMsg = state.messages?.filter((m: any) => m.role === 'assistant' || m._getType?.() === 'ai').pop();
    const lastUserMsg = state.messages?.filter((m: any) => m.role === 'user' || m._getType?.() === 'human').pop();
    if (lastUserMsg && lastUserMsg.content) {
      const textStr = lastUserMsg.content.toString();
      if (!textStr.startsWith('(System Note:')) {
        sessionEventEmitter.emit('session_ended', {
          userId: thread_id,
          messageId: lastUserMsg.id || crypto.createHash('md5').update(textStr).digest('hex'),
          text: textStr,
          replyText: lastAiMsg?.content?.toString()
        });
      }
    }

    res.json({ success: true, ...state });
  } catch (error: any) {
    console.error('Chat Error:', error);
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
    const lastAiMsg = state.messages?.filter((m: any) => m.role === 'assistant' || m._getType?.() === 'ai').pop();
    const lastUserMsg = state.messages?.filter((m: any) => m.role === 'user' || m._getType?.() === 'human').pop();
    if (lastUserMsg && lastUserMsg.content) {
      const textStr = lastUserMsg.content.toString();
      if (!textStr.startsWith('(System Note:')) {
        sessionEventEmitter.emit('session_ended', {
          userId: thread_id,
          messageId: lastUserMsg.id || crypto.createHash('md5').update(textStr).digest('hex'),
          text: textStr,
          replyText: lastAiMsg?.content?.toString()
        });
      }
    }

    res.json({ resumed: true, ...state });
  } catch (error: any) {
    console.error('Resume Error:', error);
    res.status(500).json({ error: error.message });
  }
});

export default router;
