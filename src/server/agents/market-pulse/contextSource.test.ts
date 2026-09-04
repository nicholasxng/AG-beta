import { describe, it, expect, vi, beforeEach } from 'vitest';
import { PhemeContextSource } from './contextSource';

// Mock firestore admin
vi.mock('../../api/lib/firestore-admin', () => {
  return {
    adminDb: {
      doc: vi.fn(),
    },
  };
});

import { adminDb } from '../../api/lib/firestore-admin';

describe('PhemeContextSource (T008 & T009)', () => {
  let contextSource: PhemeContextSource;

  beforeEach(() => {
    vi.clearAllMocks();
    contextSource = new PhemeContextSource();
  });

  it('hydrates complete candidate context and marks isSparse=false', async () => {
    const mockUserData = {
      name: 'Alex Mercer',
      experience: [
        {
          id: 'exp-1',
          role: 'Staff Infrastructure TPM',
          company: 'Uber',
          period: '2022 - Present',
          active: true,
        },
      ],
      searchBrief: {
        targetCompanies: {
          similarTo: [{ text: 'Stripe', provenance: 'user' }],
          wouldLike: [{ text: 'Netflix', provenance: 'user' }, { text: 'ExcludedCorp', provenance: 'user' }],
          exclusions: [{ text: 'ExcludedCorp', provenance: 'user' }],
        },
        targetJobs: {
          exampleRoleTitles: [{ text: 'Staff Infrastructure TPM', provenance: 'user' }],
          levelFloor: { value: 'Staff' },
        },
        targetSectors: {
          ideal: [{ text: 'Developer Tools', provenance: 'user' }, { text: 'FinOps', provenance: 'user' }],
        },
      },
    };

    (adminDb.doc as any).mockReturnValue({
      get: vi.fn().mockResolvedValue({
        exists: true,
        data: () => mockUserData,
      }),
    });

    const context = await contextSource.hydrate('candidate-123');

    expect(context.candidateId).toBe('candidate-123');
    expect(context.candidateName).toBe('Alex Mercer');
    expect(context.targetCompanies).toEqual(['Stripe', 'Netflix']);
    expect(context.targetCompanies).not.toContain('ExcludedCorp');
    expect(context.curatedTopics).toContain('FinOps');
    expect(context.curatedTopics).toContain('Developer Tools');
    expect(context.primaryRole).toBe('Staff Infrastructure TPM');
    expect(context.seniorityLevel).toBe('Staff');
    expect(context.currentEmployer).toBe('Uber');
    expect(context.isSparse).toBe(false);
    expect(context.sparseReason).toBeNull();
  });

  it('flags isSparse=true when target companies are empty', async () => {
    const mockUserData = {
      searchBrief: {
        targetCompanies: {
          similarTo: [],
          wouldLike: [],
          exclusions: [],
        },
        targetJobs: {
          exampleRoleTitles: [{ text: 'Engineering Manager', provenance: 'user' }],
        },
      },
    };

    (adminDb.doc as any).mockReturnValue({
      get: vi.fn().mockResolvedValue({
        exists: true,
        data: () => mockUserData,
      }),
    });

    const context = await contextSource.hydrate('sparse-user-1');

    expect(context.isSparse).toBe(true);
    expect(context.sparseReason).toMatch(/target companies/i);
    expect(context.targetCompanies).toHaveLength(0);
  });

  it('flags isSparse=true when user profile document does not exist', async () => {
    (adminDb.doc as any).mockReturnValue({
      get: vi.fn().mockResolvedValue({
        exists: false,
      }),
    });

    const context = await contextSource.hydrate('non-existent-user');

    expect(context.isSparse).toBe(true);
    expect(context.sparseReason).toMatch(/profile not found/i);
  });

  it('flags isSparse=true when primary role cannot be determined', async () => {
    const mockUserData = {
      searchBrief: {
        targetCompanies: {
          wouldLike: [{ text: 'Apple' }],
        },
        targetJobs: {
          exampleRoleTitles: [],
        },
      },
    };

    (adminDb.doc as any).mockReturnValue({
      get: vi.fn().mockResolvedValue({
        exists: true,
        data: () => mockUserData,
      }),
    });

    const context = await contextSource.hydrate('no-role-user');

    expect(context.isSparse).toBe(true);
    expect(context.sparseReason).toMatch(/target role/i);
  });
});
