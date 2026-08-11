import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import request from 'supertest';
import express from 'express';
import routes from './routes.ts';
import { readGoogleDoc, createGoogleDoc } from '../lib/docs.ts';
import { readJobOpportunities } from '../lib/sheets.ts';
import { WorkflowService } from './WorkflowService.ts';
import * as supervisorMod from '../agents/account-partner/AccountPartner.ts';
import { runBackgroundJobs } from './cron.ts';

const { mockList, mockGenerateContent } = vi.hoisted(() => {
  return {
    mockList: vi.fn().mockResolvedValue([
      { name: 'models/gemini-1.5-pro', displayName: 'Gemini 1.5 Pro' },
      { name: 'models/gemma-2', displayName: 'Gemma 2' },
      { name: 'models/other-model', displayName: 'Other' },
    ]),
    mockGenerateContent: vi.fn().mockResolvedValue({
      text: JSON.stringify({
        role: 'Mock Role',
        company: 'Mock Company',
        period: 'Mock Period',
        bullets: ['Mock bullet'],
        edits: [],
      }),
    }),
  };
});

// Mock dependencies
vi.mock('../lib/docs.ts');
vi.mock('../lib/sheets.ts');
vi.mock('./WorkflowService.ts');
vi.mock('./cron.ts');
vi.mock('../agents/account-partner/AccountPartner.ts', () => ({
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

const app = express();
app.use(express.json());
app.use('/api', routes);

describe('Express API Routes', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    // Re-initialize mocks that need default return values after clearAllMocks resets them
    vi.mocked(supervisorMod.SupervisorWorkflow.getState).mockResolvedValue({ values: { user_context: '' }, next: ['casualChat'] } as any);
    vi.mocked(supervisorMod.SupervisorWorkflow.invoke).mockResolvedValue({ values: { resumed: true } } as any);
    vi.mocked(supervisorMod.SupervisorWorkflow.updateState).mockResolvedValue(undefined as any);
  });

  describe('GET /api/health', () => {
    it('should return status ok', async () => {
      const res = await request(app).get('/api/health');
      expect(res.status).toBe(200);
      expect(res.body).toEqual({ status: 'ok' });
    });
  });

  // Tests: Verifies the Cloud Scheduler background jobs trigger logic.
  describe('POST /api/cron/trigger', () => {
    const ORIGINAL_CRON_SECRET = process.env.CRON_SECRET;

    beforeEach(() => {
      process.env.CRON_SECRET = 'test-secret';
    });

    afterEach(() => {
      if (ORIGINAL_CRON_SECRET === undefined) {
        delete process.env.CRON_SECRET;
      } else {
        process.env.CRON_SECRET = ORIGINAL_CRON_SECRET;
      }
      vi.clearAllMocks();
    });

    it('should return 401 if CRON_SECRET is not set in environment', async () => {
      delete process.env.CRON_SECRET;
      const res = await request(app)
        .post('/api/cron/trigger')
        .set('Authorization', 'Bearer test-secret');
      expect(res.status).toBe(401);
      expect(res.body.error).toBe('Unauthorized');
      expect(runBackgroundJobs).not.toHaveBeenCalled();
    });

    it('should return 401 if Authorization header is missing', async () => {
      const res = await request(app).post('/api/cron/trigger');
      expect(res.status).toBe(401);
      expect(res.body.error).toBe('Unauthorized');
      expect(runBackgroundJobs).not.toHaveBeenCalled();
    });

    it('should return 401 if Authorization header does not match CRON_SECRET', async () => {
      const res = await request(app)
        .post('/api/cron/trigger')
        .set('Authorization', 'Bearer wrong-secret');
      expect(res.status).toBe(401);
      expect(res.body.error).toBe('Unauthorized');
      expect(runBackgroundJobs).not.toHaveBeenCalled();
    });

    it('should return 200 and call runBackgroundJobs if Authorization header matches', async () => {
      vi.mocked(runBackgroundJobs).mockResolvedValueOnce(undefined);
      const res = await request(app)
        .post('/api/cron/trigger')
        .set('Authorization', 'Bearer test-secret');
      expect(res.status).toBe(200);
      expect(res.body.status).toBe('ok');
      expect(runBackgroundJobs).toHaveBeenCalled();
    });

    it('should return 500 if runBackgroundJobs throws an error', async () => {
      vi.mocked(runBackgroundJobs).mockRejectedValueOnce(new Error('Cron task failed'));
      const res = await request(app)
        .post('/api/cron/trigger')
        .set('Authorization', 'Bearer test-secret');
      expect(res.status).toBe(500);
      expect(res.body.error).toBe('Cron task failed');
    });
  });

  describe('POST /api/docs/read', () => {
    it('should require documentId and accessToken', async () => {
      const res = await request(app).post('/api/docs/read').send({});
      expect(res.status).toBe(400);
      expect(res.body.error).toBe('documentId and accessToken are required');
    });

    it('should return text from google docs', async () => {
      vi.mocked(readGoogleDoc).mockResolvedValueOnce('mock doc text');
      const res = await request(app).post('/api/docs/read').send({ documentId: 'doc1', accessToken: 'token1' });
      expect(res.status).toBe(200);
      expect(res.body).toEqual({ text: 'mock doc text' });
    });

    it('should handle errors', async () => {
      vi.mocked(readGoogleDoc).mockRejectedValueOnce(new Error('Doc error'));
      const res = await request(app).post('/api/docs/read').send({ documentId: 'doc1', accessToken: 'token1' });
      expect(res.status).toBe(500);
      expect(res.body.error).toBe('Doc error');
    });
  });

  describe('POST /api/docs/create', () => {
    it('should require title, content, and accessToken', async () => {
      const res = await request(app).post('/api/docs/create').send({});
      expect(res.status).toBe(400);
      expect(res.body.error).toBe('title, content, and accessToken are required');
    });

    it('should create doc and return documentId', async () => {
      vi.mocked(createGoogleDoc).mockResolvedValueOnce('new-doc-id');
      const res = await request(app).post('/api/docs/create').send({ title: 'T', content: 'C', accessToken: 'A' });
      expect(res.status).toBe(200);
      expect(res.body).toEqual({ documentId: 'new-doc-id' });
    });

    it('should handle errors', async () => {
      vi.mocked(createGoogleDoc).mockRejectedValueOnce(new Error('Create error'));
      const res = await request(app).post('/api/docs/create').send({ title: 'T', content: 'C', accessToken: 'A' });
      expect(res.status).toBe(500);
      expect(res.body.error).toBe('Create error');
    });
  });

  describe('GET /api/models', () => {
    it('should return filtered models', async () => {
      const res = await request(app).get('/api/models');
      expect(res.status).toBe(200);
      expect(res.body.models).toHaveLength(2);
      expect(res.body.models[0].name).toBe('gemini-1.5-pro');
    });

    it('should return primary and fallback models from environment', async () => {
      process.env.GEMINI_PRIMARY_MODEL = 'gemini-3.5-flash';
      process.env.GEMINI_FALLBACK_MODEL = 'gemini-2.5-flash';

      const res = await request(app).get('/api/models');
      expect(res.status).toBe(200);
      expect(res.body.primaryModel).toBe('gemini-3.5-flash');
      expect(res.body.fallbackModel).toBe('gemini-2.5-flash');

      delete process.env.GEMINI_PRIMARY_MODEL;
      delete process.env.GEMINI_FALLBACK_MODEL;
    });

    it('should handle errors', async () => {
      mockList.mockRejectedValueOnce(new Error('Model error'));
      const res = await request(app).get('/api/models');
      expect(res.status).toBe(500);
      expect(res.body.error).toBe('Model error');
    });
  });

  describe('POST /api/sheets/jobs', () => {
    it('should require sheetId and accessToken', async () => {
      const res = await request(app).post('/api/sheets/jobs').send({});
      expect(res.status).toBe(400);
      expect(res.body.error).toBe('sheetId and accessToken are required');
    });

    it('should return jobs', async () => {
      vi.mocked(readJobOpportunities).mockResolvedValueOnce([]);
      const res = await request(app).post('/api/sheets/jobs').send({ sheetId: 'S', accessToken: 'A' });
      expect(res.status).toBe(200);
      expect(res.body).toEqual({ jobs: [] });
    });

    it('should handle errors', async () => {
      vi.mocked(readJobOpportunities).mockRejectedValueOnce(new Error('Sheet error'));
      const res = await request(app).post('/api/sheets/jobs').send({ sheetId: 'S', accessToken: 'A' });
      expect(res.status).toBe(500);
      expect(res.body.error).toBe('Sheet error');
    });
  });

  describe('POST /api/workflow/start', () => {
    it('should start workflow and return state', async () => {
      vi.mocked(WorkflowService.startAssessment).mockResolvedValueOnce({ values: { some: 'value' }, next: [] } as any);
      const res = await request(app).post('/api/workflow/start').send({ background: 'B', jobs: [], thread_id: 't1' });
      expect(res.status).toBe(200);
      expect(res.body).toEqual({ some: 'value' });
    });

    it('should stream if query.stream is true', async () => {
      vi.mocked(WorkflowService.startAssessment).mockImplementationOnce(async ({ onChunk }: any) => {
        onChunk('chunk data');
        return { values: { some: 'value' }, next: [] } as any;
      });
      const res = await request(app).post('/api/workflow/start?stream=true').send({ thread_id: 't1' });
      expect(res.status).toBe(200);
      expect(res.headers['content-type']).toContain('text/event-stream');
      expect(res.text).toContain('chunk data');
      expect(res.text).toContain('done');
    });

    it('should handle errors', async () => {
      vi.mocked(WorkflowService.startAssessment).mockRejectedValueOnce(new Error('WF error'));
      const res = await request(app).post('/api/workflow/start').send({ thread_id: 't1' });
      expect(res.status).toBe(500);
      expect(res.body.error).toBe('WF error');
    });

    it('should handle stream errors', async () => {
      vi.mocked(WorkflowService.startAssessment).mockImplementationOnce(async () => {
        throw new Error('Stream Error');
      });
      const res = await request(app).post('/api/workflow/start?stream=true').send({ thread_id: 't1' });
      expect(res.headers['content-type']).toContain('text/event-stream');
      expect(res.text).toContain('error');
      expect(res.text).toContain('Stream Error');
    });
  });

  describe('POST /api/workflow/resume', () => {
    it('should resume workflow and return state', async () => {
      vi.mocked(WorkflowService.resumeWorkflow).mockResolvedValueOnce({ values: { some: 'value2' }, next: [] } as any);
      const res = await request(app).post('/api/workflow/resume').send({ thread_id: 't1', stateUpdates: {} });
      expect(res.status).toBe(200);
      expect(res.body).toEqual({ some: 'value2' });
    });

    it('should stream if query.stream is true', async () => {
      vi.mocked(WorkflowService.resumeWorkflow).mockImplementationOnce(async ({ onChunk }: any) => {
        onChunk('chunk data resume');
        return { values: { some: 'value' }, next: [] } as any;
      });
      const res = await request(app).post('/api/workflow/resume?stream=true').send({ thread_id: 't1' });
      expect(res.status).toBe(200);
      expect(res.headers['content-type']).toContain('text/event-stream');
      expect(res.text).toContain('chunk data resume');
      expect(res.text).toContain('done');
    });

    it('should handle errors', async () => {
      vi.mocked(WorkflowService.resumeWorkflow).mockRejectedValueOnce(new Error('WF resume error'));
      const res = await request(app).post('/api/workflow/resume').send({ thread_id: 't1' });
      expect(res.status).toBe(500);
      expect(res.body.error).toBe('WF resume error');
    });

    it('should handle stream errors', async () => {
      vi.mocked(WorkflowService.resumeWorkflow).mockImplementationOnce(async () => {
        throw new Error('Stream Resume Error');
      });
      const res = await request(app).post('/api/workflow/resume?stream=true').send({ thread_id: 't1' });
      expect(res.headers['content-type']).toContain('text/event-stream');
      expect(res.text).toContain('error');
      expect(res.text).toContain('Stream Resume Error');
    });
  });

  describe('POST /api/tailor/resume', () => {
    it('should require originalResume and jobTitle', async () => {
      const res = await request(app).post('/api/tailor/resume').send({});
      expect(res.status).toBe(400);
      expect(res.body.error).toBe('originalResume and jobTitle are required');
    });

    it('should return tailored resume', async () => {
      const res = await request(app)
        .post('/api/tailor/resume')
        .send({ originalResume: { role: 'R', company: 'C', period: 'P', bullets: [] }, jobTitle: 'J' });
      expect(res.status).toBe(200);
      expect(res.body.role).toBe('Mock Role');
    });

    it('should handle errors', async () => {
      mockGenerateContent.mockRejectedValueOnce(new Error('Tailor error'));
      const res = await request(app)
        .post('/api/tailor/resume')
        .send({ originalResume: { role: 'R', company: 'C', period: 'P', bullets: [] }, jobTitle: 'J' });
      expect(res.status).toBe(500);
      expect(res.body.error).toBe('Tailor error');
    });
  });

  describe('POST /api/chat/partner', () => {
    it('should require messages array', async () => {
      const res = await request(app).post('/api/chat/partner').send({});
      expect(res.status).toBe(400);
      expect(res.body.error).toBe('messages array is required');
    });

    it('should return chat response', async () => {
      mockGenerateContent.mockResolvedValueOnce({ text: 'mock reply' });
      const res = await request(app)
        .post('/api/chat/partner')
        .send({ messages: [{ sender: 'user', text: 'hi' }] });
      expect(res.status).toBe(200);
      expect(res.body.reply).toBe('mock reply');
    });

    it('should handle errors', async () => {
      mockGenerateContent.mockRejectedValueOnce(new Error('Chat error'));
      const res = await request(app)
        .post('/api/chat/partner')
        .send({ messages: [{ sender: 'user', text: 'hi' }] });
      expect(res.status).toBe(500);
      expect(res.body.error).toBe('Chat error');
    });
  });

  describe('POST /api/chat/resume', () => {
    it('should inject approve payload and resume graph as HumanReview', async () => {
      const res = await request(app).post('/api/chat/resume').send({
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
      const res = await request(app).post('/api/chat/resume').send({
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
      const res1 = await request(app).post('/api/chat/resume').send({ thread_id: 't123' });
      expect(res1.status).toBe(400);
      expect(res1.body.error).toBe('thread_id and action are required');

      const res2 = await request(app).post('/api/chat/resume').send({ thread_id: 't123', action: 'invalid' });
      expect(res2.status).toBe(400);
      expect(res2.body.error).toBe('Invalid action');

      expect(supervisorMod.SupervisorWorkflow.updateState).not.toHaveBeenCalled();
    });

    it('should handle errors gracefully', async () => {
      vi.mocked(supervisorMod.SupervisorWorkflow.updateState).mockRejectedValueOnce(new Error('State Error'));
      const res = await request(app).post('/api/chat/resume').send({
        thread_id: 't123',
        action: 'approve',
      });
      expect(res.status).toBe(500);
      expect(res.body.error).toBe('State Error');
    });
  });
});
