import { describe, it, expect, vi, beforeEach } from 'vitest';
import { distillFeedback } from './feedbackDistiller';
import { adminDb } from './lib/firestore-admin';
import { MemoryService } from './memoryService';
import { TrackedJobApplication, ArchiveFeedback } from '../../shared/types';

vi.mock('./lib/firestore-admin', () => ({
  adminDb: {
    collection: vi.fn(),
  },
}));

vi.mock('./memoryService', () => ({
  MemoryService: {
    add: vi.fn().mockResolvedValue(undefined),
  },
}));

describe('feedbackDistiller (US4 / T020)', () => {
  const mockUserId = 'user-test-456';
  let mockUserDocGet: any;
  let mockUserDocSet: any;
  let mockUserProfile: any;

  const baseJob: TrackedJobApplication = {
    identityHash: 'job-hash-1',
    candidateId: mockUserId,
    title: 'Senior Systems Architect',
    normalizedTitle: 'senior systems architect',
    company: 'Palantir',
    location: {
      city: 'Palo Alto',
      state: 'CA',
      country: 'USA',
      isRemote: false,
      arrangement: 'onsite',
    },
    level: 'senior',
    applicationUrl: 'https://example.com/apply',
    canonicalUrl: 'https://example.com/canonical',
    source: {
      type: 'DIRECT_ATS',
      sourcePlatform: 'greenhouse',
    },
    publishedAt: '2026-08-01T00:00:00Z',
    retrievedAt: '2026-08-01T00:00:00Z',
    verifiedAt: '2026-08-01T00:00:00Z',
    descriptionText: 'Building defense analytics pipelines in Java and C++.',
    stage: 'inbox',
    presentationStatus: 'PRESENTED',
    backgroundFit: {
      strengths: ['Enterprise distributed systems'],
      gaps: ['C++', 'Defense clearance'],
    },
    publishedSalary: {
      raw: '$170,000 - $210,000',
    },
  };

  beforeEach(() => {
    vi.clearAllMocks();

    mockUserProfile = {
      searchBrief: {
        schemaVersion: 2,
        targetCompanies: { similarTo: [], wouldLike: [], exclusions: [] },
        location: { mustHave: [], wouldLike: [], exclusions: [] },
        skillsAndTools: { wantsToWorkWith: [], exclusions: [] },
        targetJobs: { exampleRoleTitles: [], exclusions: [] },
        compensation: { minimum: undefined, expected: [] },
      },
    };

    mockUserDocGet = vi.fn().mockResolvedValue({
      exists: true,
      data: () => mockUserProfile,
    });
    mockUserDocSet = vi.fn().mockResolvedValue(undefined);

    vi.mocked(adminDb.collection).mockReturnValue({
      doc: vi.fn().mockReturnValue({
        get: mockUserDocGet,
        set: mockUserDocSet,
      }),
    } as any);
  });

  it('skips distillation if permanentDelete is true', async () => {
    const feedback: ArchiveFeedback = {
      reasonChips: ['company'],
      updateMemory: true,
      permanentDelete: true,
    };

    const result = await distillFeedback(mockUserId, baseJob, feedback);

    expect(result.memoryUpdated).toBe(false);
    expect(result.exclusionsAppended).toHaveLength(0);
    expect(mockUserDocSet).not.toHaveBeenCalled();
    expect(MemoryService.add).not.toHaveBeenCalled();
  });

  it('skips distillation if updateMemory is false', async () => {
    const feedback: ArchiveFeedback = {
      reasonChips: ['company', 'tech'],
      note: 'Not interested at all',
      updateMemory: false,
      permanentDelete: false,
    };

    const result = await distillFeedback(mockUserId, baseJob, feedback);

    expect(result.memoryUpdated).toBe(false);
    expect(result.exclusionsAppended).toHaveLength(0);
    expect(mockUserDocSet).not.toHaveBeenCalled();
    expect(MemoryService.add).not.toHaveBeenCalled();
  });

  it('appends company exclusion to SearchBrief.targetCompanies.exclusions', async () => {
    const feedback: ArchiveFeedback = {
      reasonChips: ['company'],
      updateMemory: true,
      permanentDelete: false,
    };

    const result = await distillFeedback(mockUserId, baseJob, feedback);

    expect(result.memoryUpdated).toBe(true);
    expect(result.exclusionsAppended).toContain('Palantir');
    expect(mockUserDocSet).toHaveBeenCalledWith(
      expect.objectContaining({
        searchBrief: expect.objectContaining({
          targetCompanies: expect.objectContaining({
            exclusions: expect.arrayContaining([
              expect.objectContaining({
                text: 'Palantir',
                provenance: 'user',
              }),
            ]),
          }),
        }),
      }),
      { merge: true },
    );
  });

  it('deduplicates company exclusions if already present in SearchBrief', async () => {
    mockUserProfile.searchBrief.targetCompanies.exclusions = [
      { text: 'palantir', provenance: 'user' },
    ];

    const feedback: ArchiveFeedback = {
      reasonChips: ['company'],
      updateMemory: true,
      permanentDelete: false,
    };

    const result = await distillFeedback(mockUserId, baseJob, feedback);

    expect(result.exclusionsAppended).not.toContain('Palantir');
    expect(mockUserDocSet).not.toHaveBeenCalled();
  });

  it('appends location exclusion to SearchBrief.location.exclusions for onsite roles', async () => {
    const feedback: ArchiveFeedback = {
      reasonChips: ['location'],
      updateMemory: true,
      permanentDelete: false,
    };

    const result = await distillFeedback(mockUserId, baseJob, feedback);

    expect(result.memoryUpdated).toBe(true);
    expect(result.exclusionsAppended).toEqual(
      expect.arrayContaining(['Palo Alto', 'Palo Alto, CA', 'Onsite']),
    );
    expect(mockUserDocSet).toHaveBeenCalledWith(
      expect.objectContaining({
        searchBrief: expect.objectContaining({
          location: expect.objectContaining({
            exclusions: expect.arrayContaining([
              expect.objectContaining({ text: 'Palo Alto' }),
              expect.objectContaining({ text: 'Palo Alto, CA' }),
              expect.objectContaining({ text: 'Onsite' }),
            ]),
          }),
        }),
      }),
      { merge: true },
    );

  });

  it('appends background fit gaps to skillsAndTools.exclusions when tech chip is selected', async () => {
    const feedback: ArchiveFeedback = {
      reasonChips: ['tech'],
      updateMemory: true,
      permanentDelete: false,
    };

    const result = await distillFeedback(mockUserId, baseJob, feedback);

    expect(result.memoryUpdated).toBe(true);
    expect(result.exclusionsAppended).toContain('C++');
    expect(result.exclusionsAppended).toContain('Defense clearance');
    expect(mockUserDocSet).toHaveBeenCalledWith(
      expect.objectContaining({
        searchBrief: expect.objectContaining({
          skillsAndTools: expect.objectContaining({
            exclusions: expect.arrayContaining([
              expect.objectContaining({ text: 'C++' }),
              expect.objectContaining({ text: 'Defense clearance' }),
            ]),
          }),
        }),
      }),
      { merge: true },
    );
  });

  it('does NOT write ATS missingKeywords to skillsAndTools.exclusions when tech chip is selected', async () => {
    const jobWithAts: TrackedJobApplication = {
      ...baseJob,
      backgroundFit: undefined,
      simulation: {
        simulationId: 'sim-1',
        candidateId: mockUserId,
        jobIdentityHash: baseJob.identityHash,
        targetRoleTitle: baseJob.title,
        targetCompany: baseJob.company,
        simulatedAt: '2026-08-01T00:00:00Z',
        overallMatchScore: 65,
        qualificationTier: 'stretch',
        evaluationMode: 'full_jev',
        needsResimulation: false,
        atsScreenDiagnosis: {
          isVulnerable: true,
          missingKeywords: ['Kafka', 'Redis'],
          analogousBridges: [],
          guidance: 'Add Kafka to CV',
        },
      } as any,
    };

    const feedback: ArchiveFeedback = {
      reasonChips: ['tech'],
      updateMemory: true,
      permanentDelete: false,
    };

    const result = await distillFeedback(mockUserId, jobWithAts, feedback);

    expect(result.exclusionsAppended).not.toContain('Kafka');
    expect(result.exclusionsAppended).not.toContain('Redis');
  });

  it('falls back to keyRequirements (first three) when backgroundFit gaps are absent and tech chip is selected', async () => {
    const jobWithRequirements = {
      ...baseJob,
      backgroundFit: undefined,
      keyRequirements: ['Rust', 'Erlang', 'Haskell', 'OCaml'],
    } as any;

    const feedback: ArchiveFeedback = {
      reasonChips: ['tech'],
      updateMemory: true,
      permanentDelete: false,
    };

    const result = await distillFeedback(mockUserId, jobWithRequirements, feedback);

    expect(result.exclusionsAppended).toEqual(['Rust', 'Erlang', 'Haskell']);
    expect(result.exclusionsAppended).not.toContain('OCaml');
  });

  it('routes closed chip to dismissal status only without mutating SearchBrief or Mem0', async () => {
    const feedback: ArchiveFeedback = {
      reasonChips: ['closed'],
      updateMemory: true,
      permanentDelete: false,
    };

    const result = await distillFeedback(mockUserId, baseJob, feedback);

    expect(result.memoryUpdated).toBe(false);
    expect(result.exclusionsAppended).toHaveLength(0);
    expect(mockUserDocSet).not.toHaveBeenCalled();
    expect(MemoryService.add).not.toHaveBeenCalled();
  });

  it('routes subjective nuance (level, culture, note) to Mem0 via MemoryService.add', async () => {
    const feedback: ArchiveFeedback = {
      reasonChips: ['culture', 'level'],
      note: 'Not interested in government contracts or rigid hierarchy',
      updateMemory: true,
      permanentDelete: false,
    };

    const result = await distillFeedback(mockUserId, baseJob, feedback);

    expect(result.memoryUpdated).toBe(true);
    expect(MemoryService.add).toHaveBeenCalledWith(
      mockUserId,
      expect.arrayContaining([
        expect.objectContaining({
          role: 'user',
          content: expect.stringContaining('culture'),
        }),
        expect.objectContaining({
          role: 'user',
          content: expect.stringContaining('role level'),
        }),
        expect.objectContaining({
          role: 'user',
          content: expect.stringContaining('government contracts or rigid hierarchy'),
        }),
      ]),
      expect.objectContaining({
        metadata: expect.objectContaining({
          category: 'Dealbreaker',
          sentiment: 'negative',
          identityHash: 'job-hash-1',
        }),
      }),
    );
  });

  it('deduplicates legacy plain string-typed exclusions in SearchBrief (M2)', async () => {

    mockUserProfile.searchBrief.targetCompanies.exclusions = ['palantir' as any];

    const feedback: ArchiveFeedback = {
      reasonChips: ['company'],
      updateMemory: true,
      permanentDelete: false,
    };

    const result = await distillFeedback(mockUserId, baseJob, feedback);

    expect(result.exclusionsAppended).not.toContain('Palantir');
    expect(mockUserDocSet).not.toHaveBeenCalled();
  });

  it('routes comp chip to Mem0 dealbreaker memory without SearchBrief mutation (m1)', async () => {
    const feedback: ArchiveFeedback = {
      reasonChips: ['comp'],
      updateMemory: true,
      permanentDelete: false,
    };

    const result = await distillFeedback(mockUserId, baseJob, feedback);

    expect(result.memoryUpdated).toBe(true);
    expect(result.exclusionsAppended).toHaveLength(0);
    expect(mockUserDocSet).not.toHaveBeenCalled();
    expect(MemoryService.add).toHaveBeenCalledWith(
      mockUserId,
      expect.arrayContaining([
        expect.objectContaining({
          role: 'user',
          content: expect.stringContaining('$170,000 - $210,000'),
        }),
      ]),
      expect.any(Object),
    );
  });

  it('fails open when MemoryService.add throws, completing archive without crashing (B1)', async () => {
    vi.mocked(MemoryService.add).mockRejectedValueOnce(new Error('Mem0 API 429 Too Many Requests'));

    const feedback: ArchiveFeedback = {
      reasonChips: ['culture'],
      updateMemory: true,
      permanentDelete: false,
    };

    const result = await distillFeedback(mockUserId, baseJob, feedback);

    expect(result.memoryUpdated).toBe(false);
    expect(result.exclusionsAppended).toHaveLength(0);
  });
});

