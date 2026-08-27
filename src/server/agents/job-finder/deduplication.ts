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
/**
 * Checks if a specific canonical identity hash or application URL has already been stored for a candidate
 * across any historical lifecycle state (PENDING_PRESENTATION, PRESENTED, DISMISSED, APPLIED).
 */
export async function isJobAlreadyReturned(
  candidateId: string,
  identityHash: string,
  url?: string,
  db = adminDb
): Promise<boolean> {
  const docRef = db.doc(`user_profiles/${candidateId}/job_listings/${identityHash}`);
  const snapshot = await docRef.get();
  if (snapshot.exists) {
    return true;
  }

  // Cross-channel URL deduplication fallback
  if (url && url.trim().length > 0 && typeof (db as any).collection === 'function') {
    try {
      const urlSnap = await db
        .collection(`user_profiles/${candidateId}/job_listings`)
        .where('applicationUrl', '==', url.trim())
        .limit(1)
        .get();
      if (!urlSnap.empty) {
        return true;
      }
    } catch {
      // If composite index or where clause unsupported in mock db, rely on hash check
    }
  }

  return false;
}

/**
 * Takes a raw list of candidate listings, deduplicates intra-batch collisions,
 * and checks Firestore to filter out any listings already returned or persisted
 * for this candidate. Returns unreturned candidate results carrying the computed identityHash.
 */
export async function filterUnreturnedCandidates(
  candidateId: string,
  candidates: ListingCandidate[],
  db = adminDb
): Promise<UnreturnedCandidateResult[]> {
  if (!candidates || candidates.length === 0) {
    return [];
  }

  // 1. Intra-batch deduplication & single-pass canonical normalization
  const seenHashesInBatch = new Set<string>();
  const seenUrlsInBatch = new Set<string>();
  const seenCompanyTitleKeysInBatch = new Set<string>();
  const uniqueBatchCandidates: UnreturnedCandidateResult[] = [];

  for (const candidate of candidates) {
    const { normalizedTitle, level: extractedLevel } = normalizeTitle(candidate.title);
    candidate.normalizedTitle = normalizedTitle;
    if (!candidate.level || candidate.level === 'unspecified') {
      candidate.level = extractedLevel;
    }

    const identityHash = computeCanonicalIdentityHash({
      company: candidate.company,
      title: candidate.title,
      location: candidate.location,
      reqId: candidate.reqId,
      url: candidate.url,
      level: candidate.level,
    });

    candidate.identityHash = identityHash;

    const normUrl = candidate.url ? candidate.url.trim().toLowerCase().replace(/\/+$/, '') : '';
    const compNorm = (candidate.company || '').trim().toLowerCase();
    const companyTitleKey = `${compNorm}:${normalizedTitle}`;

    const isDuplicate =
      seenHashesInBatch.has(identityHash) ||
      (normUrl.length > 0 && seenUrlsInBatch.has(normUrl)) ||
      seenCompanyTitleKeysInBatch.has(companyTitleKey);

    if (!isDuplicate) {
      seenHashesInBatch.add(identityHash);
      if (normUrl.length > 0) {
        seenUrlsInBatch.add(normUrl);
      }
      seenCompanyTitleKeysInBatch.add(companyTitleKey);
      uniqueBatchCandidates.push({ candidate, identityHash });
    }
  }

  // 2. Cross-lifecycle Firestore existence check
  const unreturned: UnreturnedCandidateResult[] = [];

  // Parallel doc gets for performance
  const checkPromises = uniqueBatchCandidates.map(async (item) => {
    const exists = await isJobAlreadyReturned(candidateId, item.identityHash, item.candidate.url, db);
    if (!exists) {
      return item;
    }
    logger.debug('[Deduplication] Filtered out duplicate historical listing', {
      candidateId,
      identityHash: item.identityHash,
      company: item.candidate.company,
      title: item.candidate.title,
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
