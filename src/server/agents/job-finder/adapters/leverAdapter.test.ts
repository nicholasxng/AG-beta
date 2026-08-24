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
    expect(first.location.isRemote).toBe(true);
    expect(first.publishedAt).toBe('2024-08-18T16:53:20.000Z');
    expect(first.source.type).toBe('DIRECT_ATS');
    expect(first.source.atsProvider).toBe('lever');
    expect(first.source.sourcePlatform).toBe('lever');

    const second = candidates[1];
    expect(second.company).toBe('Globex');
    expect(second.title).toBe('Backend Software Engineer');
    expect(second.location.city).toBe('Austin');
    expect(second.location.state).toBe('TX');
    expect(second.location.isRemote).toBe(false);
    expect(second.location.arrangement).toBe('hybrid');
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
