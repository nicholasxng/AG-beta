import { describe, it, expect, vi, beforeEach } from 'vitest';
import { FieldValue } from 'firebase-admin/firestore';
import {
  getTrackedJobs,
  updateJobListing,
  archiveJobListing,
  reverifyTrackedJobs,
} from './jobTrackerService';
import { ArchiveFeedback } from '../../shared/types';
import { distillFeedback } from './feedbackDistiller';
import { isLinkTrulyActive } from '../lib/link_checker';
import { adminDb } from './lib/firestore-admin';

vi.mock('../lib/link_checker', () => ({
  isLinkTrulyActive: vi.fn(),
}));

vi.mock('./feedbackDistiller', () => ({
  distillFeedback: vi.fn().mockResolvedValue({
    memoryUpdated: true,
    exclusionsAppended: ['Acme Corp'],
  }),
}));

vi.mock('./lib/firestore-admin', () => {
  const mockDoc = {
    get: vi.fn(),
    set: vi.fn(),
    delete: vi.fn(),
  };
  const mockCollection = {
    doc: vi.fn(() => mockDoc),
    get: vi.fn(),
  };
  return {
    adminDb: {
      collection: vi.fn((colName: string) => {
        if (colName === 'user_profiles') {
          return {
            doc: vi.fn(() => ({
              collection: vi.fn((subCol: string) => {
                if (subCol === 'job_listings') return mockCollection;
                return mockCollection;
              }),
            })),
          };
        }
        return mockCollection;
      }),
    },
  };
});

