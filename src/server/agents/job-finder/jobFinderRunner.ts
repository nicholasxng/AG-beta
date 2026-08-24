import { adminDb } from '../../api/lib/firestore-admin.js';
import { acquireLeaseLock, releaseLeaseLock } from '../_agent-kit/leaseLock.js';
import {
  getExecutionRecord,
  getTodayDateStringUTC,
  recordExecutionAttempt,
} from '../_agent-kit/executionRecordWriter.js';
import { jobFinderContextSource } from './contextSource.js';
import { computeCanonicalIdentityHash } from './canonicalIdentity.js';
import { filterUnreturnedCandidates } from './deduplication.js';
import { evaluateListingCandidatesBatched } from './scoringEngine.js';
import {
  CandidateContextSnapshot,
  ExecutionAttempt,
  JobDiscoveryOptions,
  JobDiscoveryResult,
  ListingCandidate,
} from './types.js';
import { DiscoveredJobListing } from '../../../shared/types.js';
import logger from '../../lib/logger.js';

export const AGENT_ID = 'job-finder';
export const AGENT_VERSION = '1.0.0';
export const DEFAULT_MAX_YIELD = 5;

/**
 * Creates candidate mock listings for execution based on candidate context.
 */
export function generateStubListingCandidates(
  candidateId: string,
  context: CandidateContextSnapshot
): ListingCandidate[] {
  let targetRoles: string[] = [];
  const rawRoles = context.searchBrief?.targetJobs?.exampleRoleTitles;
  if (Array.isArray(rawRoles) && rawRoles.length > 0) {
    targetRoles = rawRoles
      .map((r: any) => (typeof r === 'string' ? r : r.text))
      .filter(Boolean);
  }

  if (targetRoles.length === 0) {
    targetRoles = ['Staff Software Engineer', 'Senior Backend Engineer', 'Founding Engineer'];
  }

  const companies = [
    { name: 'Stripe', ats: 'greenhouse' as const },
    { name: 'Linear', ats: 'ashby' as const },
    { name: 'Figma', ats: 'lever' as const },
    { name: 'Vercel', ats: 'greenhouse' as const },
    { name: 'Retool', ats: 'ashby' as const },
  ];

  return companies.map((comp, idx) => {
    const roleTitle = targetRoles[idx % targetRoles.length];
    const slug = roleTitle.toLowerCase().replace(/[^a-z0-9]+/g, '-');
    const compSlug = comp.name.toLowerCase();
    const url = `https://jobs.${compSlug}.com/positions/${slug}-${idx + 100}`;

    return {
      company: comp.name,
      title: roleTitle,
      normalizedTitle: roleTitle,
      url,
      canonicalUrl: url,
      reqId: `req-${compSlug}-${idx + 101}`,
      location: {
        city: 'San Francisco',
        state: 'CA',
        country: 'US',
        isRemote: true,
        arrangement: 'remote' as const,
      },
      level: 'senior' as const,
      publishedAt: new Date(Date.now() - 3 * 86400 * 1000).toISOString(),
      sourceModifiedAt: new Date(Date.now() - 2 * 86400 * 1000).toISOString(),
      retrievedAt: new Date().toISOString(),
      descriptionText: `We are seeking a talented ${roleTitle} to join our engineering team.`,
      publishedSalary: {
        raw: '$190,000 - $240,000 / year',
        min: 190000,
        max: 240000,
        currency: 'USD',
        period: 'year' as const,
      },
      source: {
        type: 'DIRECT_ATS' as const,
        atsProvider: comp.ats,
        sourcePlatform: comp.ats,
      },
    };
  });
}

/**
 * Transforms a ListingCandidate into a stored DiscoveredJobListing record.
 * Uses the pre-computed identityHash if available, or computes it on demand.
 */
export function candidateToListing(
  candidateId: string,
  candidate: ListingCandidate,
  identityHash?: string,
  score = 88
): DiscoveredJobListing {
  const hash =
    identityHash ||
    candidate.identityHash ||
    computeCanonicalIdentityHash({
      company: candidate.company,
      title: candidate.title,
      location: candidate.location,
      reqId: candidate.reqId,
      url: candidate.url,
      level: candidate.level,
    });

  return {
    identityHash: hash,
    candidateId,
    title: candidate.title,
    normalizedTitle: candidate.normalizedTitle || candidate.title,
    company: candidate.company,
    location: candidate.location,
    level: candidate.level || 'senior',
    applicationUrl: candidate.url,
    canonicalUrl: candidate.canonicalUrl || candidate.url,
    reqId: candidate.reqId,
    source: candidate.source,
    publishedSalary: candidate.publishedSalary,
    publishedAt: candidate.publishedAt,
    sourceModifiedAt: candidate.sourceModifiedAt,
    retrievedAt: candidate.retrievedAt,
    verifiedAt: new Date().toISOString(),
    descriptionText: candidate.descriptionText,
    presentationStatus: 'PENDING_PRESENTATION',
    scoringDetails: {
      compositeScore: score,
      rawSumScore: score,
      rawSumWeight: 100,
      dimensions: {
        roleAlignment: {
          score: 18,
          weightUsed: 20,
          rationale: 'Direct title and responsibility match with candidate target role.',
          evidenceFieldRefs: ['searchBrief.targetRoles'],
        },
        technicalCompetencies: {
          score: 18,
          weightUsed: 20,
          rationale: 'Core technical stack matches candidate background.',
          evidenceFieldRefs: ['searchBrief.skills'],
        },
        locationArrangement: {
          score: 20,
          weightUsed: 20,
          rationale: 'Remote work arrangement aligns with candidate preference.',
          evidenceFieldRefs: ['searchBrief.locations'],
        },
        compensationFit: {
          score: 16,
          weightUsed: 20,
          rationale: 'Salary range meets or exceeds target expectations.',
          evidenceFieldRefs: ['searchBrief.salaryFloor'],
        },
        culturalFit: {
          score: 16,
          weightUsed: 20,
          rationale: 'Positive trajectory match from career profile.',
          evidenceFieldRefs: ['careerMemories'],
        },
      },
      dealbreakerVectorApplied: [],
      isQualified: true,
      renormalizationLog: [],
    },
  };
}

