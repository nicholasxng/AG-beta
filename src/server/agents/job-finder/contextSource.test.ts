import { describe, it, expect, beforeEach, vi } from 'vitest';
import { jobFinderContextSource } from './contextSource.js';
import { adminDb } from '../../api/lib/firestore-admin.js';
import { MemoryService } from '../../api/memoryService.js';

vi.mock('../../api/memoryService.js', () => ({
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
});
