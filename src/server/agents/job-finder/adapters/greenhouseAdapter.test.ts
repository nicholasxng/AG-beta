import { describe, it, expect, vi, beforeEach } from 'vitest';
import { fetchGreenhouseJobs } from './greenhouseAdapter.js';
import greenhouseFixture from '../fixtures/greenhouse.json';

describe('Greenhouse ATS Adapter (T031 / US4 / AGY-150)', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('fetches and parses Greenhouse jobs into clean ListingCandidate records', async () => {
    const mockFetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => greenhouseFixture,
    });

    const candidates = await fetchGreenhouseJobs('acmecorp', 'Acme Corp', mockFetch as any);

    expect(mockFetch).toHaveBeenCalledWith(
      'https://boards-api.greenhouse.io/v1/boards/acmecorp/jobs?content=true',
      expect.objectContaining({
        headers: expect.any(Object),
      })
    );

    expect(candidates).toHaveLength(2);

    const first = candidates[0];
    expect(first.company).toBe('Acme Corp');
    expect(first.title).toBe('Senior Software Engineer');
    expect(first.normalizedTitle).toBe('senior software engineer');
    expect(first.level).toBe('senior');
    expect(first.reqId).toBe('REQ-GH-1001');
    expect(first.url).toBe('https://boards.greenhouse.io/acmecorp/jobs/1001');
    expect(first.location.city).toBe('San Francisco');
    expect(first.location.state).toBe('CA');
    expect(first.location.isRemote).toBe(false);
    expect(first.publishedAt).toBeNull(); // Greenhouse only provides updated_at (A4 / FR-008)
    expect(first.sourceModifiedAt).toBe('2026-08-20T14:32:00.000Z');
    expect(first.source.type).toBe('DIRECT_ATS');
    expect(first.source.atsProvider).toBe('greenhouse');
    expect(first.source.sourcePlatform).toBe('greenhouse');
    expect(first.descriptionText).toContain('experienced Senior Software Engineer');

    const second = candidates[1];
    expect(second.location.isRemote).toBe(true);
  });

  it('gracefully returns empty array on 404/429/500 HTTP errors without crashing', async () => {
    const mockFetch = vi.fn().mockResolvedValue({
      ok: false,
      status: 404,
      statusText: 'Not Found',
    });

    const candidates = await fetchGreenhouseJobs('nonexistent-company', 'Nonexistent', mockFetch as any);
    expect(candidates).toEqual([]);
  });

  it('handles network exceptions gracefully and returns empty array', async () => {
    const mockFetch = vi.fn().mockRejectedValue(new Error('ETIMEDOUT'));

    const candidates = await fetchGreenhouseJobs('timeout-company', 'Timeout Co', mockFetch as any);
    expect(candidates).toEqual([]);
  });
});
