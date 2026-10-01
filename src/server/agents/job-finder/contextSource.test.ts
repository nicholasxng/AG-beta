import { describe, it, expect, beforeEach, vi } from 'vitest';
import { jobFinderContextSource, findActiveCandidatesWithBriefs, extractResumeFromExperience } from './contextSource';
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
    delete process.env.MEM0_ATLAS_API_KEY;
    await adminDb.doc(`user_profiles/${candidateId}`).delete();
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

    beforeEach(async () => {
      await adminDb.doc(`user_profiles/${candidate1}`).delete();
      await adminDb.doc(`user_profiles/${candidate2}`).delete();
      await adminDb.doc(`user_profiles/${candidateWithoutBrief}`).delete();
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

    it('returns empty array when no profiles have searchBrief', async () => {
      await adminDb.doc(`user_profiles/${candidateWithoutBrief}`).set({
        uid: candidateWithoutBrief,
      });

      const activeUids = await findActiveCandidatesWithBriefs();
      expect(activeUids).toEqual([]);
    });
  });

  describe('Resume Hydration & Experience Fallback', () => {
    it('hydrates resume directly from data.resume when present', async () => {
      await adminDb.doc(`user_profiles/${candidateId}`).set({
        uid: candidateId,
        resume: {
          role: 'Principal TPM',
          company: 'Tech Corp',
          period: '2020 - Present',
          bullets: ['Led enterprise migrations', 'Managed $10M budget'],
        },
      });

      const snapshot = await jobFinderContextSource.hydrate(candidateId);
      expect(snapshot.statusFlags.resume).toBe('present');
      expect(snapshot.resume?.role).toBe('Principal TPM');
      expect(snapshot.resume?.bullets).toHaveLength(2);
      expect(snapshot.degradedReasons).not.toContain('MISSING_RESUME');
    });

    it('synthesizes resume from data.experience when data.resume is absent', async () => {
      await adminDb.doc(`user_profiles/${candidateId}`).set({
        uid: candidateId,
        nextRole: 'Staff Technical Program Manager',
        searchBrief: {
          schemaVersion: 2,
          targetJobs: { exampleRoleTitles: [{ text: 'Staff Technical Program Manager', provenance: 'user' }] },
          location: { mustHave: [{ text: 'Remote', provenance: 'user' }] },
        },
        careerMemories: [
          { id: 'mem-1', memory: 'Prefers remote leadership roles', confidence: 0.9 },
        ],
        experience: [
          {
            id: '1',
            role: 'Extracted Experience',
            company: 'Analyzed from Resume',
            period: 'Past - Present',
            aiNote:
              'Google (Dec 2025 – Present): Technical Program Manager, Gemini Infrastructure. Scaled Gemini training infrastructure by 40%. Apple (Sep 2022 – May 2024): Senior Program Manager. Reduced sales motion cycles by 15%.',
          },
        ],
      });

      const snapshot = await jobFinderContextSource.hydrate(candidateId);
      expect(snapshot.statusFlags.resume).toBe('synthesized');
      expect(snapshot.degradedReasons).toContain('SYNTHESIZED_RESUME');
      expect(snapshot.isDegraded).toBe(false);
      expect(snapshot.resume?.role).toBe('Staff Technical Program Manager');
      expect(snapshot.resume?.company).toBe('Unspecified');
      expect(snapshot.resume?.period).toBe('Unspecified');
      expect(snapshot.resume?.bullets.length).toBeGreaterThanOrEqual(2);
      expect(snapshot.resume?.bullets[0]).toContain('Google');
      expect(snapshot.resume?.bullets[1]).toContain('Apple');
      expect(snapshot.degradedReasons).not.toContain('MISSING_RESUME');
    });

    it('does not flag isDegraded when resume is synthesized and other components are present', async () => {
      process.env.MEM0_ATLAS_API_KEY = 'mock-mem0-key';
      vi.mocked(MemoryService.getCareerMemories).mockResolvedValueOnce([
        { id: 'm1', memory: 'Prefers remote work', confidence: 0.9 },
      ]);

      await adminDb.doc(`user_profiles/${candidateId}`).set({
        uid: candidateId,
        searchBrief: {
          schemaVersion: 2,
          targetJobs: { exampleRoleTitles: [{ text: 'Staff Platform Engineer', provenance: 'user' }] },
          location: { mustHave: [{ text: 'Remote', provenance: 'user' }] },
        },
        experience: [
          {
            role: 'Senior Staff Engineer',
            company: 'TechCorp',
            period: '2021 - 2024',
            aiNote: 'Led core cloud infrastructure scaling across distributed clusters.',
          },
        ],
      });

      const snapshot = await jobFinderContextSource.hydrate(candidateId);
      expect(snapshot.statusFlags.resume).toBe('synthesized');
      expect(snapshot.statusFlags.searchBrief).toBe('present');
      expect(snapshot.statusFlags.memories).toBe('present');
      expect(snapshot.isDegraded).toBe(false);
      expect(snapshot.degradedReasons).toContain('SYNTHESIZED_RESUME');
      expect(snapshot.degradedReasons).not.toContain('MISSING_RESUME');
    });

    it('populates bullets from skills when raw resume has skills but no bullets', async () => {
      await adminDb.doc(`user_profiles/${candidateId}`).set({
        uid: candidateId,
        resume: {
          role: 'Full Stack Engineer',
          company: 'Acme',
          period: '2020 - 2023',
          skills: ['TypeScript', 'React', 'Node.js'],
        },
      });

      const snapshot = await jobFinderContextSource.hydrate(candidateId);
      expect(snapshot.statusFlags.resume).toBe('present');
      expect(snapshot.resume?.bullets).toEqual(['TypeScript', 'React', 'Node.js']);
    });

    it('marks resume missing when neither data.resume nor data.experience is present', async () => {
      await adminDb.doc(`user_profiles/${candidateId}`).set({
        uid: candidateId,
      });

      const snapshot = await jobFinderContextSource.hydrate(candidateId);
      expect(snapshot.statusFlags.resume).toBe('missing');
      expect(snapshot.resume).toBeNull();
      expect(snapshot.degradedReasons).toContain('MISSING_RESUME');
    });

    it('marks resume missing when data.resume is empty and contains no bullets, skills, or experience', async () => {
      await adminDb.doc(`user_profiles/${candidateId}`).set({
        uid: candidateId,
        resume: {
          role: 'Engineer',
          company: 'Acme',
        },
      });

      const snapshot = await jobFinderContextSource.hydrate(candidateId);
      expect(snapshot.statusFlags.resume).toBe('missing');
      expect(snapshot.degradedReasons).toContain('MISSING_RESUME');
      expect(snapshot.isDegraded).toBe(true);
    });

    it('extractResumeFromExperience handles raw string experience', () => {
      const res = extractResumeFromExperience('Senior TPM with 10 years experience leading cloud platforms.', {
        nextRole: 'Lead TPM',
      });
      expect(res).not.toBeNull();
      expect(res?.role).toBe('Lead TPM');
      expect(res?.company).toBe('Unspecified');
      expect(res?.period).toBe('Unspecified');
      expect(res?.bullets).toEqual(['Senior TPM with 10 years experience leading cloud platforms.']);
    });

    it('extractResumeFromExperience splits newline-separated bullets and strips markers', () => {
      const exp = [
        {
          id: '1',
          role: 'Staff Engineer',
          company: 'Acme Corp',
          period: '2021 - 2024',
          aiNote: '• Scaled distributed Redis cache to 50k QPS\n• Mentored 4 senior engineers\n- Led incident response',
        },
      ];
      const res = extractResumeFromExperience(exp);
      expect(res?.bullets).toEqual([
        'Scaled distributed Redis cache to 50k QPS',
        'Mentored 4 senior engineers',
        'Led incident response',
      ]);
      expect(res?.company).toBe('Acme Corp');
      expect(res?.period).toBe('2021 - 2024');
    });

    it('does not false-split ordinary sentences containing parenthetical dates without colons', () => {
      const exp = [
        {
          id: '1',
          role: 'Product Lead',
          company: 'Fintech Co',
          period: '2023 - Present',
          aiNote:
            'Delivered core payment reconciliation system ahead of schedule (Nov 2023). Managed integration with banking partners.',
        },
      ];
      const res = extractResumeFromExperience(exp);
      // Because there is no colon after (Nov 2023), it must NOT split into two fabricated roles
      expect(res?.bullets).toHaveLength(1);
      expect(res?.bullets[0]).toContain('Delivered core payment reconciliation');
      expect(res?.bullets[0]).toContain('Managed integration with banking partners');
    });

    it('extractResumeFromExperience gracefully preserves unstructured free text', () => {
      const exp = [
        {
          id: '1',
          role: 'Consultant',
          company: 'Self-employed',
          period: '2019 - Present',
          aiNote: 'Worked across multiple early stage startups advising on developer tooling and AI workflows.',
        },
      ];
      const res = extractResumeFromExperience(exp);
      expect(res?.bullets).toEqual([
        'Worked across multiple early stage startups advising on developer tooling and AI workflows.',
      ]);
    });
  });
});


