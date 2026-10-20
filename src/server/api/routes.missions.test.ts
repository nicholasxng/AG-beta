import http from 'http';
import { describe, it, expect, vi, beforeAll, afterAll, beforeEach } from 'vitest';
import request from 'supertest';
import express from 'express';
import routes from './routes';
import { adminDb } from './lib/firestore-admin';
import * as missionWorker from '../agents/market-pulse/missionWorker';

// Mock dependencies
vi.mock('./lib/firestore-admin', () => {
  return {
    adminDb: {
      doc: vi.fn(),
      collection: vi.fn(),
    },
  };
});

vi.mock('../agents/market-pulse/missionWorker', () => {
  return {
    createAndDispatchMission: vi.fn(),
    executeResearchMission: vi.fn(),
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
    verifyThreadOwnership: vi.fn().mockImplementation(async (req: any) => {
      const authHeader = req.headers?.authorization;
      if (!authHeader || !authHeader.startsWith('Bearer ')) {
        throw new Error('UNAUTHORIZED');
      }
      return 'mock-candidate-123';
    }),
  };
});

describe('Market Intel Research Mission Routes (T026 / T033)', () => {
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

  describe('POST /api/market-intel/missions', () => {
    it('returns 401 when Authorization header is missing', async () => {
      const res = await request(server)
        .post('/api/market-intel/missions')
        .send({ prompt: 'Investigate FinOps at Stripe' });

      expect(res.status).toBe(401);
    });

    it('returns 400 when prompt is missing or empty', async () => {
      const res = await request(server)
        .post('/api/market-intel/missions')
        .set('Authorization', 'Bearer valid-token')
        .send({ prompt: '   ' });

      expect(res.status).toBe(400);
      expect(res.body.error).toContain('prompt');
    });

    it('returns 202 with missionId and acknowledgment within SLA when valid', async () => {
      (missionWorker.createAndDispatchMission as any).mockResolvedValueOnce({
        missionId: 'msn-test-123',
        acknowledgedMessage: 'Pheme has queued your research inquiry: "Investigate FinOps at Stripe".',
      });

      const res = await request(server)
        .post('/api/market-intel/missions')
        .set('Authorization', 'Bearer valid-token')
        .send({ prompt: 'Investigate FinOps at Stripe' });

      expect(res.status).toBe(202);
      expect(res.body.missionId).toBe('msn-test-123');
      expect(res.body.status).toBe('queued');
      expect(res.body.acknowledgedMessage).toContain('Investigate FinOps at Stripe');
      expect(missionWorker.createAndDispatchMission).toHaveBeenCalledWith(
        'mock-candidate-123',
        'Investigate FinOps at Stripe'
      );
    });
  });

  describe('GET /api/market-intel/missions/:id', () => {
    it('returns 401 when Authorization header is missing', async () => {
      const res = await request(server).get('/api/market-intel/missions/msn-test-123');
      expect(res.status).toBe(401);
    });

    it('returns 404 when mission does not exist', async () => {
      (adminDb.doc as any).mockReturnValue({
        get: vi.fn().mockResolvedValue({ exists: false }),
      });

      const res = await request(server)
        .get('/api/market-intel/missions/msn-not-found')
        .set('Authorization', 'Bearer valid-token');

      expect(res.status).toBe(404);
    });

    it('returns 200 with mission and dossier when mission is completed', async () => {
      const missionData = {
        id: 'msn-test-123',
        candidateId: 'mock-candidate-123',
        rawPrompt: 'Investigate FinOps at Stripe',
        refinedObjective: 'Analyze FinOps tooling standards at Stripe',
        status: 'completed',
        dossierId: 'dos-test-456',
        progressState: 'Dossier ready',
        requestedAt: new Date().toISOString(),
        completedAt: new Date().toISOString(),
      };

      const dossierData = {
        id: 'dos-test-456',
        missionId: 'msn-test-123',
        candidateId: 'mock-candidate-123',
        topicOrEntity: 'Stripe FinOps',
        generatedAt: new Date().toISOString(),
        expiresAt: new Date(Date.now() + 30 * 86400000).toISOString(),
        isStale: false,
        executiveSummary: 'Summary of Stripe FinOps',
        sections: {
          standard: { heading: 'The Standard', summary: 'Standard tools', bulletPoints: ['B1'] },
          modernEdge: { heading: 'Modern Edge', summary: 'Edge tools', bulletPoints: ['B2'] },
          traps: { heading: 'Traps', summary: 'Traps to avoid', bulletPoints: ['B3'] },
          positioningPlaybook: { heading: 'Positioning', summary: 'Positioning tips', bulletPoints: ['B4'] },
        },
        citations: [],
        overallConfidence: 'high',
      };

      (adminDb.doc as any).mockImplementation((path: string) => {
        if (path.includes('research_missions')) {
          return {
            get: vi.fn().mockResolvedValue({ exists: true, data: () => missionData }),
          };
        }
        if (path.includes('intelligence_dossiers')) {
          return {
            get: vi.fn().mockResolvedValue({ exists: true, data: () => dossierData }),
          };
        }
        return { get: vi.fn().mockResolvedValue({ exists: false }) };
      });

      const res = await request(server)
        .get('/api/market-intel/missions/msn-test-123')
        .set('Authorization', 'Bearer valid-token');

      expect(res.status).toBe(200);
      expect(res.body.mission.id).toBe('msn-test-123');
      expect(res.body.dossier.id).toBe('dos-test-456');
      expect(res.body.dossier.sections.standard).toBeDefined();
    });
  });

  describe('POST /api/market-intel/missions/:id/feedback', () => {
    it('returns 401 when Authorization header is missing', async () => {
      const res = await request(server)
        .post('/api/market-intel/missions/msn-test-123/feedback')
        .send({ usefulnessRating: 5 });

      expect(res.status).toBe(401);
    });

    it('returns 400 when usefulnessRating is invalid (< 1 or > 5)', async () => {
      const res = await request(server)
        .post('/api/market-intel/missions/msn-test-123/feedback')
        .set('Authorization', 'Bearer valid-token')
        .send({ usefulnessRating: 6 });

      expect(res.status).toBe(400);
      expect(res.body.error).toBe('Validation failed');
      expect(res.body.details.fieldErrors.usefulnessRating).toBeDefined();
    });

    it('returns 400 when traceableActions contains an invalid actionType', async () => {
      const res = await request(server)
        .post('/api/market-intel/missions/msn-test-123/feedback')
        .set('Authorization', 'Bearer valid-token')
        .send({
          usefulnessRating: 4,
          traceableActions: [{ actionType: 'unsupported_action_type' }],
        });

      expect(res.status).toBe(400);
      expect(res.body.error).toBe('Validation failed');
    });

    it('persists telemetry and returns 200 when feedback is valid (SC-006)', async () => {
      const mockSet = vi.fn().mockResolvedValue(undefined);
      (adminDb.doc as any).mockReturnValue({
        set: mockSet,
      });

      const res = await request(server)
        .post('/api/market-intel/missions/msn-test-123/feedback')
        .set('Authorization', 'Bearer valid-token')
        .send({
          usefulnessRating: 5,
          feedbackNotes: 'Extremely actionable positioning tips',
          traceableActions: [
            { actionType: 'talking_point_used', description: 'Used during screening call' },
          ],
        });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(adminDb.doc).toHaveBeenCalledWith(
        'user_profiles/mock-candidate-123/market_telemetry/dossier_msn-test-123'
      );
      expect(mockSet).toHaveBeenCalled();
      const savedTelemetry = mockSet.mock.calls[0][0];
      expect(savedTelemetry.candidateId).toBe('mock-candidate-123');
      expect(savedTelemetry.usefulnessRating).toBe(5);
      expect(savedTelemetry.traceableActions.length).toBe(1);
    });
  });

  describe('GET /api/market-intel/dossiers/:id', () => {
    it('returns 401 when Authorization header is missing', async () => {
      const res = await request(server).get('/api/market-intel/dossiers/dos-123');
      expect(res.status).toBe(401);
    });

    it('returns 404 when dossier does not exist', async () => {
      (adminDb.doc as any).mockReturnValue({
        get: vi.fn().mockResolvedValue({ exists: false }),
      });

      const res = await request(server)
        .get('/api/market-intel/dossiers/non-existent-dos')
        .set('Authorization', 'Bearer valid-token');

      expect(res.status).toBe(404);
      expect(res.body.error).toBe('Intelligence dossier not found');
    });

    it('returns 200 with dossier data when dossier exists', async () => {
      const mockDossierData = {
        topicOrEntity: 'Stripe',
        executiveSummary: 'Stripe infrastructure dossier',
        sections: {
          standard: { heading: 'Standard', summary: 'Baseline', bulletPoints: [] },
        },
      };

      (adminDb.doc as any).mockReturnValue({
        get: vi.fn().mockResolvedValue({
          exists: true,
          id: 'dos-123',
          data: () => mockDossierData,
        }),
      });

      const res = await request(server)
        .get('/api/market-intel/dossiers/dos-123')
        .set('Authorization', 'Bearer valid-token');

      expect(res.status).toBe(200);
      expect(res.body.dossier).toBeDefined();
      expect(res.body.dossier.id).toBe('dos-123');
      expect(res.body.dossier.topicOrEntity).toBe('Stripe');
    });
  });
});
