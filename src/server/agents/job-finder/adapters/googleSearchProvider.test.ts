import { describe, it, expect, vi } from 'vitest';
import { executeSearchGroundingDiscovery } from './googleSearchProvider.js';
import searchGroundingFixture from '../fixtures/search-grounding.json';

describe('Google Search Grounding Provider (T034 / US4 / AGY-150)', () => {
  it('executes targeted search queries and extracts candidate listings from grounding metadata', async () => {
    const mockLLMCaller = vi.fn().mockResolvedValue(JSON.stringify(searchGroundingFixture));

    const candidates = await executeSearchGroundingDiscovery(
      ['Staff Software Engineer'],
      ['Remote'],
      mockLLMCaller
    );

    expect(mockLLMCaller).toHaveBeenCalledTimes(1);
    expect(mockLLMCaller).toHaveBeenCalledWith(
      expect.any(String),
      expect.objectContaining({
        tools: [{ type: 'google_search' }],
      })
    );
    expect(candidates).toHaveLength(1);

    const first = candidates[0];
    expect(first.company).toBe('Stripe');
    expect(first.title).toBe('Senior Fullstack Engineer');
    expect(first.url).toBe('https://stripe.com/jobs/listing/swe-senior-991');
    expect(first.source.type).toBe('SEARCH_GROUNDED');
    expect(first.source.sourcePlatform).toBe('google_search_grounding');
  });

  it('handles empty search results or LLM parse failures gracefully', async () => {
    const mockLLMCaller = vi.fn().mockResolvedValue('No jobs found today');

    const candidates = await executeSearchGroundingDiscovery(
      ['Staff Software Engineer'],
      ['Remote'],
      mockLLMCaller
    );

    expect(candidates).toEqual([]);
  });
});