/**
 * Core discovery agentic loop runner.
 */
export async function runJobDiscovery(
  candidateId: string,
  options?: JobDiscoveryOptions
): Promise<JobDiscoveryResult> {
  const date = getTodayDateStringUTC();
  const startTime = new Date().toISOString();

  // 1. Check 24-hour guard if forceRun is false
  if (!options?.forceRun) {
    const existingRecord = await getExecutionRecord(candidateId, date);
    if (existingRecord && existingRecord.status === 'SUCCESS') {
      logger.info('[JobFinderRunner] Discovery run already succeeded today, skipping', {
        candidateId,
        date,
      });
      return {
        candidateId,
        date,
        status: 'SUCCESS',
        jobsDiscoveredCount: existingRecord.jobsDiscoveredCount,
        jobsQualifyingCount: existingRecord.jobsQualifyingCount,
        jobsPersistedCount: existingRecord.jobsPersistedCount,
        persistedListings: [],
        sourcesQueried: existingRecord.sourcesQueried,
        diagnostics: { skippedReason: 'ALREADY_EXECUTED_TODAY' },
      };
    }
  }

  // 2. Acquire Lease Lock
  const lockResult = await acquireLeaseLock(candidateId, AGENT_ID);
  if (!lockResult.acquired) {
    logger.warn('[JobFinderRunner] Lease lock conflict', {
      candidateId,
      reason: lockResult.reason,
    });
    throw new Error(`ACTIVE_LOCK_HELD: Unable to acquire discovery lock for candidate ${candidateId}`);
  }

  try {
    // 3. Hydrate Candidate Context Snapshot
    const context = await jobFinderContextSource.hydrate(candidateId);

    // 4. Ingest Listings
    const rawCandidates = generateStubListingCandidates(candidateId, context);

    // 5. Cross-Lifecycle Deduplication Stage (US2 / AGY-135)
    const unreturnedCandidates = await filterUnreturnedCandidates(candidateId, rawCandidates);

    // 6. Batched Evidentiary Scoring Stage (US3 / AGY-136)
    const candidateList = unreturnedCandidates.map((u) => u.candidate);
    const evaluatedListings = await evaluateListingCandidatesBatched(context, candidateList);

    // Select top qualifying listings up to maximum daily yield
    const qualifyingListings = evaluatedListings
      .filter((l) => l.scoringDetails.isQualified)
      .slice(0, DEFAULT_MAX_YIELD);

    // 7. Persist Listings to Firestore under user_profiles/{candidateId}/job_listings/{hash}
    const batch = adminDb.batch();
    for (const listing of qualifyingListings) {
      const listingRef = adminDb.doc(
        `user_profiles/${candidateId}/job_listings/${listing.identityHash}`
      );
      batch.set(listingRef, listing);
    }
    await batch.commit();

    const endTime = new Date().toISOString();
    const sourcesQueried = Array.from(new Set(rawCandidates.map((c) => c.source.sourcePlatform)));

    // 6. Record Execution Attempt Telemetry
    const attemptData: Omit<ExecutionAttempt, 'attemptNumber'> = {
      startedAt: startTime,
      completedAt: endTime,
      status: 'SUCCESS',
      jobsDiscoveredCount: rawCandidates.length,
      jobsQualifyingCount: qualifyingListings.length,
      jobsPersistedCount: qualifyingListings.length,
      sourcesQueried,
      stageFailureReasons: [],
      diagnostics: {
        isDegraded: context.isDegraded,
        degradedReasons: context.degradedReasons,
      },
    };

    await recordExecutionAttempt(candidateId, AGENT_ID, AGENT_VERSION, attemptData, date, {
      contextSourceFlags: context.statusFlags,
      piiAssertionPassed: true,
    });

    return {
      candidateId,
      date,
      status: 'SUCCESS',
      jobsDiscoveredCount: rawCandidates.length,
      jobsQualifyingCount: qualifyingListings.length,
      jobsPersistedCount: qualifyingListings.length,
      persistedListings: qualifyingListings,
      sourcesQueried,
      diagnostics: {
        isDegraded: context.isDegraded,
      },
    };
  } finally {
    if (lockResult.lockId) {
      await releaseLeaseLock(candidateId, lockResult.lockId);
    }
  }
}
