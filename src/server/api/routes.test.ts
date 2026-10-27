import http from 'http';
import { describe, it, expect, vi, beforeAll, afterAll, beforeEach, afterEach } from 'vitest';
import request from 'supertest';
import express from 'express';
import routes from './routes';
import { WorkflowService } from './WorkflowService';
import * as supervisorMod from '../agents/account-partner/AccountPartner';
import { phemeService } from '../agents/market-pulse/phemeService';

const { mockList, mockGenerateContent } = vi.hoisted(() => {
  return {
    mockList: vi.fn().mockResolvedValue([
      { name: 'models/gemini-1.5-pro', displayName: 'Gemini 1.5 Pro' },
      { name: 'models/gemma-2', displayName: 'Gemma 2' },
      { name: 'models/other-model', displayName: 'Other' },
    ]),
    mockGenerateContent: vi.fn().mockImplementation(async (args: any) => {
      const contentsStr = typeof args?.contents === 'string' ? args.contents : JSON.stringify(args?.contents || '');
      if (contentsStr.includes('Atlas Job Evaluation Scoring Engine')) {
        return {
          text: JSON.stringify({
            evaluations: Array.from({ length: 5 }, (_, i) => ({
              listingIndex: i,
              dimensions: {
                roleAlignment: { score: 18, rationale: 'Role match', evidenceFieldRefs: ['targetJobs.exampleRoleTitles'] },
                technicalCompetencies: { score: 18, rationale: 'Tech match', evidenceFieldRefs: ['skillsAndTools.wantsToWorkWith'] },
                locationArrangement: { score: 18, rationale: 'Location match', evidenceFieldRefs: ['location.mustHave'] },
                compensationFit: { score: 16, rationale: 'Comp match', evidenceFieldRefs: [] },
                culturalFit: { score: 15, rationale: 'Culture match', evidenceFieldRefs: ['careerMemories'] },
              },
            })),
          }),
        };
      }
      return {
        text: JSON.stringify({
          role: 'Mock Role',
          company: 'Mock Company',
          period: 'Mock Period',
          bullets: ['Mock bullet'],
          edits: [],
        }),
      };
    }),
  };
});

// Mock dependencies
vi.mock('./WorkflowService');
vi.mock('../agents/account-partner/AccountPartner', () => ({
  SupervisorWorkflow: {
    getState: vi.fn().mockResolvedValue({ values: { user_context: '' }, next: ['casualChat'] }),
    updateState: vi.fn().mockResolvedValue(undefined),
    invoke: vi.fn().mockResolvedValue({ values: { resumed: true } }),
  },
  AccountPartnerWorkflow: {
    getState: vi.fn().mockResolvedValue({ values: { user_context: '' }, next: ['casualChat'] }),
    updateState: vi.fn().mockResolvedValue(undefined),
    invoke: vi.fn().mockResolvedValue({ values: { resumed: true } }),
  },
}));
vi.mock('@google/genai', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@google/genai')>();
  return {
    ...actual,
    GoogleGenAI: class {
      models = {
        list: mockList,
        generateContent: mockGenerateContent,
      };
    },
  };
});

let app: express.Express;
let server: http.Server;

