import { describe, it, expect, vi, beforeAll, afterAll, beforeEach } from 'vitest';
import request from 'supertest';
import express from 'express';
import http from 'http';
import routes from './routes';
import * as digestService from '../agents/market-pulse/digestService';

vi.mock('../agents/market-pulse/digestService', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../agents/market-pulse/digestService')>();
  return {
    ...actual,
    getOrCreateDailyDigest: vi.fn(),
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
      req.user = { uid: 'mock-user-digest-123' };
      next();
    },
  };
});

describe('GET /api/market-intel/digest (T011)', () => {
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
    vi.clearAllMocks();
  });

  it('returns 401 when Authorization header is missing', async () => {
    const res = await request(server).get('/api/market-intel/digest');
    expect(res.status).toBe(401);
  });

  it('returns 200 OK with ready feed stream and forwards localDate, cursor, and limit', async () => {
    vi.mocked(digestService.getOrCreateDailyDigest).mockResolvedValueOnce({
      status: 'ready',
      focusSummary: 'Tracking Senior Infrastructure TPM roles in AI labs.',
      latestGeneratedAt: '2026-11-01T16:00:00.000Z',
      articles: [
        {
          id: 'art-1101-abcd1234',
          editionId: 'dig-2026-11-01-abcd1234',
          headline: 'How Series C AI Labs Structure Infrastructure Program Management',
          url: 'https://arstechnica.com/ai/infra-tpm',
          canonicalUrl: 'https://arstechnica.com/ai/infra-tpm',
          source: 'arstechnica.com',
          publishedDate: '2026-10-30T12:00:00.000Z',
          excerpt: 'Fast-growing AI labs are consolidating cluster capacity planning.',
          whyPicked: 'Picked for your Senior Infrastructure TPM focus.',
          surfacedAt: '2026-11-01T16:00:00.000Z',
        },
      ],
      hasMore: true,
      nextCursor: 'art-1101-abcd1234',
      refreshWarning: null,
    });

    const res = await request(server)
      .get('/api/market-intel/digest?localDate=2026-11-01&cursor=art-prev&limit=6')
      .set('Authorization', 'Bearer valid-token');

    expect(res.status).toBe(200);
    expect(res.body.status).toBe('ready');
    expect(res.body.articles).toHaveLength(1);
    expect(res.body.hasMore).toBe(true);
    expect(digestService.getOrCreateDailyDigest).toHaveBeenCalledWith({
      candidateId: 'mock-user-digest-123',
      localDate: '2026-11-01',
      cursor: 'art-prev',
      limit: 6,
    });
  });

  it('returns 200 OK with needs_clarification when profile and chat context are sparse (FR-003)', async () => {
    vi.mocked(digestService.getOrCreateDailyDigest).mockResolvedValueOnce({
      status: 'needs_clarification',
      focusSummary: null,
      latestGeneratedAt: null,
      clarifyQuestion: 'What roles or industries are you exploring right now?',
      clarifyReason: 'Profile and recent chat history are empty.',
      articles: [],
      hasMore: false,
      nextCursor: null,
      refreshWarning: null,
    });

    const res = await request(server)
      .get('/api/market-intel/digest?localDate=2026-11-01')
      .set('Authorization', 'Bearer valid-token');

    expect(res.status).toBe(200);
    expect(res.body.status).toBe('needs_clarification');
    expect(res.body.clarifyQuestion).toContain('roles');
    expect(res.body.articles).toEqual([]);
  });

  it('returns 200 OK with refreshWarning when upstream Exa fails but prior editions exist (FR-012)', async () => {
    vi.mocked(digestService.getOrCreateDailyDigest).mockResolvedValueOnce({
      status: 'ready',
      focusSummary: 'Previous edition focus',
      latestGeneratedAt: '2026-10-31T15:00:00.000Z',
      articles: [],
      hasMore: false,
      nextCursor: null,
      refreshWarning:
        "Today's digest update could not be completed right now. Showing your most recent picks.",
    });

    const res = await request(server)
      .get('/api/market-intel/digest')
      .set('Authorization', 'Bearer valid-token');

    expect(res.status).toBe(200);
    expect(res.body.refreshWarning).toContain('most recent picks');
  });

  it('returns 503 Service Unavailable when upstream fails and zero prior editions exist', async () => {
    vi.mocked(digestService.getOrCreateDailyDigest).mockRejectedValueOnce(
      new digestService.DigestUpstreamUnavailableError(
        'Unable to prepare your daily digest right now. Please try again or ask Atlas in chat.'
      )
    );

    const res = await request(server)
      .get('/api/market-intel/digest')
      .set('Authorization', 'Bearer valid-token');

    expect(res.status).toBe(503);
    expect(res.body.error).toContain('Unable to prepare your daily digest right now');
  });
});
