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
        tools: [{ googleSearch: {} }],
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

  it('extracts listings directly from structured groundingChunks via callLLMWithResponse', async () => {
    const mockResponseResult = {
      text: 'Found direct employer opportunities at Google and Apple.',
      groundingMetadata: {
        groundingChunks: [
          {
            web: {
              uri: 'https://careers.google.com/jobs/results/123456789-staff-technical-program-manager',
              title: 'Google - Staff Technical Program Manager, Infrastructure',
            },
          },
          {
            web: {
              uri: 'https://jobs.apple.com/en-us/details/200551234/principal-tpm-ai-systems',
              title: 'Apple - Principal TPM, AI Systems',
            },
          },
        ],
      },
    };

    const mockLLMCaller = vi.fn().mockResolvedValue(mockResponseResult);

    const candidates = await executeSearchGroundingDiscovery(
      ['Staff Technical Program Manager'],
      ['Mountain View, CA'],
      mockLLMCaller
    );

    expect(mockLLMCaller).toHaveBeenCalledWith(
      expect.any(String),
      expect.objectContaining({
        tools: [{ googleSearch: {} }],
      })
    );
    expect(candidates).toHaveLength(2);

    expect(candidates[0].company).toBe('Google');
    expect(candidates[0].title).toBe('Staff Technical Program Manager, Infrastructure');
    expect(candidates[0].level).toBe('staff');
    expect(candidates[0].url).toBe('https://careers.google.com/jobs/results/123456789-staff-technical-program-manager');

    expect(candidates[1].company).toBe('Apple');
    expect(candidates[1].title).toBe('Principal TPM, AI Systems');
    expect(candidates[1].level).toBe('principal');
    expect(candidates[1].url).toBe('https://jobs.apple.com/en-us/details/200551234/principal-tpm-ai-systems');
  });

  it('extracts real job listings from grounded markdown text with numbered plain URLs', async () => {
    const liveMarkdownSample = `Here are active job openings matching your query:
1. Datadog – Senior Technical Program Manager, Infrastructure
   https://boards.greenhouse.io/datadog/jobs/5760824
2. Linear – Staff Platform Engineer (Remote)
   https://jobs.ashbyhq.com/linear/421450008
3. Figma – Engineering Manager, Systems
   https://jobs.lever.co/figma/5391376008`;

    const mockLLMCaller = vi.fn().mockResolvedValue(liveMarkdownSample);

    const candidates = await executeSearchGroundingDiscovery(
      ['Staff Technical Program Manager'],
      ['Remote'],
      mockLLMCaller
    );

    expect(mockLLMCaller).toHaveBeenCalledTimes(1);
    expect(candidates).toHaveLength(3);

    expect(candidates[0].company).toBe('Datadog');
    expect(candidates[0].title).toBe('Senior Technical Program Manager, Infrastructure');
    expect(candidates[0].level).toBe('senior');
    expect(candidates[0].url).toBe('https://boards.greenhouse.io/datadog/jobs/5760824');

    expect(candidates[1].company).toBe('Linear');
    expect(candidates[1].title).toBe('Staff Platform Engineer (Remote)');
    expect(candidates[1].level).toBe('staff');
    expect(candidates[1].url).toBe('https://jobs.ashbyhq.com/linear/421450008');

    expect(candidates[2].company).toBe('Figma');
    expect(candidates[2].url).toBe('https://jobs.lever.co/figma/5391376008');
  });

  it('extracts listings from markdown formatted links [Title](url)', async () => {
    const markdownLinksSample = `Found the following positions:
- [Stripe - Staff Platform Engineer](https://jobs.stripe.com/positions/staff-platform-100)
- [Anthropic - Technical Program Manager](https://job-boards.greenhouse.io/anthropic/jobs/4461450008)`;

    const mockLLMCaller = vi.fn().mockResolvedValue(markdownLinksSample);

    const candidates = await executeSearchGroundingDiscovery(
      ['Staff Platform Engineer'],
      ['San Francisco, CA'],
      mockLLMCaller
    );

    expect(candidates).toHaveLength(2);
    expect(candidates[0].company).toBe('Stripe');
    expect(candidates[0].title).toBe('Staff Platform Engineer');
    expect(candidates[0].level).toBe('staff');
    expect(candidates[0].url).toBe('https://jobs.stripe.com/positions/staff-platform-100');

    expect(candidates[1].company).toBe('Anthropic');
    expect(candidates[1].title).toBe('Technical Program Manager');
    expect(candidates[1].url).toBe('https://job-boards.greenhouse.io/anthropic/jobs/4461450008');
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
