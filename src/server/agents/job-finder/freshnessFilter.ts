import { ListingCandidate } from './types';

export const DEFAULT_MAX_AGE_DAYS = 30;

/**
 * Checks whether a candidate job listing satisfies the 30-day freshness window (Decision A4).
 * - If publishedAt exists, asserts (referenceNow - publishedAt) <= 30 calendar days.
 * - If publishedAt is null/undefined (e.g. Greenhouse), permits the posting to pass through to link validation.
 */
export function isListingFresh(
  candidate: ListingCandidate,
  maxAgeDays = DEFAULT_MAX_AGE_DAYS,
  referenceNow = Date.now()
): boolean {
  const maxAgeMs = maxAgeDays * 24 * 60 * 60 * 1000;

  if (!candidate.publishedAt) {
    // Undated postings (e.g. Greenhouse API returning updated_at only) are permitted
    // through the freshness gate unless sourceModifiedAt explicitly exceeds maxAgeDays;
    // their vitality is verified via link validation per A4 / FR-008.
    if (candidate.sourceModifiedAt) {
      const modifiedTime = new Date(candidate.sourceModifiedAt).getTime();
      if (!isNaN(modifiedTime)) {
        return referenceNow - modifiedTime <= maxAgeMs;
      }
    }
    return true;
  }

  const publishedTime = new Date(candidate.publishedAt).getTime();
  if (isNaN(publishedTime)) {
    return true;
  }

  const age = referenceNow - publishedTime;

  return age <= maxAgeMs;
}

/**
 * Filters an array of candidate listings, discarding stale listings older than maxAgeDays.
 */
export function filterFreshCandidates(
  candidates: ListingCandidate[],
  maxAgeDays = DEFAULT_MAX_AGE_DAYS,
  referenceNow = Date.now()
): ListingCandidate[] {
  return candidates.filter((c) => isListingFresh(c, maxAgeDays, referenceNow));
}
