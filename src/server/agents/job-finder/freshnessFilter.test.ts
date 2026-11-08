import { describe, it, expect } from 'vitest';
import { isListingFresh, filterFreshCandidates } from './freshnessFilter';
import { ListingCandidate } from './types';

describe('30-Day Freshness Filter & Provenance Tracker (T035 / US4 / AGY-151)', () => {
  const now = new Date('2026-08-24T12:00:00Z').getTime();

  it('keeps listings published within the 30-day window', () => {
    const recentListing: ListingCandidate = {
      company: 'Acme',
      title: 'Senior Engineer',
      url: 'https://example.com/1',
      descriptionText: 'Senior software engineering role',
      publishedAt: new Date(now - 10 * 24 * 60 * 60 * 1000).toISOString(), // 10 days ago
      retrievedAt: new Date(now).toISOString(),
      location: { isRemote: true },
      source: { type: 'DIRECT_ATS', sourcePlatform: 'greenhouse' },
    };

    expect(isListingFresh(recentListing, 30, now)).toBe(true);
  });

  it('filters out listings published more than 30 days ago (Decision A4)', () => {
    const staleListing: ListingCandidate = {
      company: 'Acme',
      title: 'Senior Engineer',
      url: 'https://example.com/2',
      descriptionText: 'Senior software engineering role',
      publishedAt: new Date(now - 35 * 24 * 60 * 60 * 1000).toISOString(), // 35 days ago
      retrievedAt: new Date(now).toISOString(),
      location: { isRemote: true },
      source: { type: 'DIRECT_ATS', sourcePlatform: 'lever' },
    };

    expect(isListingFresh(staleListing, 30, now)).toBe(false);
  });

  it('preserves undated postings (publishedAt: null) for link validation verification per Decision A4 / FR-008', () => {
    const undatedListing: ListingCandidate = {
      company: 'Acme',
      title: 'Senior Engineer',
      url: 'https://example.com/3',
      descriptionText: 'Senior software engineering role',
      publishedAt: null, // Greenhouse updated_at only
      sourceModifiedAt: new Date(now - 5 * 24 * 60 * 60 * 1000).toISOString(),
      retrievedAt: new Date(now).toISOString(),
      location: { isRemote: true },
      source: { type: 'DIRECT_ATS', sourcePlatform: 'greenhouse' },
    };

    expect(isListingFresh(undatedListing, 30, now)).toBe(true);
  });

  it('rejects undated postings whose sourceModifiedAt is older than 30 days (T014 behaviour change)', () => {
    const staleUndatedListing: ListingCandidate = {
      company: 'Acme',
      title: 'Senior Engineer',
      url: 'https://example.com/4',
      descriptionText: 'Senior software engineering role',
      publishedAt: null,
      sourceModifiedAt: new Date(now - 45 * 24 * 60 * 60 * 1000).toISOString(),
      retrievedAt: new Date(now).toISOString(),
      location: { isRemote: true },
      source: { type: 'DIRECT_ATS', sourcePlatform: 'greenhouse' },
    };

    expect(isListingFresh(staleUndatedListing, 30, now)).toBe(false);
  });

  it('filterFreshCandidates filters an array and returns only fresh candidates', () => {
    const candidates: ListingCandidate[] = [
      {
        company: 'Acme',
        title: 'Recent Job',
        url: 'https://example.com/1',
        descriptionText: 'Recent role',
        publishedAt: new Date(now - 5 * 24 * 60 * 60 * 1000).toISOString(),
        retrievedAt: new Date(now).toISOString(),
        location: { isRemote: true },
        source: { type: 'DIRECT_ATS', sourcePlatform: 'greenhouse' },
      },
      {
        company: 'StaleCo',
        title: 'Old Job',
        url: 'https://example.com/2',
        descriptionText: 'Old role',
        publishedAt: new Date(now - 40 * 24 * 60 * 60 * 1000).toISOString(),
        retrievedAt: new Date(now).toISOString(),
        location: { isRemote: true },
        source: { type: 'DIRECT_ATS', sourcePlatform: 'lever' },
      },
    ];

    const fresh = filterFreshCandidates(candidates, 30, now);
    expect(fresh).toHaveLength(1);
    expect(fresh[0].title).toBe('Recent Job');
  });

  // Tests: Decision A4 / FR-008 graceful handling of invalid date parsing for undated and dated postings
  it('permits undated postings when sourceModifiedAt is an invalid or unparseable date string', () => {
    const invalidModifiedListing: ListingCandidate = {
      company: 'Acme',
      title: 'Senior Engineer',
      url: 'https://example.com/invalid-modified',
      descriptionText: 'Senior software engineering role',
      publishedAt: null,
      sourceModifiedAt: 'invalid-modified-timestamp',
      retrievedAt: new Date(now).toISOString(),
      location: { isRemote: true },
      source: { type: 'DIRECT_ATS', sourcePlatform: 'greenhouse' },
    };

    expect(isListingFresh(invalidModifiedListing, 30, now)).toBe(true);
  });

  // Tests: Decision A4 fallback when publishedAt fails Date parsing (isNaN)
  it('permits postings when publishedAt is an invalid or unparseable date string', () => {
    const invalidPublishedListing: ListingCandidate = {
      company: 'Acme',
      title: 'Senior Engineer',
      url: 'https://example.com/invalid-published',
      descriptionText: 'Senior software engineering role',
      publishedAt: 'not-a-valid-iso-date',
      retrievedAt: new Date(now).toISOString(),
      location: { isRemote: true },
      source: { type: 'DIRECT_ATS', sourcePlatform: 'greenhouse' },
    };

    expect(isListingFresh(invalidPublishedListing, 30, now)).toBe(true);
  });
});