describe('Express API Routes', () => {
  beforeAll(async () => {
    app = express();
    app.use(express.json());
    app.use('/api', routes);
    await new Promise<void>((resolve) => {
      server = app.listen(0, '127.0.0.1', () => resolve());
    });
  });

  afterAll(async () => {
    if (server) {
      await new Promise<void>((resolve) => {
        server.close(() => resolve());
      });
    }
  });

  beforeEach(() => {
    vi.resetAllMocks();

    process.env.NODE_ENV = 'test';
    process.env.GEMINI_PRIMARY_MODEL = 'gemini-3.8-flash';
    process.env.GEMINI_FALLBACK_MODEL = 'gemini-3.7-flash';
    process.env.GEMINI_API_KEY = process.env.GEMINI_API_KEY || 'test-api-key';

    mockList.mockReset();
    mockList.mockResolvedValue([
      { name: 'models/gemini-1.5-pro', displayName: 'Gemini 1.5 Pro' },
      { name: 'models/gemma-2', displayName: 'Gemma 2' },
      { name: 'models/other-model', displayName: 'Other' },
    ]);

    mockGenerateContent.mockReset();
    mockGenerateContent.mockImplementation(async (args: any) => {
      const contentsStr = typeof args?.contents === 'string' ? args.contents : JSON.stringify(args?.contents || '');
      if (contentsStr.includes('Atlas Job Evaluation Scoring Engine')) {
        return {
          text: JSON.stringify({
            evaluations: Array.from({ length: 5 }, (_, i) => ({
              listingIndex: i,
              dimensions: {
                roleAlignment: { score: 18, rationale: 'Role match', evidenceFieldRefs: ['targetJobs.exampleRoleTitles'] },
                technicalCompetencies: { score: 18, rationale: 'Tech match', evidenceFieldRefs: ['skillsAndTools.wantsToWorkWith'] },
                locationArrangement: { score: 18, rationale: 'Location match', evidenceFieldRefs: ['location.mustHave'] },
                compensationFit: { score: 16, rationale: 'Comp match', evidenceFieldRefs: [] },
                culturalFit: { score: 15, rationale: 'Culture match', evidenceFieldRefs: ['careerMemories'] },
              },
            })),
          }),
        };
      }
      return {
        text: JSON.stringify({
          role: 'Mock Role',
          company: 'Mock Company',
          period: 'Mock Period',
          bullets: ['Mock bullet'],
          edits: [],
        }),
      };
    });

    vi.mocked(WorkflowService.startAssessment).mockReset();
    vi.mocked(WorkflowService.startAssessment).mockResolvedValue({
      values: { some: 'value' },
      next: [],
    } as any);

    vi.mocked(WorkflowService.resumeWorkflow).mockReset();
    vi.mocked(WorkflowService.resumeWorkflow).mockResolvedValue({
      values: { some: 'value2' },
      next: [],
    } as any);

    vi.mocked(supervisorMod.SupervisorWorkflow.getState).mockReset();
    vi.mocked(supervisorMod.SupervisorWorkflow.getState).mockResolvedValue({
      values: { user_context: '' },
      next: ['casualChat'],
    } as any);
    vi.mocked(supervisorMod.SupervisorWorkflow.invoke).mockReset();
    vi.mocked(supervisorMod.SupervisorWorkflow.invoke).mockResolvedValue({ values: { resumed: true } } as any);
    vi.mocked(supervisorMod.SupervisorWorkflow.updateState).mockReset();
    vi.mocked(supervisorMod.SupervisorWorkflow.updateState).mockResolvedValue(undefined as any);

    vi.mocked(supervisorMod.AccountPartnerWorkflow.getState).mockReset();
    vi.mocked(supervisorMod.AccountPartnerWorkflow.getState).mockResolvedValue({
      values: { user_context: '' },
      next: ['casualChat'],
    } as any);
    vi.mocked(supervisorMod.AccountPartnerWorkflow.invoke).mockReset();
    vi.mocked(supervisorMod.AccountPartnerWorkflow.invoke).mockResolvedValue({ values: { resumed: true } } as any);
    vi.mocked(supervisorMod.AccountPartnerWorkflow.updateState).mockReset();
    vi.mocked(supervisorMod.AccountPartnerWorkflow.updateState).mockResolvedValue(undefined as any);
  });

  describe('GET /api/health', () => {
    it('should return status ok', async () => {
      const res = await request(server).get('/api/health');
      expect(res.status).toBe(200);
      expect(res.body).toEqual({ status: 'ok' });
    });
  });

  describe('GET /api/models', () => {
    it('should return filtered models', async () => {
      const res = await request(server).get('/api/models');
      expect(res.status).toBe(200);
      expect(res.body.models).toHaveLength(2);
      expect(res.body.models[0].name).toBe('gemini-1.5-pro');
    });

    it('should return primary and fallback models from environment', async () => {
      const prevPrimary = process.env.GEMINI_PRIMARY_MODEL;
      const prevFallback = process.env.GEMINI_FALLBACK_MODEL;
      try {
        process.env.GEMINI_PRIMARY_MODEL = 'gemini-3.8-flash';
        process.env.GEMINI_FALLBACK_MODEL = 'gemini-3.7-flash';

        const res = await request(server).get('/api/models');
        expect(res.status).toBe(200);
        expect(res.body.primaryModel).toBe('gemini-3.8-flash');
        expect(res.body.fallbackModel).toBe('gemini-3.7-flash');
      } finally {
        process.env.GEMINI_PRIMARY_MODEL = prevPrimary || 'gemini-3.8-flash';
        process.env.GEMINI_FALLBACK_MODEL = prevFallback || 'gemini-3.7-flash';
      }
    });

    it('should expose the configured OpenCode Go provider models (FR-002 / SC-003)', async () => {
      vi.stubEnv('LLM_PROVIDER', 'opencode');
      vi.stubEnv('OPENCODE_API_KEY', 'oc-test-key');
      vi.stubEnv('OPENCODE_PRIMARY_MODEL', 'deepseek-v4.1-flash');
      vi.stubEnv('OPENCODE_FALLBACK_MODEL', 'glm-5.3-flash');
      try {
        const res = await request(server).get('/api/models');
        expect(res.status).toBe(200);
        expect(res.body.provider).toBe('opencode');
        expect(res.body.primaryModel).toBe('deepseek-v4.1-flash');
        expect(res.body.fallbackModel).toBe('glm-5.3-flash');
        // Grounding stays on Gemini regardless of the active provider (FR-005)
        expect(res.body.groundingModel).toContain('gemini');
      } finally {
        vi.unstubAllEnvs();
      }
    });

    it('should handle errors', async () => {
      mockList.mockRejectedValueOnce(new Error('Model error'));
      const res = await request(server).get('/api/models');
      expect(res.status).toBe(500);
      expect(res.body.error).toBe('Model error');
    });
  });

  describe('POST /api/workflow/start', () => {
    it('should start workflow and return state', async () => {
      vi.mocked(WorkflowService.startAssessment).mockResolvedValueOnce({ values: { some: 'value' }, next: [] } as any);
      const res = await request(server).post('/api/workflow/start').send({ background: 'B', jobs: [], thread_id: 't1' });
      expect(res.status).toBe(200);
      expect(res.body).toEqual({ some: 'value' });
    });

    it('should stream if query.stream is true', async () => {
      vi.mocked(WorkflowService.startAssessment).mockImplementationOnce(async ({ onChunk }: any) => {
        onChunk('chunk data');
        return { values: { some: 'value' }, next: [] } as any;
      });
      const res = await request(server).post('/api/workflow/start?stream=true').send({ thread_id: 't1' });
      expect(res.status).toBe(200);
      expect(res.headers['content-type']).toContain('text/event-stream');
      expect(res.text).toContain('chunk data');
      expect(res.text).toContain('done');
    });

    it('should handle errors', async () => {
      vi.mocked(WorkflowService.startAssessment).mockRejectedValueOnce(new Error('WF error'));
      const res = await request(server).post('/api/workflow/start').send({ thread_id: 't1' });
      expect(res.status).toBe(500);
      expect(res.body.error).toBe('WF error');
    });

    it('should handle stream errors', async () => {
      vi.mocked(WorkflowService.startAssessment).mockImplementationOnce(async () => {
        throw new Error('Stream Error');
      });
      const res = await request(server).post('/api/workflow/start?stream=true').send({ thread_id: 't1' });
      expect(res.headers['content-type']).toContain('text/event-stream');
      expect(res.text).toContain('error');
      expect(res.text).toContain('Stream Error');
    });
  });

  describe('POST /api/workflow/resume', () => {
    it('should resume workflow and return state', async () => {
      vi.mocked(WorkflowService.resumeWorkflow).mockResolvedValueOnce({ values: { some: 'value2' }, next: [] } as any);
      const res = await request(server).post('/api/workflow/resume').send({ thread_id: 't1', stateUpdates: {} });
      expect(res.status).toBe(200);
      expect(res.body).toEqual({ some: 'value2' });
    });

    it('should stream if query.stream is true', async () => {
      vi.mocked(WorkflowService.resumeWorkflow).mockImplementationOnce(async ({ onChunk }: any) => {
        onChunk('chunk data resume');
        return { values: { some: 'value' }, next: [] } as any;
      });
      const res = await request(server).post('/api/workflow/resume?stream=true').send({ thread_id: 't1' });
      expect(res.status).toBe(200);
      expect(res.headers['content-type']).toContain('text/event-stream');
      expect(res.text).toContain('chunk data resume');
      expect(res.text).toContain('done');
    });

    it('should handle errors', async () => {
      vi.mocked(WorkflowService.resumeWorkflow).mockRejectedValueOnce(new Error('WF resume error'));
      const res = await request(server).post('/api/workflow/resume').send({ thread_id: 't1' });
      expect(res.status).toBe(500);
      expect(res.body.error).toBe('WF resume error');
    });

    it('should handle stream errors', async () => {
      vi.mocked(WorkflowService.resumeWorkflow).mockImplementationOnce(async () => {
        throw new Error('Stream Resume Error');
      });
      const res = await request(server).post('/api/workflow/resume?stream=true').send({ thread_id: 't1' });
      expect(res.headers['content-type']).toContain('text/event-stream');
      expect(res.text).toContain('error');
      expect(res.text).toContain('Stream Resume Error');
    });
  });

  describe('POST /api/tailor/resume', () => {
    it('should require originalResume and jobTitle', async () => {
      const res = await request(server).post('/api/tailor/resume').send({});
      expect(res.status).toBe(400);
      expect(res.body.error).toBe('originalResume and jobTitle are required');
    });

    it('should return tailored resume', async () => {
      const res = await request(server)
        .post('/api/tailor/resume')
        .send({ originalResume: { role: 'R', company: 'C', period: 'P', bullets: [] }, jobTitle: 'J' });
      expect(res.status).toBe(200);
      expect(res.body.role).toBe('Mock Role');
    });

    it('should handle errors', async () => {
      mockGenerateContent.mockRejectedValueOnce(new Error('Tailor error'));
      const res = await request(server)
        .post('/api/tailor/resume')
        .send({ originalResume: { role: 'R', company: 'C', period: 'P', bullets: [] }, jobTitle: 'J' });
      expect(res.status).toBe(500);
      expect(res.body.error).toBe('Tailor error');
    });
  });

  describe('POST /api/chat/partner', () => {
    it('should require messages array', async () => {
      const res = await request(server).post('/api/chat/partner').send({});
      expect(res.status).toBe(400);
      expect(res.body.error).toBe('messages array is required');
    });

    it('should return chat response', async () => {
      mockGenerateContent.mockResolvedValueOnce({ text: 'mock reply' });
      const res = await request(server)
        .post('/api/chat/partner')
        .send({ messages: [{ sender: 'user', text: 'hi' }] });
      expect(res.status).toBe(200);
      expect(res.body.reply).toBe('mock reply');
    });

    it('should handle errors', async () => {
      mockGenerateContent.mockRejectedValueOnce(new Error('Chat error'));
      const res = await request(server)
        .post('/api/chat/partner')
        .send({ messages: [{ sender: 'user', text: 'hi' }] });
      expect(res.status).toBe(500);
      expect(res.body.error).toBe('Chat error');
    });
  });

  describe('POST /api/chat (US3 / T018)', () => {
    it('returns 400 when thread_id or message is missing', async () => {
      const res1 = await request(server).post('/api/chat').send({ message: 'hi' });
      expect(res1.status).toBe(400);
      expect(res1.body.error).toContain('thread_id and message are required');

      const res2 = await request(server).post('/api/chat').send({ thread_id: 't123' });
      expect(res2.status).toBe(400);
      expect(res2.body.error).toContain('thread_id and message are required');
    });

    it('returns 400 when jobContext fails Zod schema validation', async () => {
      const res = await request(server).post('/api/chat').send({
        thread_id: 't123',
        message: 'Tell me about this role',
        jobContext: {
          foo: 'bar',
        },
      });
      expect(res.status).toBe(400);
      expect(res.body.error).toContain('Invalid jobContext payload');
      expect(res.body.details).toBeDefined();
    });

    it('passes validated job_context into SupervisorWorkflow.invoke when valid jobContext provided', async () => {
      const jobContext = {
        identityHash: 'temporal-123',
        title: 'Principal Distributed Systems Engineer',
        company: 'Temporal',
        location: 'Seattle, WA',
        salaryBand: '$250,000 - $300,000',
        compositeScore: 92,
        keyRequirements: ['Raft consensus', 'Go/Rust systems'],
        backgroundFit: {
          strengths: ['10+ yrs distributed systems'],
          gaps: ['No prior Temporal SDK internals'],
        },
      };

      const res = await request(server).post('/api/chat').send({
        thread_id: 't123',
        message: 'How should I position myself for this role?',
        jobContext,
      });

      expect(res.status).toBe(200);
      expect(supervisorMod.SupervisorWorkflow.invoke).toHaveBeenCalledWith(
        expect.objectContaining({
          mode: 'chat',
          job_context: jobContext,
          messages: expect.arrayContaining([
            expect.objectContaining({
              content: 'How should I position myself for this role?',
            }),
          ]),
        }),
        { configurable: { thread_id: 't123' } },
      );
    });

    it('invokes SupervisorWorkflow with job_context undefined when no jobContext is sent', async () => {
      const res = await request(server).post('/api/chat').send({
        thread_id: 't123',
        message: 'Hello Atlas!',
      });

      expect(res.status).toBe(200);
      expect(supervisorMod.SupervisorWorkflow.invoke).toHaveBeenCalledWith(
        expect.objectContaining({
          mode: 'chat',
          job_context: undefined,
          messages: expect.arrayContaining([
            expect.objectContaining({
              content: 'Hello Atlas!',
            }),
          ]),
        }),
        { configurable: { thread_id: 't123' } },
      );
    });

    it('passes job_context null into SupervisorWorkflow.invoke when jobContext: null is passed to clear context (m1)', async () => {
      const res = await request(server).post('/api/chat').send({
        thread_id: 't123',
        message: 'Back to general career questions',
        jobContext: null,
      });

      expect(res.status).toBe(200);
      expect(supervisorMod.SupervisorWorkflow.invoke).toHaveBeenCalledWith(
        expect.objectContaining({
          mode: 'chat',
          job_context: null,
          messages: expect.arrayContaining([
            expect.objectContaining({
              content: 'Back to general career questions',
            }),
          ]),
        }),
        { configurable: { thread_id: 't123' } },
      );
    });

    it('returns 401 when verifyThreadOwnership throws UNAUTHORIZED (M5)', async () => {
      const authMod = await import('./auth');
      const spy = vi.spyOn(authMod, 'verifyThreadOwnership').mockRejectedValueOnce(new Error('UNAUTHORIZED'));

      const res = await request(server).post('/api/chat').send({
        thread_id: 't123',
        message: 'Unauthorized check',
      });

      expect(res.status).toBe(401);
      expect(res.body.error).toBe('Unauthorized');
      spy.mockRestore();
    });

    it('returns 403 when verifyThreadOwnership throws FORBIDDEN (M5)', async () => {
      const authMod = await import('./auth');
      const spy = vi.spyOn(authMod, 'verifyThreadOwnership').mockRejectedValueOnce(new Error('FORBIDDEN'));

      const res = await request(server).post('/api/chat').send({
        thread_id: 't123',
        message: 'Forbidden check',
      });

      expect(res.status).toBe(403);
      expect(res.body.error).toBe('Forbidden');
      spy.mockRestore();
    });

    it('forwards research query directly to graph without controller regex interception (T031 / US2)', async () => {
      const res = await request(server).post('/api/chat').send({
        thread_id: 't123',
        message: 'Can you research FinOps standards at Stripe?',
      });

      expect(res.status).toBe(200);
      expect(supervisorMod.SupervisorWorkflow.invoke).toHaveBeenCalledWith(
        expect.objectContaining({
          mode: 'chat',
          messages: expect.arrayContaining([
            expect.objectContaining({
              content: 'Can you research FinOps standards at Stripe?',
            }),
          ]),
        }),
        { configurable: { thread_id: 't123' } },
      );
    });

    it('forwards URL content query directly to graph without controller regex interception (T042 / US3)', async () => {
      const res = await request(server).post('/api/chat').send({
        thread_id: 't123',
        message: 'What do you think of this article? https://stripe.com/blog/infrastructure',
      });

      expect(res.status).toBe(200);
      expect(supervisorMod.SupervisorWorkflow.invoke).toHaveBeenCalledWith(
        expect.objectContaining({
          mode: 'chat',
          messages: expect.arrayContaining([
            expect.objectContaining({
              content: 'What do you think of this article? https://stripe.com/blog/infrastructure',
            }),
          ]),
        }),
        { configurable: { thread_id: 't123' } },
      );
    });
  });

  describe('POST /api/chat/resume', () => {
    it('should inject approve payload and resume graph', async () => {
      const res = await request(server).post('/api/chat/resume').send({
        thread_id: 't123',
        action: 'approve',
        payload: 'looks good',
      });

      expect(res.status).toBe(200);
      expect(res.body.resumed).toBe(true);
      expect(supervisorMod.SupervisorWorkflow.updateState).toHaveBeenCalledWith(
        { configurable: { thread_id: 't123' } },
        { human_feedback: { action: 'approve', payload: 'looks good' } },
      );
      expect(supervisorMod.SupervisorWorkflow.invoke).toHaveBeenCalledWith(null, {
        configurable: { thread_id: 't123' },
      });
    });

    it('should inject modify payload with overrides and resume', async () => {
      const res = await request(server).post('/api/chat/resume').send({
        thread_id: 't456',
        action: 'modify',
        payload: 'change something',
      });

      expect(res.status).toBe(200);
      expect(res.body.resumed).toBe(true);
      // For modify, updateState should receive user_context prepended with the payload
      expect(supervisorMod.SupervisorWorkflow.updateState).toHaveBeenCalledWith(
        { configurable: { thread_id: 't456' } },
        expect.objectContaining({
          human_feedback: { action: 'modify', payload: 'change something' },
          user_context: expect.stringContaining('[Modification request: change something]'),
        }),
      );
    });

    it('should reject invalid state shapes (e.g., missing action or unsupported type)', async () => {
      const res1 = await request(server).post('/api/chat/resume').send({ thread_id: 't123' });
      expect(res1.status).toBe(400);
      expect(res1.body.error).toBe('thread_id and action are required');

      const res2 = await request(server).post('/api/chat/resume').send({ thread_id: 't123', action: 'invalid' });
      expect(res2.status).toBe(400);
      expect(res2.body.error).toBe('Invalid action');

      expect(supervisorMod.SupervisorWorkflow.updateState).not.toHaveBeenCalled();
    });

    it('should handle errors gracefully', async () => {
      vi.mocked(supervisorMod.SupervisorWorkflow.updateState).mockRejectedValueOnce(new Error('State Error'));
      const res = await request(server).post('/api/chat/resume').send({
        thread_id: 't123',
        action: 'approve',
      });
      expect(res.status).toBe(500);
      expect(res.body.error).toBe('State Error');
    });
  });

  describe('POST /api/jobs/discover (T017 / US1 / AGY-145)', () => {
    const candidateId = 'test-discover-cand-123';

    it('returns 200 with executionRecord on successful discovery run', async () => {
      const res = await request(server)
        .post('/api/jobs/discover')
        .send({ candidateId, forceRun: true });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.executionRecord).toBeDefined();
      expect(res.body.executionRecord.status).toBe('SUCCESS');
      expect(res.body.executionRecord.jobsPersistedCount).toBeGreaterThan(0);
    });

    it('authenticates with valid X-Scheduler-Secret header for target candidate', async () => {
      process.env.SCHEDULER_SECRET = 'super-secret-scheduler-key';

      const res = await request(server)
        .post('/api/jobs/discover')
        .set('x-scheduler-secret', 'super-secret-scheduler-key')
        .send({ candidateId: 'admin-user-test', forceRun: true });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.executionRecord.status).toBe('SUCCESS');

      delete process.env.SCHEDULER_SECRET;
    });

    it('triggers multi-candidate sweep when candidateId is omitted (AGY-184 / T072)', async () => {
      process.env.SCHEDULER_SECRET = 'super-secret-scheduler-key';
      const cand1 = 'sweep-cand-route-1';
      const cand2 = 'sweep-cand-route-2';

      const { adminDb } = await import('./lib/firestore-admin');
      await adminDb.doc(`user_profiles/${cand1}`).set({
        uid: cand1,
        searchBrief: { targetJobs: { exampleRoleTitles: [{ text: 'Staff Engineer' }] } },
      });
      await adminDb.doc(`user_profiles/${cand2}`).set({
        uid: cand2,
        searchBrief: { targetJobs: { exampleRoleTitles: [{ text: 'Lead Engineer' }] } },
      });

      const runnerMod = await import('../agents/job-finder/jobFinderRunner');
      const runSpy = vi.spyOn(runnerMod, 'runJobDiscovery').mockImplementation(async (uid) => ({
        candidateId: uid,
        status: 'SUCCESS',
        jobsDiscoveredCount: 1,
        jobsQualifyingCount: 1,
        jobsPersistedCount: 1,
        persistedListings: [],
        sourcesQueried: ['mock'],
        date: '2026-09-07',
      }));

      const res = await request(server)
        .post('/api/jobs/discover')
        .set('x-scheduler-secret', 'super-secret-scheduler-key')
        .send({ forceRun: true });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.mode).toBe('SWEEP');
      expect(res.body.sweptCount).toBeGreaterThanOrEqual(2);
      expect(res.body.results).toBeInstanceOf(Array);

      const cand1Result = res.body.results.find((r: any) => r.candidateId === cand1);
      const cand2Result = res.body.results.find((r: any) => r.candidateId === cand2);
      expect(cand1Result).toBeDefined();
      expect(cand1Result.status).toBe('SUCCESS');
      expect(cand2Result).toBeDefined();
      expect(cand2Result.status).toBe('SUCCESS');

      runSpy.mockRestore();
      delete process.env.SCHEDULER_SECRET;
    }, 20000);

    it('isolates errors during sweep when an individual candidate discovery fails', async () => {
      process.env.SCHEDULER_SECRET = 'super-secret-scheduler-key';
      const candGood = 'sweep-cand-good';
      const candBad = 'sweep-cand-bad';

      const { adminDb } = await import('./lib/firestore-admin');
      await adminDb.doc(`user_profiles/${candGood}`).set({
        uid: candGood,
        searchBrief: { targetJobs: { exampleRoleTitles: [{ text: 'Software Engineer' }] } },
      });
      await adminDb.doc(`user_profiles/${candBad}`).set({
        uid: candBad,
        searchBrief: { targetJobs: { exampleRoleTitles: [{ text: 'Crash Engineer' }] } },
      });

      const runnerMod = await import('../agents/job-finder/jobFinderRunner');
      const originalRun = runnerMod.runJobDiscovery;
      const runSpy = vi.spyOn(runnerMod, 'runJobDiscovery').mockImplementation(async (uid, opts) => {
        if (uid === candBad) {
          throw new Error('Simulated runner crash for candidate');
        }
        return originalRun(uid, opts);
      });

      const res = await request(server)
        .post('/api/jobs/discover')
        .set('x-scheduler-secret', 'super-secret-scheduler-key')
        .send({ forceRun: true });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.mode).toBe('SWEEP');

      const badResult = res.body.results.find((r: any) => r.candidateId === candBad);
      const goodResult = res.body.results.find((r: any) => r.candidateId === candGood);
      expect(badResult).toBeDefined();
      expect(badResult.status).toBe('FAILED');
      expect(badResult.error).toContain('Simulated runner crash');
      expect(goodResult).toBeDefined();
      expect(goodResult.status).toBe('SUCCESS');

      runSpy.mockRestore();
      delete process.env.SCHEDULER_SECRET;
    }, 20000);

    it('rejects with 401 Unauthorized when invalid X-Scheduler-Secret is provided', async () => {
      process.env.SCHEDULER_SECRET = 'correct-secret';

      const res = await request(server)
        .post('/api/jobs/discover')
        .set('x-scheduler-secret', 'wrong-secret')
        .send({});

      expect(res.status).toBe(401);
      expect(res.body.success).toBe(false);
      expect(res.body.error).toContain('Invalid scheduler secret');

      delete process.env.SCHEDULER_SECRET;
    });
  });
});
