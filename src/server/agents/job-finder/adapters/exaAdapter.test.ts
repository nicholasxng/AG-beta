import { describe, it, expect, vi, beforeEach } from 'vitest';
import { executeExaDiscovery, extractCompanyFromUrl } from './exaAdapter';
import exaFixture from '../fixtures/exa.json';

describe('Exa Neural Search Adapter (T074 / AGY-186)', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  describe('extractCompanyFromUrl', () => {
    it('extracts company slug correctly across major ATS platforms', () => {
      expect(extractCompanyFromUrl('https://job-boards.greenhouse.io/togetherai/jobs/5135876007')).toBe('Togetherai');
      expect(extractCompanyFromUrl('https://boards.greenhouse.io/openai/jobs/12345')).toBe('Openai');
      expect(extractCompanyFromUrl('https://jobs.lever.co/anthropic/e08e4337-4c1f-8ba6')).toBe('Anthropic');
      expect(extractCompanyFromUrl('https://jobs.ashbyhq.com/crusoe/0bf284c0')).toBe('Crusoe');
      expect(extractCompanyFromUrl('https://jobs.gem.com/cognition/999')).toBe('Cognition');
      expect(extractCompanyFromUrl('https://careers.workable.com/scale-ai/111')).toBe('Scale Ai');
    });

    it('falls back to domain name or Direct Employer for unparsed domains', () => {
      expect(extractCompanyFromUrl('https://careers.netflix.com/jobs/123')).toBe('Netflix');
      expect(extractCompanyFromUrl('invalid-url')).toBe('Direct Employer');
    });
  });

  describe('executeExaDiscovery', () => {
    it('ingests and parses Exa search results into clean ListingCandidate records', async () => {
      const mockCustomClient = {
        searchAndContents: vi.fn().mockResolvedValue(exaFixture),
      };

      const candidates = await executeExaDiscovery(
        ['Infrastructure Design Engineer', 'Technical Program Manager'],
        ['San Francisco, CA'],
        undefined,
        {
          apiKey: 'test-key-123',
          customClient: mockCustomClient as any,
        }
      );

      expect(mockCustomClient.searchAndContents).toHaveBeenCalledWith(
        expect.stringContaining('Infrastructure Design Engineer'),
        expect.objectContaining({
          type: 'neural',
          includeDomains: expect.arrayContaining([
            'boards.greenhouse.io',
            'jobs.lever.co',
            'jobs.ashbyhq.com',
          ]),
          startPublishedDate: expect.any(String),
        })
      );

      expect(candidates).toHaveLength(3);

      const first = candidates[0];
      expect(first.company).toBe('Together AI');
      expect(first.title).toBe('Infrastructure Design Engineer');
      expect(first.normalizedTitle).toBe('infrastructure design engineer');
      expect(first.level).toBe('unspecified');
      expect(first.url).toBe('https://job-boards.greenhouse.io/togetherai/jobs/5135876007');
      expect(first.publishedAt).toBe('2026-08-15T12:00:00.000Z');
      expect(first.descriptionText).toContain('$305M Series B');
      expect(first.source.sourcePlatform).toBe('exa_neural_search');
      expect(first.source.type).toBe('NEURAL_SEARCH');

      const second = candidates[1];
      expect(second.company).toBe('Anthropic');
      expect(second.title).toBe('Technical Program Manager, Infrastructure');
      expect(second.normalizedTitle).toBe('technical program manager infrastructure');
      expect(second.level).toBe('unspecified');
      expect(second.publishedAt).toBe('2026-08-20T10:30:00.000Z');
    });

    it('filters out generic aggregator and careers landing page URLs', async () => {
      const mockCustomClient = {
        searchAndContents: vi.fn().mockResolvedValue({
          results: [
            {
              url: 'https://www.ziprecruiter.com/jobs/search?q=engineer',
              title: 'ZipRecruiter - Job Search',
              text: 'Search jobs on ZipRecruiter',
            },
            {
              url: 'https://boards.greenhouse.io/validcompany/jobs/123',
              title: 'Valid Company - Software Engineer',
              text: 'Build software',
              publishedDate: '2026-08-25T00:00:00.000Z',
            },
          ],
        }),
      };

      const candidates = await executeExaDiscovery(
        ['Software Engineer'],
        ['San Francisco'],
        undefined,
        {
          apiKey: 'test-key',
          customClient: mockCustomClient as any,
        }
      );

      expect(candidates).toHaveLength(1);
      expect(candidates[0].url).toBe('https://boards.greenhouse.io/validcompany/jobs/123');
    });

    it('returns empty array when apiKey is missing', async () => {
      const originalKey = process.env.EXA_API_KEY;
      delete process.env.EXA_API_KEY;

      const candidates = await executeExaDiscovery(['Engineer'], ['Remote'], undefined, { apiKey: undefined });
      expect(candidates).toEqual([]);

      process.env.EXA_API_KEY = originalKey;
    });

    it('re-throws error on search failure so caller can record circuit breaker failure', async () => {
      const mockCustomClient = {
        searchAndContents: vi.fn().mockRejectedValue(new Error('Exa rate limit exceeded')),
      };

      await expect(
        executeExaDiscovery(
          ['Engineer'],
          ['Remote'],
          undefined,
          {
            apiKey: 'test-key',
            customClient: mockCustomClient as any,
          }
        )
      ).rejects.toThrow('Exa rate limit exceeded');
    });

    it('defaults numResults to 10 to stay within base pricing tier (T082 / AGY-193)', async () => {
      const mockCustomClient = {
        searchAndContents: vi.fn().mockResolvedValue({ results: [] }),
      };

      await executeExaDiscovery(
        ['Software Engineer'],
        ['San Francisco'],
        undefined,
        {
          apiKey: 'test-key',
          customClient: mockCustomClient as any,
        }
      );

      expect(mockCustomClient.searchAndContents).toHaveBeenCalledWith(
        expect.any(String),
        expect.objectContaining({
          numResults: 10,
        })
      );
    });
  });
});
