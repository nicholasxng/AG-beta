import { describe, it, expect, vi, beforeEach } from 'vitest';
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

describe('Job Pipeline REST Routes', () => {
  let app: express.Express;

  beforeEach(() => {
    vi.clearAllMocks();
    app = express();
    app.use(express.json());
    app.use('/api', routes);
  });

  describe('GET /api/jobs', () => {
    it('returns 401 Unauthorized when Authorization header is missing', async () => {
      const res = await request(app).get('/api/jobs');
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

      const res = await request(app)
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

      const res = await request(app)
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

      const resDefault = await request(app)
        .get('/api/jobs')
        .set('Authorization', 'Bearer valid-mock-token');

      expect(resDefault.status).toBe(200);
      expect(resDefault.body.jobs).toHaveLength(1);
      expect(resDefault.body.jobs[0].stage).toBe('inbox');

      vi.mocked(jobTrackerService.getTrackedJobs).mockResolvedValueOnce(mockJobs as any);

      const resWithArchived = await request(app)
        .get('/api/jobs?includeArchived=true')
        .set('Authorization', 'Bearer valid-mock-token');

      expect(resWithArchived.status).toBe(200);
      expect(resWithArchived.body.jobs).toHaveLength(2);
    });
  });

  describe('PATCH /api/jobs/:identityHash', () => {
    it('returns 401 Unauthorized when Authorization header is missing', async () => {
      const res = await request(app)
        .patch('/api/jobs/job-1')
        .send({ stage: 'saved' });

      expect(res.status).toBe(401);
      expect(res.body.error).toBe('Unauthorized');
    });

    it('returns 400 if patch payload has invalid stage enum', async () => {
      const res = await request(app)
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

      const res = await request(app)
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

      const res = await request(app)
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
      const res = await request(app)
        .post('/api/jobs/job-1/archive')
        .send({ reasonChips: ['comp'] });

      expect(res.status).toBe(401);
      expect(res.body.error).toBe('Unauthorized');
    });

    it('returns 400 if reasonChips contains invalid chips', async () => {
      const res = await request(app)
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

      const res = await request(app)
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

      const res = await request(app)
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

  describe('POST /api/jobs/reverify', () => {
    it('returns 401 Unauthorized when Authorization header is missing', async () => {
      const res = await request(app).post('/api/jobs/reverify').send({});
      expect(res.status).toBe(401);
      expect(res.body.error).toBe('Unauthorized');
    });

    it('returns 200 with reverify results', async () => {
      vi.mocked(jobTrackerService.reverifyTrackedJobs).mockResolvedValueOnce({
        verifiedCount: 2,
        staleCount: 1,
        results: [
          {
            identityHash: 'job-1',
            title: 'Staff Platform Engineer',
            company: 'Acme',
            isStale: true,
            reason: 'Page not found (404)',
          },
          {
            identityHash: 'job-2',
            title: 'Lead Architect',
            company: 'Beta',
            isStale: false,
          },
        ],
      });

      const res = await request(app)
        .post('/api/jobs/reverify')
        .set('Authorization', 'Bearer valid-mock-token')
        .send({ identityHash: 'job-1' });

      expect(res.status).toBe(200);
      expect(res.body.verifiedCount).toBe(2);
      expect(res.body.staleCount).toBe(1);
      expect(res.body.results[0].isStale).toBe(true);
      expect(jobTrackerService.reverifyTrackedJobs).toHaveBeenCalledWith(
        'mock-user-123',
        'job-1'
      );
    });
  });
});