describe('jobTrackerService', () => {
  const mockUserId = 'user-123';
  const mockJobHash = 'hash-abc';
  let mockDoc: any;
  let mockCollection: any;

  beforeEach(() => {
    vi.clearAllMocks();
    mockDoc = (adminDb.collection('user_profiles').doc(mockUserId).collection('job_listings') as any).doc();
    mockCollection = adminDb.collection('user_profiles').doc(mockUserId).collection('job_listings');
  });

  describe('getTrackedJobs', () => {
    it('throws an error if userId is empty', async () => {
      await expect(getTrackedJobs('')).rejects.toThrow('userId is required');
    });

    it('returns empty array when user has no job listings', async () => {
      mockCollection.get.mockResolvedValueOnce({
        empty: true,
        docs: [],
      });

      const jobs = await getTrackedJobs(mockUserId);
      expect(jobs).toEqual([]);
    });

    it('returns tracked jobs and defaults missing stage to inbox', async () => {
      const mockListing = {
        identityHash: mockJobHash,
        candidateId: mockUserId,
        title: 'Staff Software Engineer',
        normalizedTitle: 'Staff Software Engineer',
        company: 'Acme Corp',
        location: { isRemote: true },
        level: 'staff',
        applicationUrl: 'https://acme.com/apply',
        canonicalUrl: 'https://acme.com/jobs/1',
        source: { type: 'DIRECT_ATS', sourcePlatform: 'lever' },
        publishedAt: null,
        retrievedAt: new Date().toISOString(),
        verifiedAt: new Date().toISOString(),
        descriptionText: 'Build great software',
        scoringDetails: {
          compositeScore: 90,
          rawSumScore: 90,
          rawSumWeight: 100,
          dimensions: {
            roleAlignment: { score: 18, weightUsed: 20, rationale: 'Good match', evidenceFieldRefs: [] },
            technicalCompetencies: { score: 18, weightUsed: 20, rationale: 'Good match', evidenceFieldRefs: [] },
            locationArrangement: { score: 18, weightUsed: 20, rationale: 'Good match', evidenceFieldRefs: [] },
            compensationFit: { score: 18, weightUsed: 20, rationale: 'Good match', evidenceFieldRefs: [] },
            culturalFit: { score: 18, weightUsed: 20, rationale: 'Good match', evidenceFieldRefs: [] },
          },
          dealbreakerVectorApplied: [],
          isQualified: true,
          renormalizationLog: [],
        },
        presentationStatus: 'PRESENTED',
      };

      mockCollection.get.mockResolvedValueOnce({
        empty: false,
        docs: [
          {
            id: mockJobHash,
            data: () => mockListing,
          },
        ],
      });

      const jobs = await getTrackedJobs(mockUserId);
      expect(jobs).toHaveLength(1);
      expect(jobs[0].identityHash).toBe(mockJobHash);
      expect(jobs[0].stage).toBe('inbox');
    });

    it('filters out listings with presentationStatus === DISMISSED unless stage is archived', async () => {
      const dismissedListing = {
        identityHash: 'dismissed-hash',
        title: 'Old Job',
        presentationStatus: 'DISMISSED',
      };
      const activeListing = {
        identityHash: 'active-hash',
        title: 'Active Job',
        stage: 'saved',
        presentationStatus: 'PRESENTED',
      };

      mockCollection.get.mockResolvedValueOnce({
        empty: false,
        docs: [
          { id: 'dismissed-hash', data: () => dismissedListing },
          { id: 'active-hash', data: () => activeListing },
        ],
      });

      const jobs = await getTrackedJobs(mockUserId);
      expect(jobs).toHaveLength(1);
      expect(jobs[0].identityHash).toBe('active-hash');
    });
  });

  describe('updateJobListing', () => {
    it('throws error if job listing does not exist', async () => {
      mockDoc.get.mockResolvedValueOnce({
        exists: false,
      });

      await expect(
        updateJobListing(mockUserId, mockJobHash, { stage: 'saved' }),
      ).rejects.toThrow('Job listing not found');
    });

    it('updates listing fields and sets lastUpdated timestamp', async () => {
      const existingData = {
        identityHash: mockJobHash,
        candidateId: mockUserId,
        title: 'Senior Engineer',
        stage: 'inbox',
      };
      mockDoc.get.mockResolvedValueOnce({
        exists: true,
        data: () => existingData,
      });
      mockDoc.set.mockResolvedValueOnce(undefined);

      const result = await updateJobListing(mockUserId, mockJobHash, {
        stage: 'saved',
        targetSalary: '$220,000',
        userNotes: 'Strong leadership culture',
      });

      expect(mockDoc.set).toHaveBeenCalledTimes(1);
      const savedPayload = mockDoc.set.mock.calls[0][0];
      expect(savedPayload.stage).toBe('saved');
      expect(savedPayload.targetSalary).toBe('$220,000');
      expect(savedPayload.userNotes).toBe('Strong leadership culture');
      expect(savedPayload.lastUpdated).toBeDefined();
      expect(result.stage).toBe('saved');
    });

    it('automatically sets appliedDate when stage moves to applied without date', async () => {
      const existingData = {
        identityHash: mockJobHash,
        stage: 'saved',
      };
      mockDoc.get.mockResolvedValueOnce({
        exists: true,
        data: () => existingData,
      });
      mockDoc.set.mockResolvedValueOnce(undefined);

      const result = await updateJobListing(mockUserId, mockJobHash, {
        stage: 'applied',
      });

      expect(mockDoc.set).toHaveBeenCalledTimes(1);
      const savedPayload = mockDoc.set.mock.calls[0][0];
      expect(savedPayload.stage).toBe('applied');
      expect(savedPayload.appliedDate).toBeDefined();
      expect(result.appliedDate).toBeDefined();
    });
  });

  describe('archiveJobListing', () => {
    it('throws error if job listing does not exist', async () => {
      mockDoc.get.mockResolvedValueOnce({
        exists: false,
      });

      await expect(
        archiveJobListing(mockUserId, mockJobHash),
      ).rejects.toThrow('Job listing not found');
    });

    it('soft archives by setting stage to archived and presentationStatus to DISMISSED', async () => {
      mockDoc.get.mockResolvedValueOnce({
        exists: true,
        data: () => ({ identityHash: mockJobHash, stage: 'inbox' }),
      });
      mockDoc.set.mockResolvedValueOnce(undefined);

      const feedback: ArchiveFeedback = {
        reasonChips: ['comp'],
        note: 'Below range',
        updateMemory: true,
        permanentDelete: false,
      };

      const result = await archiveJobListing(mockUserId, mockJobHash, feedback);
      expect(result.success).toBe(true);
      expect(result.identityHash).toBe(mockJobHash);
      expect(result.memoryUpdated).toBe(true);
      expect(result.exclusionsAppended).toEqual(['Acme Corp']);
      expect(distillFeedback).toHaveBeenCalledWith(
        mockUserId,
        expect.objectContaining({ identityHash: mockJobHash, stage: 'archived', presentationStatus: 'DISMISSED' }),
        feedback,
      );

      expect(mockDoc.set).toHaveBeenCalledTimes(1);
      const savedPayload = mockDoc.set.mock.calls[0][0];
      expect(savedPayload.stage).toBe('archived');
      expect(savedPayload.presentationStatus).toBe('DISMISSED');
      expect(savedPayload.archiveFeedback).toEqual(feedback);
    });

    it('permanently deletes document when permanentDelete is true', async () => {
      mockDoc.get.mockResolvedValueOnce({
        exists: true,
        data: () => ({ identityHash: mockJobHash, stage: 'inbox' }),
      });
      mockDoc.delete.mockResolvedValueOnce(undefined);

      const feedback: ArchiveFeedback = {
        reasonChips: [],
        updateMemory: false,
        permanentDelete: true,
      };

      const result = await archiveJobListing(mockUserId, mockJobHash, feedback);
      expect(result.success).toBe(true);
      expect(mockDoc.delete).toHaveBeenCalledTimes(1);
    });
  });

  describe('reverifyTrackedJobs', () => {
    it('throws an error if userId is empty', async () => {
      await expect(reverifyTrackedJobs('')).rejects.toThrow('userId is required');
    });

    it('identifies dead links, sets isStale to true, and saves staleReason', async () => {
      const mockListing = {
        identityHash: 'dead-job-1',
        title: 'Staff Platform Engineer',
        company: 'DeadCorp',
        applicationUrl: 'https://deadcorp.com/jobs/1',
        stage: 'inbox',
      };

      mockCollection.get.mockResolvedValueOnce({
        empty: false,
        docs: [{ id: 'dead-job-1', data: () => mockListing }],
      });

      vi.mocked(isLinkTrulyActive).mockResolvedValueOnce({
        active: false,
        reason: 'Page not found (404)',
      });

      const res = await reverifyTrackedJobs(mockUserId);

      expect(res.verifiedCount).toBe(1);
      expect(res.staleCount).toBe(1);
      expect(res.results[0].isStale).toBe(true);
      expect(res.results[0].reason).toBe('Page not found (404)');

      expect(mockDoc.set).toHaveBeenCalledWith(
        expect.objectContaining({
          isStale: true,
          staleReason: 'Page not found (404)',
        }),
        { merge: true }
      );
    });

    it('preserves indeterminate/rate-limited links as active without marking stale', async () => {
      const mockListing = {
        identityHash: 'challenge-job-2',
        title: 'Staff AI Engineer',
        company: 'CloudflareProtected',
        applicationUrl: 'https://protected.com/jobs/2',
        stage: 'inbox',
      };

      mockCollection.get.mockResolvedValueOnce({
        empty: false,
        docs: [{ id: 'challenge-job-2', data: () => mockListing }],
      });

      vi.mocked(isLinkTrulyActive).mockResolvedValueOnce({
        active: true,
        isIndeterminate: true,
        reason: 'Temporary verification hurdle',
      });

      const res = await reverifyTrackedJobs(mockUserId);

      expect(res.verifiedCount).toBe(1);
      expect(res.staleCount).toBe(0);
      expect(res.results[0].isStale).toBe(false);

      expect(mockDoc.set).toHaveBeenCalledWith(
        expect.objectContaining({
          isStale: false,
          staleReason: FieldValue.delete(),
        }),
        { merge: true }
      );
    });

    it('skips archived listings and filters by targetIdentityHash if specified', async () => {
      const activeListing = {
        identityHash: 'job-active',
        title: 'Active Job',
        company: 'LiveCorp',
        applicationUrl: 'https://livecorp.com/jobs/1',
        stage: 'inbox',
      };
      const otherListing = {
        identityHash: 'job-other',
        title: 'Other Job',
        company: 'OtherCorp',
        applicationUrl: 'https://other.com/jobs/2',
        stage: 'inbox',
      };
      const archivedListing = {
        identityHash: 'job-archived',
        title: 'Archived Job',
        company: 'OldCorp',
        applicationUrl: 'https://old.com/jobs/3',
        stage: 'archived',
      };

      mockCollection.get.mockResolvedValueOnce({
        empty: false,
        docs: [
          { id: 'job-active', data: () => activeListing },
          { id: 'job-other', data: () => otherListing },
          { id: 'job-archived', data: () => archivedListing },
        ],
      });

      vi.mocked(isLinkTrulyActive).mockResolvedValueOnce({ active: true });

      const res = await reverifyTrackedJobs(mockUserId, 'job-active');

      expect(res.verifiedCount).toBe(1);
      expect(res.results[0].identityHash).toBe('job-active');
      expect(isLinkTrulyActive).toHaveBeenCalledTimes(1);
    });

    it('processes multiple candidate cards across bounded concurrent chunks', async () => {
      const mockDocs = Array.from({ length: 6 }, (_, i) => ({
        id: `job-${i}`,
        data: () => ({
          identityHash: `job-${i}`,
          title: `Role ${i}`,
          company: `Company ${i}`,
          applicationUrl: `https://company${i}.com/job`,
          stage: 'inbox',
        }),
      }));

      mockCollection.get.mockResolvedValueOnce({
        empty: false,
        docs: mockDocs,
      });

      // Half active, half stale
      vi.mocked(isLinkTrulyActive).mockImplementation(async (url) => {
        if (url.includes('job-0') || url.includes('job-1') || url.includes('job-2')) {
          return { active: true };
        }
        return { active: false, reason: 'Closed' };
      });

      const res = await reverifyTrackedJobs(mockUserId);

      expect(res.verifiedCount).toBe(6);
      expect(isLinkTrulyActive).toHaveBeenCalledTimes(6);
      expect(mockDoc.set).toHaveBeenCalledTimes(6);
    });
  });
});

