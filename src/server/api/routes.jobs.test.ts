import { describe, it, expect, vi, beforeAll, afterAll, beforeEach } from 'vitest';
import request from 'supertest';
import express from 'express';
import routes from './routes';
import * as jobTrackerService from './jobTrackerService';

// Mock dependencies
vi.mock('./jobTrackerService');
vi.mock('./auth', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./auth')>();
  return {
    ...actual,
    requireAuth: (req: any, res: any, next: any) => {
      const authHeader = req.headers.authorization;
      if (!authHeader || !authHeader.startsWith('Bearer ')) {
        return res.status(401).json({ error: 'Unauthorized' });
      }
      req.user = { uid: 'mock-user-123' };
      next();
    },
  };
});

import http from 'http';

describe('Job Pipeline REST Routes', () => {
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

  describe('GET /api/jobs', () => {
    it('returns 401 Unauthorized when Authorization header is missing', async () => {
      const res = await request(server).get('/api/jobs');
      expect(res.status).toBe(401);
      expect(res.body.error).toBe('Unauthorized');
    });

    it('returns 200 with jobs list and total count', async () => {
      const mockJobs = [
        {
          identityHash: 'job-1',
          candidateId: 'mock-user-123',
          title: 'Frontend Engineer',
          company: 'Acme',
          stage: 'inbox',
        },
        {
          identityHash: 'job-2',
          candidateId: 'mock-user-123',
          title: 'Backend Engineer',
          company: 'Beta',
          stage: 'saved',
        },
      ];

      vi.mocked(jobTrackerService.getTrackedJobs).mockResolvedValueOnce(mockJobs as any);

      const res = await request(server)
        .get('/api/jobs')
        .set('Authorization', 'Bearer valid-mock-token');

      expect(res.status).toBe(200);
      expect(res.body.jobs).toHaveLength(2);
      expect(res.body.total).toBe(2);
      expect(jobTrackerService.getTrackedJobs).toHaveBeenCalledWith('mock-user-123');
    });

    it('filters jobs by stage when query param is provided', async () => {
      const mockJobs = [
        { identityHash: 'job-1', stage: 'inbox' },
        { identityHash: 'job-2', stage: 'saved' },
      ];

      vi.mocked(jobTrackerService.getTrackedJobs).mockResolvedValueOnce(mockJobs as any);

      const res = await request(server)
        .get('/api/jobs?stage=saved')
        .set('Authorization', 'Bearer valid-mock-token');

      expect(res.status).toBe(200);
      expect(res.body.jobs).toHaveLength(1);
      expect(res.body.jobs[0].identityHash).toBe('job-2');
      expect(res.body.total).toBe(1);
    });

    it('excludes archived jobs by default unless includeArchived=true or stage=archived', async () => {
      const mockJobs = [
        { identityHash: 'job-1', stage: 'inbox' },
        { identityHash: 'job-2', stage: 'archived' },
      ];

      vi.mocked(jobTrackerService.getTrackedJobs).mockResolvedValueOnce(mockJobs as any);

      const resDefault = await request(server)
        .get('/api/jobs')
        .set('Authorization', 'Bearer valid-mock-token');

      expect(resDefault.status).toBe(200);
      expect(resDefault.body.jobs).toHaveLength(1);
      expect(resDefault.body.jobs[0].stage).toBe('inbox');

      vi.mocked(jobTrackerService.getTrackedJobs).mockResolvedValueOnce(mockJobs as any);

      const resWithArchived = await request(server)
        .get('/api/jobs?includeArchived=true')
        .set('Authorization', 'Bearer valid-mock-token');

      expect(resWithArchived.status).toBe(200);
      expect(resWithArchived.body.jobs).toHaveLength(2);
    });
  });

  describe('PATCH /api/jobs/:identityHash', () => {
    it('returns 401 Unauthorized when Authorization header is missing', async () => {
      const res = await request(server)
        .patch('/api/jobs/job-1')
        .send({ stage: 'saved' });

      expect(res.status).toBe(401);
      expect(res.body.error).toBe('Unauthorized');
    });

    it('returns 400 if patch payload has invalid stage enum', async () => {
      const res = await request(server)
        .patch('/api/jobs/job-1')
        .set('Authorization', 'Bearer valid-mock-token')
        .send({ stage: 'not-a-valid-stage' });

      expect(res.status).toBe(400);
      expect(res.body.error).toBeDefined();
    });

    it('returns 404 if job listing does not exist', async () => {
      vi.mocked(jobTrackerService.updateJobListing).mockRejectedValueOnce(
        new Error('Job listing not found'),
      );

      const res = await request(server)
        .patch('/api/jobs/job-missing')
        .set('Authorization', 'Bearer valid-mock-token')
        .send({ stage: 'saved' });

      expect(res.status).toBe(404);
      expect(res.body.error).toBe('Job listing not found');
    });

    it('returns 200 with updated job application', async () => {
      const updated = {
        identityHash: 'job-1',
        title: 'Staff Engineer',
        stage: 'applied',
        appliedDate: '2026-08-28T12:00:00.000Z',
      };

      vi.mocked(jobTrackerService.updateJobListing).mockResolvedValueOnce(updated as any);

      const res = await request(server)
        .patch('/api/jobs/job-1')
        .set('Authorization', 'Bearer valid-mock-token')
        .send({ stage: 'applied' });

      expect(res.status).toBe(200);
      expect(res.body.stage).toBe('applied');
      expect(res.body.identityHash).toBe('job-1');
      expect(jobTrackerService.updateJobListing).toHaveBeenCalledWith(
        'mock-user-123',
        'job-1',
        { stage: 'applied' },
      );
    });
  });

  describe('POST /api/jobs/:identityHash/archive', () => {
    it('returns 401 Unauthorized when Authorization header is missing', async () => {
      const res = await request(server)
        .post('/api/jobs/job-1/archive')
        .send({ reasonChips: ['comp'] });

      expect(res.status).toBe(401);
      expect(res.body.error).toBe('Unauthorized');
    });

    it('returns 400 if reasonChips contains invalid chips', async () => {
      const res = await request(server)
        .post('/api/jobs/job-1/archive')
        .set('Authorization', 'Bearer valid-mock-token')
        .send({ reasonChips: ['invalid-chip-string'] });

      expect(res.status).toBe(400);
      expect(res.body.error).toBe('Validation error');
    });

    it('returns 404 if job listing does not exist', async () => {
      vi.mocked(jobTrackerService.archiveJobListing).mockRejectedValueOnce(
        new Error('Job listing not found'),
      );

      const res = await request(server)
        .post('/api/jobs/job-missing/archive')
        .set('Authorization', 'Bearer valid-mock-token')
        .send({ reasonChips: ['comp'] });

      expect(res.status).toBe(404);
      expect(res.body.error).toBe('Job listing not found');
    });

    it('returns 200 with success status when archived', async () => {
      vi.mocked(jobTrackerService.archiveJobListing).mockResolvedValueOnce({
        success: true,
        identityHash: 'job-1',
        memoryUpdated: true,
        exclusionsAppended: ['Austin, TX', 'Onsite'],
      });

      const res = await request(server)
        .post('/api/jobs/job-1/archive')
        .set('Authorization', 'Bearer valid-mock-token')
        .send({
          reasonChips: ['location'],
          note: 'Requires relocation',
        });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.identityHash).toBe('job-1');
      expect(res.body.memoryUpdated).toBe(true);
      expect(res.body.exclusionsAppended).toEqual(['Austin, TX', 'Onsite']);

      expect(jobTrackerService.archiveJobListing).toHaveBeenCalledWith(
        'mock-user-123',
        'job-1',
        {
          reasonChips: ['location'],
          note: 'Requires relocation',
          updateMemory: true,
          permanentDelete: false,
        },
      );
    });
  });

  describe('Phase 6 US4: GET /api/jobs filters and counts (T026 / AGY-264 / T029 / AGY-267)', () => {
    const mockSimulatedJobs = [
      {
        identityHash: 'job-direct',
        stage: 'inbox',
        simulation: { verdict: 'direct_match', substantiveScore: 85 },
      },
      {
        identityHash: 'job-adjacent',
        stage: 'inbox',
        simulation: { verdict: 'adjacent_match', substantiveScore: 68 },
      },
      {
        identityHash: 'job-stretch',
        stage: 'inbox',
        simulation: { verdict: 'stretch', substantiveScore: 52 },
      },
      {
        identityHash: 'job-mismatch',
        stage: 'inbox',
        simulation: { verdict: 'mismatch', substantiveScore: 25 },
      },
      {
        identityHash: 'job-archived',
        stage: 'archived',
        simulation: { verdict: 'mismatch', substantiveScore: 20 },
      },
    ];

    it('returns totalCount, qualifyingCount, mismatchCount, and total per contracts/job-pipeline-api.contract.md', async () => {
      vi.mocked(jobTrackerService.getTrackedJobs).mockResolvedValueOnce(mockSimulatedJobs as any);

      const res = await request(server)
        .get('/api/jobs')
        .set('Authorization', 'Bearer valid-mock-token');

      expect(res.status).toBe(200);
      // Non-archived jobs: 4 jobs (3 qualifying + 1 mismatch)
      expect(res.body.totalCount).toBe(4);
      expect(res.body.qualifyingCount).toBe(3);
      expect(res.body.mismatchCount).toBe(1);
      expect(res.body.pendingResimulationCount).toBe(0);
      expect(res.body.total).toBe(4);
      expect(res.body.jobs).toHaveLength(4);
    });

    it('filters out mismatch jobs when includeMismatches=false while preserving accurate overall counts', async () => {
      vi.mocked(jobTrackerService.getTrackedJobs).mockResolvedValueOnce(mockSimulatedJobs as any);

      const res = await request(server)
        .get('/api/jobs?includeMismatches=false')
        .set('Authorization', 'Bearer valid-mock-token');

      expect(res.status).toBe(200);
      expect(res.body.jobs).toHaveLength(3);
      expect(res.body.jobs.every((j: any) => j.simulation.verdict !== 'mismatch')).toBe(true);
      expect(res.body.total).toBe(3);
      expect(res.body.totalCount).toBe(4);
      expect(res.body.qualifyingCount).toBe(3);
      expect(res.body.mismatchCount).toBe(1);
      expect(res.body.pendingResimulationCount).toBe(0);
    });

    it('filters by specific verdict when verdict query param is passed', async () => {
      vi.mocked(jobTrackerService.getTrackedJobs).mockResolvedValueOnce(mockSimulatedJobs as any);

      const res = await request(server)
        .get('/api/jobs?verdict=direct_match')
        .set('Authorization', 'Bearer valid-mock-token');

      expect(res.status).toBe(200);
      expect(res.body.jobs).toHaveLength(1);
      expect(res.body.jobs[0].identityHash).toBe('job-direct');
      expect(res.body.total).toBe(1);
      expect(res.body.qualifyingCount).toBe(3);
      expect(res.body.mismatchCount).toBe(1);
      expect(res.body.pendingResimulationCount).toBe(0);
      expect(res.body.totalCount).toBe(4);
    });

    it('counts never-screened legacy listings in their own bucket and excludes them from qualifying', async () => {
      const mixedJobs = [
        ...mockSimulatedJobs,
        {
          identityHash: 'job-legacy',
          stage: 'inbox',
          needsResimulation: true,
        },
      ];
      vi.mocked(jobTrackerService.getTrackedJobs).mockResolvedValue(mixedJobs as any);

      const res = await request(server)
        .get('/api/jobs')
        .set('Authorization', 'Bearer valid-mock-token');

      expect(res.status).toBe(200);
      expect(res.body.totalCount).toBe(5);
      expect(res.body.qualifyingCount).toBe(3);
      expect(res.body.mismatchCount).toBe(1);
      expect(res.body.pendingResimulationCount).toBe(1);

      const noMismatches = await request(server)
        .get('/api/jobs?includeMismatches=false')
        .set('Authorization', 'Bearer valid-mock-token');
      expect(noMismatches.body.total).toBe(4);
      expect(
        noMismatches.body.jobs.some((j: any) => j.identityHash === 'job-legacy'),
      ).toBe(true);
      expect(
        noMismatches.body.jobs.some((j: any) => j.identityHash === 'job-mismatch'),
      ).toBe(false);
    });

    it('counts provisional_no_resume and heuristic_fallback listings in pendingResimulationCount', async () => {
      const provisionalJobs = [
        {
          identityHash: 'job-provisional',
          stage: 'inbox',
          simulation: {
            verdict: 'direct_match',
            evaluationMode: 'provisional_no_resume',
            needsResimulation: true,
          },
        },
        {
          identityHash: 'job-heuristic',
          stage: 'inbox',
          simulation: {
            verdict: 'adjacent_match',
            evaluationMode: 'heuristic_fallback',
            needsResimulation: false,
          },
        },
        {
          identityHash: 'job-verified',
          stage: 'inbox',
          simulation: {
            verdict: 'stretch',
            evaluationMode: 'full_jev',
            needsResimulation: false,
          },
        },
      ];
      vi.mocked(jobTrackerService.getTrackedJobs).mockResolvedValueOnce(provisionalJobs as any);

      const res = await request(server)
        .get('/api/jobs')
        .set('Authorization', 'Bearer valid-mock-token');

      expect(res.status).toBe(200);
      expect(res.body.totalCount).toBe(3);
      expect(res.body.pendingResimulationCount).toBe(2);
    });
  });

  describe('Phase 6 US4: PATCH /api/jobs/:identityHash/punchlist (T026 / AGY-264 / T029 / AGY-267)', () => {
    it('returns 401 Unauthorized when Authorization header is missing', async () => {
      const res = await request(server)
        .patch('/api/jobs/job-1/punchlist')
        .send({ punchlistId: 'punch-1', completed: true });

      expect(res.status).toBe(401);
      expect(res.body.error).toBe('Unauthorized');
    });

    it('returns 400 Bad Request when punchlistId is missing or completed is not boolean', async () => {
      const resMissingId = await request(server)
        .patch('/api/jobs/job-1/punchlist')
        .set('Authorization', 'Bearer valid-mock-token')
        .send({ completed: true });

      expect(resMissingId.status).toBe(400);
      expect(resMissingId.body.error).toBe('Validation error');

      const resInvalidCompleted = await request(server)
        .patch('/api/jobs/job-1/punchlist')
        .set('Authorization', 'Bearer valid-mock-token')
        .send({ punchlistId: 'punch-1', completed: 'yes' });

      expect(resInvalidCompleted.status).toBe(400);
      expect(resInvalidCompleted.body.error).toBe('Validation error');
    });

    it('returns 404 when job listing does not exist', async () => {
      vi.mocked(jobTrackerService.togglePunchlistItem).mockRejectedValueOnce(
        new Error('Job listing not found'),
      );

      const res = await request(server)
        .patch('/api/jobs/job-missing/punchlist')
        .set('Authorization', 'Bearer valid-mock-token')
        .send({ punchlistId: 'punch-1', completed: true });

      expect(res.status).toBe(404);
      expect(res.body.error).toBe('Job listing not found');
    });

    it('returns 400 when attempting to toggle punchlist on mismatch listing', async () => {
      vi.mocked(jobTrackerService.togglePunchlistItem).mockRejectedValueOnce(
        new Error('Cannot toggle punchlist item on mismatch listing'),
      );

      const res = await request(server)
        .patch('/api/jobs/job-mismatch/punchlist')
        .set('Authorization', 'Bearer valid-mock-token')
        .send({ punchlistId: 'punch-1', completed: true });

      expect(res.status).toBe(400);
      expect(res.body.error).toContain('Cannot toggle punchlist item on mismatch listing');
    });

    it('returns 400 when punchlist item is not found on job listing', async () => {
      vi.mocked(jobTrackerService.togglePunchlistItem).mockRejectedValueOnce(
        new Error("Punchlist item 'punch-invalid' not found on job listing"),
      );

      const res = await request(server)
        .patch('/api/jobs/job-1/punchlist')
        .set('Authorization', 'Bearer valid-mock-token')
        .send({ punchlistId: 'punch-invalid', completed: true });

      expect(res.status).toBe(400);
      expect(res.body.error).toContain("Punchlist item 'punch-invalid' not found on job listing");
    });

    it('returns 200 with updated simulationProgress when toggled successfully', async () => {
      const mockProgress = {
        completedPunchlistIds: ['punch-1'],
        updatedAt: '2026-10-18T05:00:00.000Z',
      };

      vi.mocked(jobTrackerService.togglePunchlistItem).mockResolvedValueOnce({
        identityHash: 'job-1',
        simulationProgress: mockProgress,
      });

      const res = await request(server)
        .patch('/api/jobs/job-1/punchlist')
        .set('Authorization', 'Bearer valid-mock-token')
        .send({ punchlistId: 'punch-1', completed: true });

      expect(res.status).toBe(200);
      expect(res.body.identityHash).toBe('job-1');
      expect(res.body.simulationProgress).toEqual(mockProgress);
      expect(jobTrackerService.togglePunchlistItem).toHaveBeenCalledWith(
        'mock-user-123',
        'job-1',
        'punch-1',
        true,
      );
    });
  });

  describe('Phase 7 US5: POST /api/jobs/:identityHash/resimulate (T030 / AGY-268 / T033 / AGY-271)', () => {
    it('returns 401 Unauthorized when Authorization header is missing', async () => {
      const res = await request(server).post('/api/jobs/job-1/resimulate');
      expect(res.status).toBe(401);
      expect(res.body.error).toBe('Unauthorized');
    });

    it('returns 404 when job listing does not exist', async () => {
      vi.mocked(jobTrackerService.resimulateJobListing).mockRejectedValueOnce(
        new Error('Job listing not found'),
      );

      const res = await request(server)
        .post('/api/jobs/job-missing/resimulate')
        .set('Authorization', 'Bearer valid-mock-token');

      expect(res.status).toBe(404);
      expect(res.body.error).toBe('Job listing not found');
    });

    it('returns 500 when service throws unexpected error', async () => {
      vi.mocked(jobTrackerService.resimulateJobListing).mockRejectedValueOnce(
        new Error('Unexpected simulation failure'),
      );

      const res = await request(server)
        .post('/api/jobs/job-1/resimulate')
        .set('Authorization', 'Bearer valid-mock-token');

      expect(res.status).toBe(500);
      expect(res.body.error).toContain('Unexpected simulation failure');
    });

    it('returns 200 with updated simulation and reset simulationProgress when re-simulation succeeds', async () => {
      const mockResult = {
        identityHash: 'job-1',
        simulation: {
          jobId: 'job-1',
          verdict: 'direct_match',
          evaluationMode: 'full_jev',
          needsResimulation: false,
          substantiveScore: 92,
          functionalDepthLevel: 4,
          verdictRationale: 'Direct match',
          boardPlacementReason: 'Strong match',
          dimensionalBreakdown: {
            roleAlignmentPoints: 50,
            functionalDepthPoints: 42,
            locationStatus: 'pass',
            compensationStatus: 'pass',
          },
          atsScreenDiagnosis: {
            isVulnerable: false,
            missingKeywords: [],
            guidance: 'Each is on the CV only if it is true of your work...',
          },
          tailoringPunchlist: [
            {
              id: 'punch-1',
              stepNumber: 1,
              title: 'Highlight scale metrics',
              description: 'Detail Kafka throughput',
            },
          ],
          cvVersionHash: 'sha256-new-cv-hash',
          simulatedAt: '2026-10-18T10:00:00.000Z',
          simulationVersion: 'jev-1.0.0',
        },
        simulationProgress: {
          completedPunchlistIds: [],
          updatedAt: '2026-10-18T10:00:00.000Z',
        },
      };

      vi.mocked(jobTrackerService.resimulateJobListing).mockResolvedValueOnce(mockResult as any);

      const res = await request(server)
        .post('/api/jobs/job-1/resimulate')
        .set('Authorization', 'Bearer valid-mock-token');

      expect(res.status).toBe(200);
      expect(res.body.identityHash).toBe('job-1');
      expect(res.body.simulation.verdict).toBe('direct_match');
      expect(res.body.simulation.cvVersionHash).toBe('sha256-new-cv-hash');
      expect(res.body.simulationProgress.completedPunchlistIds).toEqual([]);
      expect(jobTrackerService.resimulateJobListing).toHaveBeenCalledWith('mock-user-123', 'job-1');
    });
  });
});
