import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { searchWithExa, resolveExaConstructor } from './exaClient';

describe('exaClient', () => {
  const originalEnv = process.env.EXA_API_KEY;

  beforeEach(() => {
    delete process.env.EXA_API_KEY;
  });

  afterEach(() => {
    if (originalEnv) {
      process.env.EXA_API_KEY = originalEnv;
    } else {
      delete process.env.EXA_API_KEY;
    }
  });

  it('returns empty array when API key is missing and no customClient provided', async () => {
    const results = await searchWithExa('software engineer remote');
    expect(results).toEqual([]);
  });

  describe('resolveExaConstructor', () => {
    class FakeExa {
      constructor(public apiKey: string) {}
    }

    it('prefers the named Exa export used by the CJS bundle', () => {
      expect(resolveExaConstructor({ default: FakeExa }, FakeExa)).toBe(FakeExa);
    });

    it('falls back to the default or Exa property for alternate module shapes', () => {
      expect(resolveExaConstructor({ default: FakeExa }, null)).toBe(FakeExa);
      expect(resolveExaConstructor({ Exa: FakeExa }, null)).toBe(FakeExa);
    });
  });

  it('executes search with custom client and maps results correctly', async () => {
    const mockCustomClient = {
      searchAndContents: vi.fn().mockResolvedValue({
        results: [
          {
            id: 'res-1',
            url: 'https://boards.greenhouse.io/stripe/jobs/101',
            title: 'Staff Engineer - Stripe',
            text: 'Stripe is looking for a Staff Engineer...',
            publishedDate: '2026-08-30T00:00:00.000Z',
            author: 'Stripe Recruiting',
            score: 0.95,
          },
        ],
      }),
    };

    const results = await searchWithExa(
      'staff engineer stripe',
      { daysBack: 15 },
      mockCustomClient as any
    );

    expect(results).toHaveLength(1);
    expect(results[0]).toEqual({
      id: 'res-1',
      url: 'https://boards.greenhouse.io/stripe/jobs/101',
      title: 'Staff Engineer - Stripe',
      text: 'Stripe is looking for a Staff Engineer...',
      publishedDate: '2026-08-30T00:00:00.000Z',
      author: 'Stripe Recruiting',
      score: 0.95,
    });

    expect(mockCustomClient.searchAndContents).toHaveBeenCalledWith(
      'staff engineer stripe',
      expect.objectContaining({
        type: 'neural',
        numResults: 10,
        text: { maxCharacters: 3000 },
      })
    );
  });

  it('defaults numResults to 10 to stay within base pricing tier (AGY-193)', async () => {
    const mockCustomClient = {
      searchAndContents: vi.fn().mockResolvedValue({ results: [] }),
    };

    await searchWithExa('engineer', {}, mockCustomClient as any);

    expect(mockCustomClient.searchAndContents).toHaveBeenCalledWith(
      'engineer',
      expect.objectContaining({ numResults: 10 })
    );
  });

  it('passes an explicit lite search type through', async () => {
    const mockCustomClient = {
      searchAndContents: vi.fn().mockResolvedValue({ results: [] }),
    };

    await searchWithExa('engineer', { type: 'lite' }, mockCustomClient as any);

    expect(mockCustomClient.searchAndContents).toHaveBeenCalledWith(
      'engineer',
      expect.objectContaining({ type: 'lite' })
    );
  });

  it('does not send useAutoprompt by default, preserving Exa provider defaults', async () => {
    const mockCustomClient = {
      searchAndContents: vi.fn().mockResolvedValue({ results: [] }),
    };

    await searchWithExa('engineer', {}, mockCustomClient as any);
    const callArgs = mockCustomClient.searchAndContents.mock.calls[0][1];
    expect(callArgs.useAutoprompt).toBeUndefined();

    await searchWithExa('engineer', { useAutoprompt: false }, mockCustomClient as any);
    const secondCallArgs = mockCustomClient.searchAndContents.mock.calls[1][1];
    expect(secondCallArgs.useAutoprompt).toBe(false);
  });

  it('clamps numResults > 10 to 10 when allowMeteredOverage is false/omitted (AGY-193)', async () => {
    const mockCustomClient = {
      searchAndContents: vi.fn().mockResolvedValue({ results: [] }),
    };

    await searchWithExa('engineer', { numResults: 25 }, mockCustomClient as any);

    expect(mockCustomClient.searchAndContents).toHaveBeenCalledWith(
      'engineer',
      expect.objectContaining({ numResults: 10 })
    );
  });

  it('permits numResults > 10 when allowMeteredOverage: true', async () => {
    const mockCustomClient = {
      searchAndContents: vi.fn().mockResolvedValue({ results: [] }),
    };

    await searchWithExa(
      'engineer',
      { numResults: 25, allowMeteredOverage: true },
      mockCustomClient as any
    );

    expect(mockCustomClient.searchAndContents).toHaveBeenCalledWith(
      'engineer',
      expect.objectContaining({ numResults: 25 })
    );
  });

  it('passes includeDomains, excludeDomains, and category filters', async () => {
    const mockCustomClient = {
      searchAndContents: vi.fn().mockResolvedValue({ results: [] }),
    };

    await searchWithExa(
      'machine learning',
      {
        includeDomains: ['boards.greenhouse.io'],
        excludeDomains: ['spam.com'],
        category: 'company',
      },
      mockCustomClient as any
    );

    expect(mockCustomClient.searchAndContents).toHaveBeenCalledWith(
      'machine learning',
      expect.objectContaining({
        includeDomains: ['boards.greenhouse.io'],
        excludeDomains: ['spam.com'],
        category: 'company',
      })
    );
  });

  it('re-throws error with status preserved when search fails', async () => {
    const error429 = new Error('Rate limit exceeded') as any;
    error429.status = 429;

    const mockCustomClient = {
      searchAndContents: vi.fn().mockRejectedValue(error429),
    };

    await expect(
      searchWithExa('engineer', {}, mockCustomClient as any)
    ).rejects.toMatchObject({
      message: 'Rate limit exceeded',
      status: 429,
    });
  });
});
