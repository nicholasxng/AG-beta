import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  getTrackedJobs,
  updateJobListing,
  archiveJobListing,
  togglePunchlistItem,
  normalizeJobListing,
  resimulateJobListing,
} from './jobTrackerService';
import { ArchiveFeedback, ApplicationSimulationSchema } from '../../shared/types';
import { distillFeedback } from './feedbackDistiller';
import { adminDb } from './lib/firestore-admin';
import { simulateApplication } from '../agents/job-finder/simulator';

vi.mock('../agents/job-finder/simulator', async () => {
  const actual = await vi.importActual('../agents/job-finder/simulator');
  return {
    ...actual,
    simulateApplication: vi.fn(),
  };
});

vi.mock('../agents/job-finder/contextSource', () => {
  return {
    JobFinderContextSource: class {
      hydrate = vi.fn().mockResolvedValue({
        searchBrief: { targetJobs: { exampleRoleTitles: ['Staff Engineer'] } },
        resume: { role: 'Senior Engineer', skills: ['TypeScript', 'Node.js'] },
        statusFlags: { searchBrief: 'present', resume: 'present', memories: 'present' },
        careerMemories: [],
      });
    },
  };
});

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
      runTransaction: vi.fn(async (updateFunction: (tx: any) => Promise<any>) =>
        updateFunction({
          get: (ref: any) => mockDoc.get(ref),
          set: (ref: any, data: any, options?: any) => mockDoc.set(data, options),
        }),
      ),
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

  describe('Phase 6 US4: normalizeJobListing (T026 / AGY-264)', () => {
    it('preserves legacy document without fabricating rubrics, scores, or fake verdicts', () => {
      const legacyData = {
        identityHash: 'legacy-1',
        title: 'Senior Backend Engineer',
        company: 'LegacyCorp',
        retrievedAt: '2026-10-01T12:00:00.000Z',
        scoringDetails: {
          compositeScore: 82,
          dimensions: {
            roleAlignment: { score: 18 },
            technicalCompetencies: { score: 16 },
          },
        },
      };

      const normalized = normalizeJobListing(legacyData, 'legacy-1');

      expect(normalized.identityHash).toBe('legacy-1');
      expect(normalized.simulation).toBeUndefined();
      expect(normalized.needsResimulation).toBe(true);
      expect(normalized.simulationProgress).toEqual({
        completedPunchlistIds: [],
        updatedAt: expect.any(String),
      });
    });

    it('preserves authentic simulation when present', () => {
      const mockSim = {
        jobId: 'sim-1',
        verdict: 'direct_match',
        substantiveScore: 88,
        needsResimulation: false,
        evaluationMode: 'live_llm',
        atsScreenDiagnosis: {
          passed: true,
          topBlockers: [],
          guidance: 'All clear',
          truthGuardrailPassed: true,
          notice: 'notice',
        },
        functionalDepthLevel: 2,
        dimensionalBreakdown: {
          roleAlignmentPoints: 50,
          functionalDepthPoints: 40,
          locationStatus: 'pass',
          compensationStatus: 'pass',
          compositeFloorApplied: false,
        },
        tailoringPunchlist: [
          {
            id: 'punch-1',
            sourceCategory: 'functional_gap',
            title: 'Add Distributed Cache Experience',
            problem: 'Missing Redis mention',
            fixInstruction: 'Highlight Redis cluster management',
            suggestedContent: 'Led migration to Redis cluster handling 20k QPS',
            verifiedFactsCited: ['Redis cluster'],
            confidence: 0.95,
          },
        ],
      };

      const normalized = normalizeJobListing({ identityHash: 'sim-1', simulation: mockSim }, 'sim-1');
      expect(normalized.simulation).toBeDefined();
      expect(normalized.simulation?.verdict).toBe('direct_match');
      expect(normalized.simulation?.substantiveScore).toBe(88);
      expect(normalized.needsResimulation).toBe(false);
      expect(normalized.simulation?.tailoringPunchlist).toHaveLength(1);
    });

    it('getTrackedJobs normalizes legacy docs without fabrication and initializes simulationProgress', async () => {
      const mockLegacyListing = {
        identityHash: 'legacy-hash',
        candidateId: mockUserId,
        title: 'Infrastructure Architect',
        company: 'OldTech',
        stage: 'inbox',
        scoringDetails: {
          compositeScore: 76,
        },
      };

      mockCollection.get.mockResolvedValueOnce({
        empty: false,
        docs: [{ id: 'legacy-hash', data: () => mockLegacyListing }],
      });

      const jobs = await getTrackedJobs(mockUserId);
      expect(jobs).toHaveLength(1);
      const job = jobs[0];
      expect(job.simulation).toBeUndefined();
      expect(job.needsResimulation).toBe(true);
      expect(job.simulationProgress).toEqual(
        expect.objectContaining({
          completedPunchlistIds: [],
        }),
      );
    });
  });

  describe('Phase 6 US4: togglePunchlistItem (T026 / AGY-264 / T028 / AGY-266)', () => {
    it('throws when required arguments are missing', async () => {
      await expect(togglePunchlistItem('', mockJobHash, 'punch-1', true)).rejects.toThrow(
        'userId is required',
      );
      await expect(togglePunchlistItem(mockUserId, '', 'punch-1', true)).rejects.toThrow(
        'identityHash is required',
      );
      await expect(togglePunchlistItem(mockUserId, mockJobHash, '', true)).rejects.toThrow(
        'punchlistId is required',
      );
    });

    it('throws Job listing not found if document does not exist', async () => {
      mockDoc.get.mockResolvedValueOnce({ exists: false });

      await expect(
        togglePunchlistItem(mockUserId, mockJobHash, 'punch-1', true),
      ).rejects.toThrow('Job listing not found');
    });

    it('rejects toggle on mismatch listing', async () => {
      mockDoc.get.mockResolvedValueOnce({
        exists: true,
        data: () => ({
          identityHash: mockJobHash,
          simulation: {
            jobId: mockJobHash,
            verdict: 'mismatch',
            tailoringPunchlist: [],
          },
        }),
      });

      await expect(
        togglePunchlistItem(mockUserId, mockJobHash, 'punch-1', true),
      ).rejects.toThrow('Cannot toggle punchlist item on mismatch listing');
    });

    it('rejects toggle when punchlistId is not found on job listing', async () => {
      mockDoc.get.mockResolvedValueOnce({
        exists: true,
        data: () => ({
          identityHash: mockJobHash,
          simulation: {
            jobId: mockJobHash,
            verdict: 'direct_match',
            tailoringPunchlist: [{ id: 'punch-other' }],
          },
        }),
      });

      await expect(
        togglePunchlistItem(mockUserId, mockJobHash, 'punch-1', true),
      ).rejects.toThrow("Punchlist item 'punch-1' not found on job listing");
    });

    it('adds punchlistId to completedPunchlistIds when completed is true and updates timestamp', async () => {
      mockDoc.get.mockResolvedValueOnce({
        exists: true,
        data: () => ({
          identityHash: mockJobHash,
          simulation: {
            jobId: mockJobHash,
            verdict: 'direct_match',
            tailoringPunchlist: [{ id: 'punch-0' }, { id: 'punch-1' }],
          },
          simulationProgress: { completedPunchlistIds: ['punch-0'], updatedAt: '2026-10-10T00:00:00.000Z' },
        }),
      });
      mockDoc.set.mockResolvedValueOnce(undefined);

      const result = await togglePunchlistItem(mockUserId, mockJobHash, 'punch-1', true);

      expect(result.identityHash).toBe(mockJobHash);
      expect(result.simulationProgress.completedPunchlistIds).toEqual(['punch-0', 'punch-1']);
      expect(result.simulationProgress.updatedAt).toBeDefined();

      // Verify partial Firestore update with merge: true, without mutating simulation
      expect(mockDoc.set).toHaveBeenCalledTimes(1);
      const [savedPayload, setOptions] = mockDoc.set.mock.calls[0];
      expect(setOptions).toEqual({ merge: true });
      expect(savedPayload.simulationProgress).toEqual({
        completedPunchlistIds: ['punch-0', 'punch-1'],
        updatedAt: expect.any(String),
      });
      expect(savedPayload.lastUpdated).toBeDefined();
      expect(savedPayload.simulation).toBeUndefined(); // MUST NOT mutate simulation!
    });

    it('is idempotent when adding an already completed punchlistId', async () => {
      mockDoc.get.mockResolvedValueOnce({
        exists: true,
        data: () => ({
          identityHash: mockJobHash,
          simulation: {
            jobId: mockJobHash,
            verdict: 'direct_match',
            tailoringPunchlist: [{ id: 'punch-1' }],
          },
          simulationProgress: { completedPunchlistIds: ['punch-1'], updatedAt: '2026-10-10T00:00:00.000Z' },
        }),
      });
      mockDoc.set.mockResolvedValueOnce(undefined);

      const result = await togglePunchlistItem(mockUserId, mockJobHash, 'punch-1', true);
      expect(result.simulationProgress.completedPunchlistIds).toEqual(['punch-1']);
    });

    it('removes punchlistId from completedPunchlistIds when completed is false', async () => {
      mockDoc.get.mockResolvedValueOnce({
        exists: true,
        data: () => ({
          identityHash: mockJobHash,
          simulation: {
            jobId: mockJobHash,
            verdict: 'direct_match',
            tailoringPunchlist: [{ id: 'punch-1' }, { id: 'punch-2' }],
          },
          simulationProgress: {
            completedPunchlistIds: ['punch-1', 'punch-2'],
            updatedAt: '2026-10-10T00:00:00.000Z',
          },
        }),
      });
      mockDoc.set.mockResolvedValueOnce(undefined);

      const result = await togglePunchlistItem(mockUserId, mockJobHash, 'punch-1', false);

      expect(result.simulationProgress.completedPunchlistIds).toEqual(['punch-2']);
      expect(mockDoc.set).toHaveBeenCalledTimes(1);
      const [savedPayload, setOptions] = mockDoc.set.mock.calls[0];
      expect(setOptions).toEqual({ merge: true });
      expect(savedPayload.simulationProgress.completedPunchlistIds).toEqual(['punch-2']);
      expect(savedPayload.simulation).toBeUndefined();
    });
  });

  describe('Phase 7 US5: resimulateJobListing (T030 / AGY-268 / T033 / AGY-271)', () => {
    it('throws an error if userId is empty', async () => {
      await expect(resimulateJobListing('', mockJobHash)).rejects.toThrow(
        'userId is required to re-simulate job listing',
      );
    });

    it('throws an error if identityHash is empty', async () => {
      await expect(resimulateJobListing(mockUserId, '')).rejects.toThrow(
        'identityHash is required to re-simulate job listing',
      );
    });

    it('throws an error if job listing is not found', async () => {
      mockDoc.get.mockResolvedValueOnce({
        exists: false,
      });

      await expect(resimulateJobListing(mockUserId, mockJobHash)).rejects.toThrow(
        'Job listing not found',
      );
    });

    it('re-simulates job listing: overwrites simulation, updates cvVersionHash, resets completedPunchlistIds to []', async () => {
      const existingListing = {
        identityHash: mockJobHash,
        company: 'CloudScale AI',
        title: 'Staff Distributed Systems Engineer',
        normalizedTitle: 'staff distributed systems engineer',
        level: 'staff',
        applicationUrl: 'https://cloudscale.ai/jobs/101',
        descriptionText: 'Design and operate large-scale streaming systems.',
        simulation: {
          jobId: mockJobHash,
          verdict: 'adjacent_match',
          evaluationMode: 'full_jev',
          needsResimulation: true,
          substantiveScore: 68,
          functionalDepthLevel: 2,
          verdictRationale: 'Adjacent match: strong experience, some missing terms.',
          boardPlacementReason: 'Strong foundation in distributed systems.',
          dimensionalBreakdown: {
            roleAlignmentPoints: 35,
            functionalDepthPoints: 33,
            locationStatus: 'pass',
            compensationStatus: 'neutral',
          },
          atsScreenDiagnosis: {
            isVulnerable: true,
            missingKeywords: ['Kafka', 'Flink'],
            analogousBridges: [],
            guidance: 'Each is on the CV only if it is true of your work...',
          },
          tailoringPunchlist: [{ id: 'punch-old', stepNumber: 1, title: 'Old Step', description: 'Old' }],
          cvVersionHash: 'old-sha256-hash',
          simulatedAt: '2026-10-01T00:00:00.000Z',
          simulationVersion: 'jev-1.0.0',
        },
        simulationProgress: {
          completedPunchlistIds: ['punch-old'],
          updatedAt: '2026-10-02T00:00:00.000Z',
        },
      };

      mockDoc.get.mockResolvedValueOnce({
        exists: true,
        data: () => existingListing,
      });

      const updatedSimulation = {
        jobId: mockJobHash,
        verdict: 'direct_match',
        evaluationMode: 'full_jev',
        needsResimulation: false,
        substantiveScore: 88,
        functionalDepthLevel: 3,
        verdictRationale: 'Direct match: Candidate background directly satisfies requirements.',
        boardPlacementReason: 'Put on your board because your track record directly matches.',
        dimensionalBreakdown: {
          roleAlignmentPoints: 50,
          functionalDepthPoints: 38,
          locationStatus: 'pass',
          compensationStatus: 'pass',
        },
        atsScreenDiagnosis: {
          isVulnerable: false,
          missingKeywords: [],
          analogousBridges: [],
          guidance: 'Each is on the CV only if it is true of your work...',
        },
        tailoringPunchlist: [
          { id: 'punch-new-1', stepNumber: 1, title: 'Lead with scale metrics', description: 'Highlight scale' },
        ],
        cvVersionHash: 'updated-cv-sha256-hash',
        simulatedAt: '2026-10-18T10:00:00.000Z',
        simulationVersion: 'jev-1.0.0',
      };

      vi.mocked(simulateApplication).mockResolvedValueOnce(updatedSimulation as any);
      mockDoc.set.mockResolvedValueOnce(undefined);

      const result = await resimulateJobListing(mockUserId, mockJobHash);

      expect(result.identityHash).toBe(mockJobHash);
      expect(result.simulation).toEqual(updatedSimulation);
      expect(result.simulation.cvVersionHash).toBe('updated-cv-sha256-hash');
      // completedPunchlistIds must be reset to empty array!
      expect(result.simulationProgress.completedPunchlistIds).toEqual([]);
      expect(result.simulationProgress.updatedAt).toBeDefined();

      // Verify Firestore persistence call
      expect(mockDoc.set).toHaveBeenCalledTimes(1);
      const [savedPayload, setOptions] = mockDoc.set.mock.calls[0];
      expect(setOptions).toEqual({ merge: true });
      expect(savedPayload.simulation).toEqual(updatedSimulation);
      expect(savedPayload.simulationProgress.completedPunchlistIds).toEqual([]);
      expect(savedPayload.needsResimulation).toBe(false);
      expect(savedPayload.lastUpdated).toBeDefined();
    });
  });
});
