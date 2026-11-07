import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { jobFinderContextSource, findActiveCandidatesWithBriefs } from './contextSource';
import { adminDb } from '../../api/lib/firestore-admin';
import { MemoryService } from '../../api/memoryService';

vi.mock('../../api/memoryService', () => ({
  MemoryService: {
    getCareerMemories: vi.fn(),
    search: vi.fn(),
  },
}));

describe('JobFinderContextSource (T015 / Decision A8 / H1 PR #128 Fix)', () => {
  const candidateId = 'cand-ctx-test-101';

  beforeEach(async () => {
    vi.clearAllMocks();
    vi.stubEnv('MEM0_ATLAS_API_KEY', '');
    await adminDb.doc(`user_profiles/${candidateId}`).delete();
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('hydrates careerMemories directly from Firestore when present in user profile', async () => {
    await adminDb.doc(`user_profiles/${candidateId}`).set({
      uid: candidateId,
      onboardingCompleted: true,
      careerMemories: [
        {
          id: 'mem-fs-1',
          memory: 'Values asynchronous, documentation-first engineering cultures',
          category: 'Culture',
          sentiment: 'positive',
          confidence: 0.95,
        },
      ],
    });

    const snapshot = await jobFinderContextSource.hydrate(candidateId);
    expect(snapshot.statusFlags.memories).toBe('present');
    expect(snapshot.careerMemories).toHaveLength(1);
    expect(snapshot.careerMemories[0].memory).toContain('documentation-first');
    expect(MemoryService.getCareerMemories).not.toHaveBeenCalled();
  });

  it('falls back to Mem0 SaaS when Firestore careerMemories is absent/empty', async () => {
    process.env.MEM0_ATLAS_API_KEY = 'mock-mem0-key';

    // Profile has no careerMemories
    await adminDb.doc(`user_profiles/${candidateId}`).set({
      uid: candidateId,
      onboardingCompleted: true,
      searchBrief: {
        targetJobs: {
          exampleRoleTitles: [{ text: 'Technical Program Manager', provenance: 'user' }],
        },
      },
    });

    vi.mocked(MemoryService.getCareerMemories).mockResolvedValueOnce([
      {
        id: 'mem0-1',
        memory: 'Prefers remote work with minimal travel',
        category: 'WorkArrangement',
        sentiment: 'positive',
        confidence: 0.9,
      },
    ]);

    const snapshot = await jobFinderContextSource.hydrate(candidateId);
    expect(snapshot.statusFlags.memories).toBe('present');
    expect(snapshot.careerMemories).toHaveLength(1);
    expect(snapshot.careerMemories[0].memory).toBe('Prefers remote work with minimal travel');
    expect(MemoryService.getCareerMemories).toHaveBeenCalledWith(candidateId);
  });

  it('gracefully marks memories missing (failing open) when Mem0 returns no memories or fails', async () => {
    process.env.MEM0_ATLAS_API_KEY = 'mock-mem0-key';

    await adminDb.doc(`user_profiles/${candidateId}`).set({
      uid: candidateId,
      onboardingCompleted: true,
    });

    vi.mocked(MemoryService.getCareerMemories).mockResolvedValueOnce([]);

    const snapshot = await jobFinderContextSource.hydrate(candidateId);
    expect(snapshot.statusFlags.memories).toBe('missing');
    expect(snapshot.isDegraded).toBe(true);
    expect(snapshot.degradedReasons).toContain('MISSING_MEMORIES');
    expect(snapshot.careerMemories).toHaveLength(0);
  });

  it('gracefully handles Mem0 errors without throwing, marking memories missing', async () => {
    process.env.MEM0_ATLAS_API_KEY = 'mock-mem0-key';

    await adminDb.doc(`user_profiles/${candidateId}`).set({
      uid: candidateId,
      onboardingCompleted: true,
    });

    vi.mocked(MemoryService.getCareerMemories).mockRejectedValueOnce(new Error('Mem0 API Timeout'));

    const snapshot = await jobFinderContextSource.hydrate(candidateId);
    expect(snapshot.statusFlags.memories).toBe('missing');
    expect(snapshot.isDegraded).toBe(true);
    expect(snapshot.degradedReasons).toContain('MISSING_MEMORIES');
  });

  describe('findActiveCandidatesWithBriefs (AGY-184 / T072)', () => {
    const candidate1 = 'cand-sweep-1';
    const candidate2 = 'cand-sweep-2';
    const candidateWithoutBrief = 'cand-no-brief';
    const checkpointOnlyCandidate = 'cand-checkpoint-only';

    beforeEach(async () => {
      await adminDb.doc(`user_profiles/${candidate1}`).delete();
      await adminDb.doc(`user_profiles/${candidate2}`).delete();
      await adminDb.doc(`user_profiles/${candidateWithoutBrief}`).delete();
      await adminDb.doc(`user_profiles/${checkpointOnlyCandidate}`).delete();
      await adminDb.doc(`checkpoints/${checkpointOnlyCandidate}`).delete();
    });

    it('returns candidate IDs only for profiles possessing an active searchBrief', async () => {
      await adminDb.doc(`user_profiles/${candidate1}`).set({
        uid: candidate1,
        searchBrief: {
          targetJobs: { exampleRoleTitles: [{ text: 'Staff Engineer' }] },
        },
      });

      await adminDb.doc(`user_profiles/${candidate2}`).set({
        uid: candidate2,
        searchBrief: {
          targetJobs: { exampleRoleTitles: [{ text: 'Principal Engineer' }] },
        },
      });

      await adminDb.doc(`user_profiles/${candidateWithoutBrief}`).set({
        uid: candidateWithoutBrief,
        onboardingCompleted: false,
      });

      const activeUids = await findActiveCandidatesWithBriefs();
      expect(activeUids).toContain(candidate1);
      expect(activeUids).toContain(candidate2);
      expect(activeUids).not.toContain(candidateWithoutBrief);
    });

    it('includes a COMPLETE checkpoint profile even when user_profiles has no brief', async () => {
      await adminDb.doc(`checkpoints/${checkpointOnlyCandidate}`).set({
        checkpointData: JSON.stringify({
          channel_values: {
            profile: {
              name: 'Checkpoint Only',
              status: 'COMPLETE',
              searchBrief: {
                schemaVersion: 2,
                targetJobs: { exampleRoleTitles: [{ text: 'Technical Program Manager' }] },
              },
            },
          },
        }),
      });

      const activeUids = await findActiveCandidatesWithBriefs();
      expect(activeUids).toContain(checkpointOnlyCandidate);
    });

    it('keeps user_profiles candidates when the checkpoint scan fails', async () => {
      await adminDb.doc(`user_profiles/${candidate1}`).set({
        uid: candidate1,
        searchBrief: {
          targetJobs: { exampleRoleTitles: [{ text: 'Staff Engineer' }] },
        },
      });

      const originalCollection = adminDb.collection;
      const spy = vi.spyOn(adminDb, 'collection').mockImplementation(((path: string) => {
        if (path === 'checkpoints') {
          throw new Error('checkpoint read failed');
        }
        return originalCollection(path);
      }) as any);

      const activeUids = await findActiveCandidatesWithBriefs();
      expect(activeUids).toContain(candidate1);
      spy.mockRestore();
    });

    it('returns empty array when no profiles have searchBrief', async () => {
      await adminDb.doc(`user_profiles/${candidateWithoutBrief}`).set({
        uid: candidateWithoutBrief,
      });

      const activeUids = await findActiveCandidatesWithBriefs();
      expect(activeUids).toEqual([]);
    });
  });


  describe('Hydration Coverage Additions', () => {
    const cid = 'cand-ctx-cov-102';

    beforeEach(async () => {
      vi.clearAllMocks();
      vi.stubEnv('MEM0_ATLAS_API_KEY', '');
      await adminDb.doc(`user_profiles/${cid}`).delete();
    });

    afterEach(() => {
      vi.unstubAllEnvs();
    });

    it('Tests: Fallback hydration handles missing searchBrief completely', async () => {
      await adminDb.doc(`user_profiles/${cid}`).set({
        uid: cid,
        onboardingCompleted: true,
        resume: { role: 'Lead Developer' },
        memories: [{ text: 'Loves testing' }]
      });

      const snapshot = await jobFinderContextSource.hydrate(cid);
      expect(snapshot.statusFlags.searchBrief).toBe('missing');
      expect(snapshot.degradedReasons).toContain('MISSING_SEARCH_BRIEF');
      expect(snapshot.searchBrief.targetJobs?.exampleRoleTitles?.[0]?.text).toBe('Lead Developer');
      expect(snapshot.statusFlags.memories).toBe('present');
      expect(snapshot.careerMemories).toHaveLength(1);
      expect(snapshot.careerMemories[0].memory).toBe('Loves testing');
    });

    it('Tests: Handles database error during user profile fetch', async () => {
      const errorMock = vi.spyOn(adminDb, 'doc').mockImplementationOnce(() => {
        throw new Error('Firestore timeout error');
      });

      const snapshot = await jobFinderContextSource.hydrate(cid);
      expect(snapshot.statusFlags.searchBrief).toBe('failed');
      expect(snapshot.degradedReasons).toContain('HYDRATION_FAILED');

      errorMock.mockRestore();
    });

    it('Tests: Handles unhandled rejected promises from adminDb with findActiveCandidatesWithBriefs', async () => {
      const errorMock = vi.spyOn(adminDb, 'collection').mockImplementationOnce(() => {
        throw new Error('Firestore timeout active');
      });
      const activeUids = await findActiveCandidatesWithBriefs();
      expect(activeUids).toEqual([]);
      errorMock.mockRestore();
    });

    it('Tests: Fallback hydration handles array-based memories fallback', async () => {
      await adminDb.doc(`user_profiles/${cid}`).set({
        uid: cid,
        onboardingCompleted: true,
        resume: { role: 'Software Engineer' },
        searchBrief: { targetJobs: { exampleRoleTitles: [{ text: 'Software Engineer' }] } },
        memories: ['Loves testing', { memory: 'Good communicator' }]
      });

      const snapshot = await jobFinderContextSource.hydrate(cid);
      expect(snapshot.statusFlags.memories).toBe('present');
      expect(snapshot.careerMemories).toHaveLength(2);
      expect(snapshot.careerMemories[0].memory).toBe('Loves testing');
      expect(snapshot.careerMemories[1].memory).toBe('Good communicator');
    });

    it('Tests: Fallback hydration handles levelFloor for title extraction', async () => {
      await adminDb.doc(`user_profiles/${cid}`).set({
        uid: cid,
        onboardingCompleted: true,
        resume: {},
        searchBrief: { targetJobs: { exampleRoleTitles: [], levelFloor: { value: 'Staff TPM' } } },
      });

      const snapshot = await jobFinderContextSource.hydrate(cid);
      expect(snapshot.searchBrief.targetJobs?.exampleRoleTitles?.[0]?.text).toBe('Staff Technical Program Manager');
    });

    it('Tests: Fallback hydration handles narrative text for title extraction', async () => {
      await adminDb.doc(`user_profiles/${cid}`).set({
        uid: cid,
        onboardingCompleted: true,
        resume: {},
        searchBrief: { targetJobs: { exampleRoleTitles: [], narrative: { text: 'I am a Principal Engineering Manager' } } },
      });

      const snapshot = await jobFinderContextSource.hydrate(cid);
      expect(snapshot.searchBrief.targetJobs?.exampleRoleTitles?.[0]?.text).toBe('Principal Engineering Manager');
    });

    it('Tests: Fallback hydration handles experience string for title extraction', async () => {
      await adminDb.doc(`user_profiles/${cid}`).set({
        uid: cid,
        onboardingCompleted: true,
        resume: {},
        experience: 'Worked as a Lead Program Manager previously',
        searchBrief: { targetJobs: { exampleRoleTitles: [] } },
      });

      const snapshot = await jobFinderContextSource.hydrate(cid);
      expect(snapshot.searchBrief.targetJobs?.exampleRoleTitles?.[0]?.text).toBe('Lead Program Manager');
    });
  });

  describe('Checkpoint fallback and brief normalization', () => {
    const cid = 'cand-checkpoint-fallback-103';

    beforeEach(async () => {
      vi.clearAllMocks();
      vi.stubEnv('MEM0_ATLAS_API_KEY', '');
      await adminDb.doc(`user_profiles/${cid}`).delete();
      await adminDb.doc(`checkpoints/${cid}`).delete();
    });

    afterEach(() => {
      vi.unstubAllEnvs();
    });

    it('hydrates a completed profile from the checkpoint and self-heals user_profiles', async () => {
      await adminDb.doc(`user_profiles/${cid}`).set({
        name: 'Nicholas Ng',
        status: 'VERIFYING',
      });
      await adminDb.doc(`checkpoints/${cid}`).set({
        checkpointData: JSON.stringify({
          v: 4,
          channel_values: {
            profile: {
              name: 'Nicholas Ng',
              status: 'COMPLETE',
              nextRole: {
                floor_title: 'Technical Program Manager',
                target_title_two_years: 'Lead/Group Program Manager',
              },
              searchBrief: {
                schemaVersion: 2,
                targetJobs: { exampleRoleTitles: [] },
                targetCompanies: {
                  wouldLike: [{ text: 'Stripe', provenance: 'user' }],
                  similarTo: [],
                  exclusions: [],
                },
              },
              skills: ['Program Management'],
              experience: [{ role: 'Technical Program Manager', company: 'Acme', period: '2020 - 2024' }],
            },
            resumeText: 'Nicholas Ng\nTechnical Program Manager\n- Led cross-team programs',
          },
        }),
      });

      const snapshot = await jobFinderContextSource.hydrate(cid);
      expect(snapshot.statusFlags.searchBrief).toBe('present');
      expect(snapshot.statusFlags.resume).toBe('present');
      expect(snapshot.searchBrief.targetJobs?.exampleRoleTitles?.[0]?.text).toBe('Technical Program Manager');
      expect(snapshot.resume?.bullets.join(' ')).toContain('cross-team programs');

      const healed = await adminDb.doc(`user_profiles/${cid}`).get();
      const healedData = healed.data() as any;
      // The write path materializes legacy shapes (nextRole -> example titles)
      // while the checkpoint remains the raw source of truth.
      expect(healedData.searchBrief.targetJobs.exampleRoleTitles.map((s: any) => s.text)).toEqual([
        'Technical Program Manager',
        'Lead/Group Program Manager',
      ]);
      expect(healedData.resume.role).toBe('Technical Program Manager');
      expect(healedData.resume.bullets.join(' ')).toContain('cross-team programs');
      expect(healedData.status).toBe('COMPLETE');
      expect(healedData.nextRole).toBe('Technical Program Manager');
      expect(healedData.skills).toEqual(['Program Management']);
      expect(healedData.experience).toBe(
        JSON.stringify([{ role: 'Technical Program Manager', company: 'Acme', period: '2020 - 2024' }]),
      );

      // A second hydrate must not lose the role now that the read model is
      // complete and the checkpoint fallback is skipped.
      const secondSnapshot = await jobFinderContextSource.hydrate(cid);
      expect(secondSnapshot.searchBrief.targetJobs?.exampleRoleTitles?.[0]?.text).toBe('Technical Program Manager');
    });

    it('heals a stale VERIFYING status when the brief and resume already exist', async () => {
      await adminDb.doc(`user_profiles/${cid}`).set({
        name: 'Nicholas Ng',
        status: 'VERIFYING',
        searchBrief: {
          schemaVersion: 2,
          targetJobs: { exampleRoleTitles: [] },
        },
        resume: { role: 'Technical Program Manager', company: '', period: '', bullets: [] },
      });
      await adminDb.doc(`checkpoints/${cid}`).set({
        checkpointData: JSON.stringify({
          channel_values: {
            profile: {
              name: 'Nicholas Ng',
              status: 'COMPLETE',
              nextRole: 'Lead/Group Program Manager',
              searchBrief: {
                schemaVersion: 2,
                targetJobs: { exampleRoleTitles: [] },
              },
            },
          },
        }),
      });

      const snapshot = await jobFinderContextSource.hydrate(cid);
      expect(snapshot.searchBrief.targetJobs?.exampleRoleTitles?.[0]?.text).toBe('Lead/Group Program Manager');

      const healed = await adminDb.doc(`user_profiles/${cid}`).get();
      const healedData = healed.data() as any;
      expect(healedData.status).toBe('COMPLETE');
      expect(healedData.nextRole).toBe('Lead/Group Program Manager');
      // Existing fields are preserved.
      expect(healedData.resume.role).toBe('Technical Program Manager');
    });

    it('does not promote the Candidate resume fallback into a role title', async () => {
      await adminDb.doc(`user_profiles/${cid}`).set({
        status: 'COMPLETE',
        searchBrief: {
          schemaVersion: 2,
          targetJobs: { exampleRoleTitles: [] },
        },
        resumeText: 'Accomplished professional with 12 years of experience leading cross-functional initiatives.',
      });

      const snapshot = await jobFinderContextSource.hydrate(cid);
      expect(snapshot.resume?.role).toBe('Candidate');
      expect(snapshot.searchBrief.targetJobs?.exampleRoleTitles).toEqual([]);
    });

    it('does not heal an in-progress checkpoint profile', async () => {
      await adminDb.doc(`checkpoints/${cid}`).set({
        checkpointData: JSON.stringify({
          channel_values: {
            profile: {
              name: 'In Progress',
              status: 'VERIFYING',
              searchBrief: {
                schemaVersion: 2,
                targetJobs: { exampleRoleTitles: [{ text: 'Technical Program Manager' }] },
              },
            },
            resumeText: 'In-progress resume',
          },
        }),
      });

      const snapshot = await jobFinderContextSource.hydrate(cid);
      expect(snapshot.statusFlags.searchBrief).toBe('missing');

      const profileDoc = await adminDb.doc(`user_profiles/${cid}`).get();
      expect(profileDoc.exists).toBe(false);
    });

    it('normalizes a nextRole object and removes company JSON blobs', async () => {
      await adminDb.doc(`user_profiles/${cid}`).set({
        status: 'COMPLETE',
        nextRole: {
          floor_title: 'Technical Program Manager',
          target_title_two_years: 'Lead/Group Program Manager',
        },
        searchBrief: {
          schemaVersion: 2,
          targetJobs: { exampleRoleTitles: [] },
          targetCompanies: {
            wouldLike: [
              { text: '{"primary_preference":"growth","least_preferred":"enterprise"}', provenance: 'ai' },
              { text: 'Stripe', provenance: 'user' },
            ],
            similarTo: [],
            exclusions: [],
          },
        },
        resumeText: 'Technical Program Manager with platform experience',
      });

      const snapshot = await jobFinderContextSource.hydrate(cid);
      expect(snapshot.searchBrief.targetJobs?.exampleRoleTitles?.length).toBeGreaterThan(0);
      expect(snapshot.searchBrief.targetCompanies?.wouldLike).toHaveLength(1);
      expect(snapshot.searchBrief.targetCompanies?.wouldLike?.[0]?.text).toBe('Stripe');
    });
  });
});
