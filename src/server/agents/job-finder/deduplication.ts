import { adminDb } from '../../api/lib/firestore-admin.js';
import { ListingCandidate } from './types.js';
import { computeCanonicalIdentityHash, normalizeTitle } from './canonicalIdentity.js';
import logger from '../../lib/logger.js';

export interface UnreturnedCandidateResult {
  candidate: ListingCandidate;
  identityHash: string;
}

/**
 * Checks if a specific canonical identity hash has already been stored for a candidate
 * across any historical lifecycle state (PENDING_PRESENTATION, PRESENTED, DISMISSED, APPLIED).
 */
export async function isJobAlreadyReturned(
  candidateId: string,
  identityHash: string,
  db = adminDb
): Promise<boolean> {
  const docRef = db.doc(`user_profiles/${candidateId}/job_listings/${identityHash}`);
  const snapshot = await docRef.get();
  return snapshot.exists;
}

/**
 * Takes a raw list of candidate listings, deduplicates intra-batch collisions,
 * and checks Firestore to filter out any listings already returned or persisted
 * for this candidate.
 */
export async function filterUnreturnedCandidates(
  candidateId: string,
  candidates: ListingCandidate[],
  db = adminDb
): Promise<ListingCandidate[]> {
  if (!candidates || candidates.length === 0) {
    return [];
  }

  // 1. Intra-batch deduplication
  const seenHashesInBatch = new Set<string>();
  const uniqueBatchCandidates: Array<{ candidate: ListingCandidate; identityHash: string }> = [];

  for (const candidate of candidates) {
    const identityHash = computeCanonicalIdentityHash({
      company: candidate.company,
      title: candidate.title,
      location: candidate.location,
      reqId: candidate.reqId,
      url: candidate.url,
      level: candidate.level,
    });

    if (!seenHashesInBatch.has(identityHash)) {
      seenHashesInBatch.add(identityHash);
      const { normalizedTitle, level: extractedLevel } = normalizeTitle(candidate.title);
      candidate.normalizedTitle = normalizedTitle;
      if (!candidate.level || candidate.level === 'unspecified') {
        candidate.level = extractedLevel;
      }
      uniqueBatchCandidates.push({ candidate, identityHash });
    }
  }

  // 2. Cross-lifecycle Firestore existence check
  const unreturned: ListingCandidate[] = [];

  // Parallel doc gets for performance
  const checkPromises = uniqueBatchCandidates.map(async ({ candidate, identityHash }) => {
    const exists = await isJobAlreadyReturned(candidateId, identityHash, db);
    if (!exists) {
      return candidate;
    }
    logger.debug('[Deduplication] Filtered out duplicate historical listing', {
      candidateId,
      identityHash,
      company: candidate.company,
      title: candidate.title,
    });
    return null;
  });

  const results = await Promise.all(checkPromises);
  for (const res of results) {
    if (res !== null) {
      unreturned.push(res);
    }
  }

  return unreturned;
}
