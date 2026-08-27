import { describe, it, expect, vi, beforeEach } from 'vitest';
import { fetchAshbyJobs } from './ashbyAdapter.js';
import ashbyFixture from '../fixtures/ashby.json';

describe('Ashby ATS Adapter (T033 / US4 / AGY-150)', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('fetches and parses Ashby jobs into clean ListingCandidate records with salary', async () => {
    const mockFetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ashbyFixture,
    });

    const candidates = await fetchAshbyJobs('initech', 'Initech Systems', mockFetch as any);

    expect(mockFetch).toHaveBeenCalledWith(
      'https://api.ashbyhq.com/posting-api/job-board/initech',
      expect.objectContaining({
        headers: expect.any(Object),
      })
    );

    expect(candidates).toHaveLength(2);

    const first = candidates[0];
    expect(first.company).toBe('Initech Systems');
    expect(first.title).toBe('Principal Distributed Systems Engineer');
    expect(first.normalizedTitle).toBe('principal distributed systems engineer');
    expect(first.level).toBe('principal');
    expect(first.reqId).toBe('ashby-job-3001');
    expect(first.url).toBe('https://jobs.ashbyhq.com/initech/ashby-job-3001');
    expect(first.publishedAt).toBe('2026-08-15T10:00:00.000Z');
    expect(first.location.city).toBe('New York');
    expect(first.location.state).toBe('NY');
    expect(first.location.isRemote).toBe(true);
    expect(first.publishedSalary).toBeDefined();
    expect(first.publishedSalary?.min).toBe(210000);
    expect(first.publishedSalary?.max).toBe(250000);
    expect(first.source.type).toBe('DIRECT_ATS');
    expect(first.source.atsProvider).toBe('ashby');
    expect(first.source.sourcePlatform).toBe('ashby');

    const second = candidates[1];
    expect(second.company).toBe('Initech Systems');
    expect(second.title).toBe('Senior Frontend Engineer');
    expect(second.location.city).toBe('Seattle');
    expect(second.location.state).toBe('WA');
    expect(second.location.isRemote).toBe(false);
  });

  it('gracefully returns empty array on HTTP error without crashing', async () => {
    const mockFetch = vi.fn().mockResolvedValue({
      ok: false,
      status: 500,
      statusText: 'Internal Error',
    });

    const candidates = await fetchAshbyJobs('initech', 'Initech', mockFetch as any);
    expect(candidates).toEqual([]);
  });
});
