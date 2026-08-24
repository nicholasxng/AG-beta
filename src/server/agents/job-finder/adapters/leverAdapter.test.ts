import { describe, it, expect, vi, beforeEach } from 'vitest';
import { fetchLeverJobs } from './leverAdapter.js';
import leverFixture from '../fixtures/lever.json';

describe('Lever ATS Adapter (T032 / US4 / AGY-150)', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('fetches and parses Lever jobs into clean ListingCandidate records', async () => {
    const mockFetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => leverFixture,
    });

    const candidates = await fetchLeverJobs('globex', 'Globex', mockFetch as any);

    expect(mockFetch).toHaveBeenCalledWith(
      'https://api.lever.co/v0/postings/globex',
      expect.objectContaining({
        headers: expect.any(Object),
      })
    );

    expect(candidates).toHaveLength(2);

    const first = candidates[0];
    expect(first.company).toBe('Globex');
    expect(first.title).toBe('Lead Fullstack Developer');
    expect(first.normalizedTitle).toBe('lead fullstack developer');
    expect(first.level).toBe('lead');
    expect(first.reqId).toBe('lever-job-2001');
    expect(first.url).toBe('https://jobs.lever.co/globex/lever-job-2001');
    expect(first.publishedAt).toBe(new Date(1724000000000).toISOString());
    expect(first.location.isRemote).toBe(true);
    expect(first.source.type).toBe('DIRECT_ATS');
    expect(first.source.atsProvider).toBe('lever');
    expect(first.source.sourcePlatform).toBe('lever');
  });

  it('gracefully returns empty array on HTTP error without crashing', async () => {
    const mockFetch = vi.fn().mockResolvedValue({
      ok: false,
      status: 404,
      statusText: 'Not Found',
    });

    const candidates = await fetchLeverJobs('unknown', 'Unknown', mockFetch as any);
    expect(candidates).toEqual([]);
  });
});
