import http from 'http';
import { describe, it, expect, vi, beforeAll, afterAll, beforeEach } from 'vitest';
import request from 'supertest';
import express from 'express';
import routes from './routes';
import * as distillationModule from '../agents/market-pulse/distillationService';

// Mock distillation module
vi.mock('../agents/market-pulse/distillationService', () => {
  class PaywallOrInaccessibleError extends Error {
    readonly code = 'PAYWALLED_OR_INACCESSIBLE';
    readonly statusCode = 422;
    constructor(message: string = 'Unable to access content from this URL. Please copy and paste the article text directly into chat.') {
      super(message);
      this.name = 'PaywallOrInaccessibleError';
    }
  }

  return {
    distillContent: vi.fn(),
    PaywallOrInaccessibleError,
  };
});

vi.mock('./auth', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./auth')>();
  return {
    ...actual,
    requireAuth: (req: any, res: any, next: any) => {
      const authHeader = req.headers.authorization;
      if (!authHeader || !authHeader.startsWith('Bearer ')) {
        return res.status(401).json({ error: 'Unauthorized' });
      }
      req.user = { uid: 'mock-candidate-123' };
      next();
    },
  };
});

describe('Market Intel Distillation Route (T037 / T041 / US3)', () => {
  let app: express.Express;
  let server: http.Server;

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
    vi.mocked(distillationModule.distillContent).mockReset();
    vi.mocked(distillationModule.distillContent).mockResolvedValue({
      success: true,
      insightId: 'ins-default',
      title: 'Default Summary',
      takeaways: [],
      confidence: 'high',
      sourceReference: 'https://example.com/article',
      sourceUrl: 'https://example.com/article',
    } as any);
  });

  describe('POST /api/market-intel/distill', () => {
    it('returns 401 when Authorization header is missing', async () => {
      const res = await request(server)
        .post('/api/market-intel/distill')
        .send({ url: 'https://example.com/article' });

      expect(res.status).toBe(401);
      expect(res.body.error).toBe('Unauthorized');
    });

    it('returns 400 when neither url nor textExcerpt is provided', async () => {
      const res = await request(server)
        .post('/api/market-intel/distill')
        .set('Authorization', 'Bearer test-token')
        .send({});

      expect(res.status).toBe(400);
      expect(res.body.error).toContain('url or textExcerpt is required');
    });

    it('returns 200 with extracted takeaways for valid URL', async () => {
      vi.mocked(distillationModule.distillContent).mockResolvedValueOnce({
        success: true,
        insightId: 'ins-12345',
        title: 'Martinez v. Workday Class Action Summary',
        takeaways: [
          {
            insight: 'Screening algorithm penalizes narrative resume sections lacking explicit skill taxonomy anchors.',
            tacticalApplication: 'Use strict [Action Verb] + [Skill/Tool] + [Metric] structure in the first 3 bullet points.',
            appliesToCompanies: ['Workday ATS Users'],
            appliesToRoles: ['All'],
          },
          {
            insight: 'Third-party assessment proxies correlate negatively with interview advancement for career changers.',
            tacticalApplication: 'Direct message hiring managers to bypass automated preliminary filters.',
            appliesToCompanies: ['Enterprise ATS'],
            appliesToRoles: ['Software Engineer'],
          },
        ],
        confidence: 'high',
        sourceReference: 'https://example.com/article',
        sourceUrl: 'https://example.com/article',
      } as any);

      const res = await request(server)
        .post('/api/market-intel/distill')
        .set('Authorization', 'Bearer test-token')
        .send({ url: 'https://example.com/article' });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.insightId).toBe('ins-12345');
      expect(res.body.title).toBe('Martinez v. Workday Class Action Summary');
      expect(res.body.takeaways).toHaveLength(2);
      expect(res.body.confidence).toBe('high');
      expect(distillationModule.distillContent).toHaveBeenCalledWith('mock-candidate-123', {
        url: 'https://example.com/article',
        textExcerpt: undefined,
      });
    });

    it('returns 200 with extracted takeaways for plaintext excerpt', async () => {
      vi.mocked(distillationModule.distillContent).mockResolvedValueOnce({
        success: true,
        insightId: 'ins-67890',
        title: 'PlainText Tech Excerpt',
        takeaways: [
          {
            insight: 'Databricks expands lakehouse query acceleration.',
            tacticalApplication: 'Highlight Spark and Delta Lake in data engineering interviews.',
            appliesToCompanies: ['Databricks'],
            appliesToRoles: ['Data Engineer'],
          },
          {
            insight: 'ACID query latency reduced by 40%.',
            tacticalApplication: 'Discuss benchmarking techniques for storage engine optimization.',
            appliesToCompanies: ['Cloud Warehouses'],
            appliesToRoles: ['Platform Engineer'],
          },
        ],
        confidence: 'medium',
        sourceReference: 'Plaintext Excerpt',
        sourceUrl: null,
      } as any);

      const res = await request(server)
        .post('/api/market-intel/distill')
        .set('Authorization', 'Bearer test-token')
        .send({ textExcerpt: 'Databricks expands lakehouse query acceleration...' });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.insightId).toBe('ins-67890');
      expect(res.body.takeaways).toHaveLength(2);
      expect(distillationModule.distillContent).toHaveBeenCalledWith('mock-candidate-123', {
        url: undefined,
        textExcerpt: 'Databricks expands lakehouse query acceleration...',
      });
    });

    it('returns 422 PAYWALLED_OR_INACCESSIBLE when URL is blocked or paywalled (FR-011)', async () => {
      vi.mocked(distillationModule.distillContent).mockRejectedValueOnce(
        new distillationModule.PaywallOrInaccessibleError(
          'Unable to access content from this URL. Please copy and paste the article text directly into chat.'
        )
      );

      const res = await request(server)
        .post('/api/market-intel/distill')
        .set('Authorization', 'Bearer test-token')
        .send({ url: 'https://wsj.com/paywalled-article' });

      expect(res.status).toBe(422);
      expect(res.body.success).toBe(false);
      expect(res.body.code).toBe('PAYWALLED_OR_INACCESSIBLE');
      expect(res.body.error).toContain('Please copy and paste the article text directly into chat.');
    });

    it('returns 500 when distillation encounters unexpected error', async () => {
      vi.mocked(distillationModule.distillContent).mockRejectedValueOnce(new Error('Internal LLM crash'));

      const res = await request(server)
        .post('/api/market-intel/distill')
        .set('Authorization', 'Bearer test-token')
        .send({ url: 'https://example.com/crash' });

      expect(res.status).toBe(500);
      expect(res.body.error).toBe('Internal LLM crash');
    });
  });
});
