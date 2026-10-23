import http from 'http';
import { describe, it, expect, vi, beforeAll, afterAll, beforeEach, afterEach } from 'vitest';
import request from 'supertest';
import express from 'express';
import routes from './routes';
import { adminDb } from './lib/firestore-admin';
import * as marketPulseRunner from '../agents/market-pulse/marketPulseRunner';

// Mock dependencies
vi.mock('./lib/firestore-admin', () => {
  return {
    adminDb: {
      doc: vi.fn(),
      collection: vi.fn(),
    },
  };
});

vi.mock('../agents/market-pulse/marketPulseRunner', () => {
  return {
    runMarketPulseSweep: vi.fn(),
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
    verifyThreadOwnership: vi.fn().mockImplementation(async (req: any, expectedThreadId?: string) => {
      const authHeader = req.headers?.authorization;
      if (!authHeader || !authHeader.startsWith('Bearer ')) {
        throw new Error('UNAUTHORIZED');
      }
      return 'mock-candidate-123';
    }),
  };
});

describe('Market Intel REST Routes (T014 & T018)', () => {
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

  describe('GET /api/market-intel/briefing', () => {
    it('returns 401 when Authorization header is missing', async () => {
      const res = await request(server).get('/api/market-intel/briefing');
      expect(res.status).toBe(401);
    });

    it('returns active signals, provenance, and sparse status for candidate', async () => {
      const mockSignals = [
        {
          id: 'sig-1',
          targetEntity: 'Stripe',
          statement: 'Stripe expanding platform engineering in Austin.',
          strategicImplication: 'Highlight distributed systems experience.',
          sourceTier: 'primary',
          confidence: 'high',
          retrievedAt: new Date().toISOString(),
          status: 'active',
        },
      ];

      const mockSignalsCollection = {
        where: vi.fn().mockReturnThis(),
        orderBy: vi.fn().mockReturnThis(),
        limit: vi.fn().mockReturnThis(),
        get: vi.fn().mockResolvedValue({
          empty: false,
          docs: mockSignals.map((s) => ({ id: s.id, data: () => s })),
        }),
      };

      const mockTelemetryDoc = {
        get: vi.fn().mockResolvedValue({
          exists: true,
          data: () => ({
            lastSweepDate: '2026-09-04T12:00:00Z',
            evaluatedCount: 4,
            passedGateCount: 1,
            provenanceMessage: '4 evaluated, 1 passed gate',
          }),
        }),
      };

      const mockProfileDoc = {
        get: vi.fn().mockResolvedValue({
          exists: true,
          data: () => ({
            searchBrief: {
              targetCompanies: { wouldLike: [{ text: 'Stripe' }] },
              targetJobs: { exampleRoleTitles: [{ text: 'TPM' }] },
            },
          }),
        }),
      };

      (adminDb.collection as any).mockImplementation((path: string) => {
        if (path.includes('market_signals')) {
          return mockSignalsCollection;
        }
        return { get: vi.fn().mockResolvedValue({ empty: true, docs: [] }) };
      });

      (adminDb.doc as any).mockImplementation((path: string) => {
        if (path.includes('market_telemetry/curation')) {
          return mockTelemetryDoc;
        }
        if (path.includes('user_profiles/')) {
          return mockProfileDoc;
        }
        return { get: vi.fn().mockResolvedValue({ exists: false }) };
      });

      const res = await request(server)
        .get('/api/market-intel/briefing')
        .set('Authorization', 'Bearer mock-token');

      expect(res.status).toBe(200);
      expect(res.body.signals).toHaveLength(1);
      expect(res.body.signals[0].targetEntity).toBe('Stripe');
      expect(res.body.provenance).toEqual({
        lastSweepDate: '2026-09-04T12:00:00Z',
        evaluatedCount: 4,
        passedGateCount: 1,
        provenanceMessage: '4 candidate signals evaluated, 1 passed relevance gate',
      });
      expect(res.body.isSparseProfile).toBe(false);
    });
  });

  describe('POST /api/market-intel/signals/:signalId/dismiss', () => {
    it('returns 401 when Authorization header is missing', async () => {
      const res = await request(server)
        .post('/api/market-intel/signals/sig-1/dismiss')
        .send({ reason: 'irrelevant' });
      expect(res.status).toBe(401);
    });

    it('marks signal as dismissed and records reason', async () => {
      const mockSignalRef = {
        get: vi.fn().mockResolvedValue({
          exists: true,
          data: () => ({ id: 'sig-1', status: 'active' }),
        }),
        update: vi.fn().mockResolvedValue(undefined),
      };

      (adminDb.doc as any).mockReturnValue(mockSignalRef);

      const res = await request(server)
        .post('/api/market-intel/signals/sig-1/dismiss')
        .set('Authorization', 'Bearer mock-token')
        .send({ reason: 'irrelevant', notes: 'Not applicable to my role' });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.signalId).toBe('sig-1');
      expect(res.body.status).toBe('dismissed');
      expect(mockSignalRef.update).toHaveBeenCalledWith(
        expect.objectContaining({
          status: 'dismissed',
          dismissalReason: 'irrelevant',
          dismissalFeedback: 'irrelevant: Not applicable to my role',
          dismissalNotes: 'Not applicable to my role',
          dismissedAt: expect.any(String),
          updatedAt: expect.any(String),
        })
      );
    });
  });

  describe('POST /api/market-intel/signals/:signalId/save-to-prep', () => {
    it('returns 401 when Authorization header is missing', async () => {
      const res = await request(server)
        .post('/api/market-intel/signals/sig-1/save-to-prep');
      expect(res.status).toBe(401);
    });

    it('marks signal as saved_to_prep and associates with target company', async () => {
      const mockSignalRef = {
        get: vi.fn().mockResolvedValue({
          exists: true,
          data: () => ({ id: 'sig-1', targetEntity: 'Stripe', status: 'active' }),
        }),
        update: vi.fn().mockResolvedValue(undefined),
      };

      (adminDb.doc as any).mockReturnValue(mockSignalRef);

      const res = await request(server)
        .post('/api/market-intel/signals/sig-1/save-to-prep')
        .set('Authorization', 'Bearer mock-token');

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.signalId).toBe('sig-1');
      expect(res.body.status).toBe('saved_to_prep');
      expect(res.body.savedToCompany).toBe('Stripe');
      expect(mockSignalRef.update).toHaveBeenCalledWith(
        expect.objectContaining({
          status: 'saved_to_prep',
          savedToPrepAt: expect.any(String),
          savedAt: expect.any(String),
          updatedAt: expect.any(String),
        })
      );
    });
  });

  describe('POST /api/market-intel/sweep', () => {
    const originalSecret = process.env.SCHEDULER_SECRET;

    beforeEach(() => {
      process.env.SCHEDULER_SECRET = 'test-scheduler-secret';
    });

    afterEach(() => {
      process.env.SCHEDULER_SECRET = originalSecret;
    });

    it('rejects with 401 when x-scheduler-secret header is missing or incorrect', async () => {
      const res = await request(server)
        .post('/api/market-intel/sweep')
        .send({ cadence: 'weekly' });

      expect(res.status).toBe(401);
    });

    it('triggers sweep and returns 200 when secret is valid', async () => {
      vi.mocked(marketPulseRunner.runMarketPulseSweep).mockResolvedValueOnce({
        status: 'SUCCESS',
        cadence: 'weekly',
        evaluatedCount: 4,
        passedGateCount: 1,
        persistedCount: 1,
        signals: [],
      });

      const res = await request(server)
        .post('/api/market-intel/sweep')
        .set('x-scheduler-secret', 'test-scheduler-secret')
        .send({ cadence: 'weekly', candidateId: 'mock-candidate-123' });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.cadence).toBe('weekly');
      expect(marketPulseRunner.runMarketPulseSweep).toHaveBeenCalled();
    });

    it('triggers sweep and returns 200 when invoked with valid Bearer token (Dual-Channel user auth: T024A / CR-HIGH-2)', async () => {
      vi.mocked(marketPulseRunner.runMarketPulseSweep).mockResolvedValueOnce({
        status: 'SUCCESS',
        cadence: 'weekly',
        evaluatedCount: 5,
        passedGateCount: 2,
        persistedCount: 2,
        signals: [],
      });

      const res = await request(server)
        .post('/api/market-intel/sweep')
        .set('Authorization', 'Bearer mock-user-token')
        .send({ cadence: 'weekly' });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.cadence).toBe('weekly');
      expect(marketPulseRunner.runMarketPulseSweep).toHaveBeenCalledWith('mock-candidate-123', { cadence: 'weekly' });
    });
  });
});
