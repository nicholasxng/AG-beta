import { adminDb } from '../../api/lib/firestore-admin';
import { acquireLeaseLock, releaseLeaseLock } from '../_agent-kit/leaseLock';
import {
  getExecutionRecord,
  getTodayDateStringUTC,
  recordExecutionAttempt,
} from '../_agent-kit/executionRecordWriter';
import { jobFinderContextSource } from './contextSource';
import { filterUnreturnedCandidates } from './deduplication';
import { evaluateListingCandidatesBatched } from './scoringEngine';
import { evaluateDealbreakers } from './dealbreakerFilter';
import { assertNoPII } from './piiAssertion';
import { fetchGreenhouseJobs } from './adapters/greenhouseAdapter';
import { fetchLeverJobs } from './adapters/leverAdapter';
import { fetchAshbyJobs } from './adapters/ashbyAdapter';
import { executeSearchGroundingDiscovery } from './adapters/googleSearchProvider';
import { executeExaDiscovery } from './adapters/exaAdapter';
import { filterFreshCandidates } from './freshnessFilter';
import { checkLinkDisposition, isJobAggregatorUrl, isGenericCareersLandingPage } from '../../lib/link_checker';
import { isMockEnv, getJobDiscoveryConfig } from '../../config/env';
import {
  CandidateContextSnapshot,
  ExecutionAttempt,
  JobDiscoveryOptions,
  JobDiscoveryResult,
  ListingCandidate,
  LoopTraceStep,
} from './types';
import { DiscoveredJobListing } from '../../../shared/types';
import { ProviderCircuitBreaker } from '../../lib/search';
import logger from '../../lib/logger';
import { JevEvaluator } from '../../lib/jev/jevEvaluator';

export const AGENT_ID = 'job-finder';
export const AGENT_VERSION = '1.0.0';
export const DEFAULT_MAX_YIELD = 10;
export const DEFAULT_MAX_ITERATIONS = 3;
export const DEFAULT_MAX_QUERIES = 20;
export const MAX_CONSECUTIVE_ZERO_YIELD = 2;

export { ProviderCircuitBreaker };

/**
 * Creates candidate mock listings for test/mock execution based on candidate context.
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
 * Discovers candidate listings using Direct ATS endpoints and Google Search Grounding for a specific iteration.
 */
export async function ingestCandidateListings(
  candidateId: string,
  context: CandidateContextSnapshot,
  iteration = 1,
  circuitBreaker?: ProviderCircuitBreaker
): Promise<{
  candidates: ListingCandidate[];
  piiAssertionPassed: boolean;
  piiViolations: string[];
  queriesExecuted: number;
  queryTarget: string;
}> {
  const candidates: ListingCandidate[] = [];
  const brief = context.searchBrief || {};
  let piiAssertionPassed = true;
  const piiViolations: string[] = [];
  let queriesExecuted = 0;

  const targetCompanies = [
    ...(brief.targetCompanies?.wouldLike || []).map((s: any) =>
      typeof s === 'string' ? s : s.text
    ),
    ...(brief.targetCompanies?.similarTo || []).map((s: any) =>
      typeof s === 'string' ? s : s.text
    ),
  ];

  const targetRoleTitles = (brief.targetJobs?.exampleRoleTitles || []).map((s: any) =>
    typeof s === 'string' ? s : s.text
  );
  const targetLocations = (brief.location?.mustHave || []).map((s: any) =>
    typeof s === 'string' ? s : s.text
  );
  const targetSkills = (brief.skillsAndTools?.wantsToWorkWith || []).map((s: any) =>
    typeof s === 'string' ? s : s.text
  );

  // 1. Direct ATS Ingestion Channel (Greenhouse, Lever, Ashby)
  // Partition target companies across iterations (batch of 2 per iteration)
  const batchStart = (iteration - 1) * 2;
  const iterationCompanies = targetCompanies.slice(batchStart, batchStart + 2);

  for (const company of iterationCompanies) {
    if (circuitBreaker && !circuitBreaker.isAvailable('greenhouse') && !circuitBreaker.isAvailable('lever') && !circuitBreaker.isAvailable('ashby')) {
      logger.warn('[JobFinderRunner] All ATS providers circuit-broken, skipping direct ATS queries');
      break;
    }

    if (!circuitBreaker || circuitBreaker.isAvailable('greenhouse')) {
      try {
        const gh = await fetchGreenhouseJobs(company, company);
        candidates.push(...gh);
        queriesExecuted++;
        circuitBreaker?.recordSuccess('greenhouse');
      } catch (err: any) {
        circuitBreaker?.recordFailure('greenhouse', err.status);
        logger.warn('[JobFinderRunner] Greenhouse fetch error for company', { company, error: err.message });
      }
    }

    if (!circuitBreaker || circuitBreaker.isAvailable('lever')) {
      try {
        const lev = await fetchLeverJobs(company, company);
        candidates.push(...lev);
        queriesExecuted++;
        circuitBreaker?.recordSuccess('lever');
      } catch (err: any) {
        circuitBreaker?.recordFailure('lever', err.status);
        logger.warn('[JobFinderRunner] Lever fetch error for company', { company, error: err.message });
      }
    }

    if (!circuitBreaker || circuitBreaker.isAvailable('ashby')) {
      try {
        const ash = await fetchAshbyJobs(company, company);
        candidates.push(...ash);
        queriesExecuted++;
        circuitBreaker?.recordSuccess('ashby');
      } catch (err: any) {
        circuitBreaker?.recordFailure('ashby', err.status);
        logger.warn('[JobFinderRunner] Ashby fetch error for company', { company, error: err.message });
      }
    }
  }

  // 2. Google Search Grounding Channel with progressive query refinement
  let selectedRoles: string[] = [];
  let locationClause = targetLocations[0] || 'Remote';
  let queryTargetDesc = '';

  if (iteration === 1) {
    // Iteration 1: Primary role titles
    selectedRoles = targetRoleTitles.slice(0, 2);
    queryTargetDesc = `Primary roles: ${selectedRoles.join(', ')} | Loc: ${locationClause}`;
  } else if (iteration === 2) {
    // Iteration 2: Secondary role titles or primary role + top skills
    selectedRoles = targetRoleTitles.slice(2, 4);
    if (selectedRoles.length === 0 && targetRoleTitles.length > 0) {
      selectedRoles = targetRoleTitles.slice(0, 1);
    }
    const skillKeyword = targetSkills[0] ? ` + skill:${targetSkills[0]}` : '';
    queryTargetDesc = `Refined roles: ${selectedRoles.join(', ')}${skillKeyword} | Loc: ${locationClause}`;
  } else {
    // Iteration 3: Broadened search with sector or secondary location
    selectedRoles = targetRoleTitles.slice(0, 2);
    if (targetLocations.length > 1) {
      locationClause = targetLocations[1];
    }
    queryTargetDesc = `Broadened roles: ${selectedRoles.join(', ')} | Loc: ${locationClause}`;
  }

  if (selectedRoles.length > 0) {
    const rawQuery = `(site:greenhouse.io OR site:lever.co OR site:jobs.ashbyhq.com OR site:jobs.gem.com OR site:careers.workable.com) ("${selectedRoles.join('" OR "')}") ("${locationClause}")`;
    const piiCheck = assertNoPII(rawQuery, context);

    if (!piiCheck.passed) {
      piiAssertionPassed = false;
      piiViolations.push(...piiCheck.violations);
      logger.warn('[JobFinderRunner] Outbound search query failed PII pre-flight check', {
        violations: piiCheck.violations,
      });
    } else {
      let exaDiscoveredCount = 0;
      const exaKey = process.env.EXA_API_KEY;

      // 2A. Primary: Exa Neural ATS Search (Iteration 1 only to optimize search cost - AGY-193)
      if (iteration === 1 && exaKey && (!circuitBreaker || circuitBreaker.isAvailable('exa'))) {
        try {
          const exaCandidates = await executeExaDiscovery(
            selectedRoles,
            [locationClause],
            context
          );
          queriesExecuted++;
          if (exaCandidates.length > 0) {
            candidates.push(...exaCandidates);
            exaDiscoveredCount = exaCandidates.length;
            circuitBreaker?.recordSuccess('exa');
            logger.info('[JobFinderRunner] Ingested candidate listings from Exa Neural Search', {
              count: exaDiscoveredCount,
            });
          }
        } catch (err: any) {
          circuitBreaker?.recordFailure('exa', err?.status);
          logger.warn('[JobFinderRunner] Exa Neural Search failed, falling back to Google Search', {
            error: err.message,
          });
        }
      }

      // 2B. Secondary / Fallback: Google Search Grounding (Iteration > 1 or Exa yielded 0 / unavailable)
      if (exaDiscoveredCount === 0 && (!circuitBreaker || circuitBreaker.isAvailable('googleSearch'))) {
        try {
          const grounded = await executeSearchGroundingDiscovery(
            selectedRoles,
            [locationClause],
            undefined,
            context
          );
          if (grounded.length > 0) {
            candidates.push(...grounded);
            queriesExecuted++;
            circuitBreaker?.recordSuccess('googleSearch');
          }
        } catch (err: any) {
          circuitBreaker?.recordFailure('googleSearch', err.status);
          logger.warn('[JobFinderRunner] Search Grounding fetch error', { error: err.message });
        }
      }
    }
  }

  // T059: Fallback to stub generator ONLY in mock/test environments
  if (candidates.length === 0 && (isMockEnv() || process.env.NODE_ENV === 'test')) {
    return {
      candidates: generateStubListingCandidates(candidateId, context),
      piiAssertionPassed,
      piiViolations,
      queriesExecuted,
      queryTarget: queryTargetDesc || 'Mock Stub Provider',
    };
  }

  return {
    candidates,
    piiAssertionPassed,
    piiViolations,
    queriesExecuted,
    queryTarget: queryTargetDesc || 'Direct ATS / Search Grounding',
  };
}

/**
 * Pre-ranks candidate listings by relevance to target roles, domain, and skills
 * before deep 5-dimension LLM evaluation to avoid prompt token explosion.
 */
export function rankCandidatesForScoring(
  candidates: ListingCandidate[],
  context: CandidateContextSnapshot,
  maxCandidates: number = 15
): ListingCandidate[] {
  const brief = context.searchBrief || {};
  const targetRoles = (brief.targetJobs?.exampleRoleTitles || []).map((r: any) =>
    (typeof r === 'string' ? r : r.text).toLowerCase()
  );
  const targetLevel = (brief.targetJobs?.levelFloor?.value || '').toLowerCase();
  const wantsSkills = (brief.skillsAndTools?.wantsToWorkWith || []).map((s: any) =>
    (typeof s === 'string' ? s : s.text).toLowerCase()
  );

  const scored = candidates.map((c) => {
    let score = 0;
    const titleLower = c.title.toLowerCase();

    // 1. Search Grounding leads are already search-targeted
    if (c.source?.type === 'SEARCH_GROUNDED') {
      score += 200;
    }

    // 2. Direct Target Role Overlap
    for (const role of targetRoles) {
      if (titleLower.includes(role)) {
        score += 150;
      } else {
        const words = role.split(/\s+/).filter((w: string) => w.length > 3);
        const matches = words.filter((w: string) => titleLower.includes(w));
        score += (matches.length / (words.length || 1)) * 80;
      }
    }

    // 3. Technical & Domain keywords
    if (/technical program manager|tpm|principal program manager|lead program manager/i.test(c.title)) {
      score += 120;
    } else if (/program manager|product manager|engineering manager|technical lead/i.test(c.title)) {
      score += 60;
    }
    if (/infrastructure|distributed systems|compute|cloud|platform|security|ai\/ml/i.test(c.title)) {
      score += 40;
    }

    // 4. Target Level match
    if (targetLevel && titleLower.includes(targetLevel)) {
      score += 30;
    }

    // 5. Skills overlap
    for (const skill of wantsSkills) {
      if (titleLower.includes(skill)) {
        score += 20;
      }
    }

    return { candidate: c, score };
  });

  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, maxCandidates).map((s) => s.candidate);
}

/**
 * Core discovery bounded agentic loop runner (FR-001, FR-021 / Plan A2).
 */
export async function runJobDiscovery(
  candidateId: string,
  options?: JobDiscoveryOptions & {
    linkChecker?: typeof checkLinkDisposition;
    jevEvaluator?: JevEvaluator;
  }
): Promise<JobDiscoveryResult> {
  const config = getJobDiscoveryConfig();
  const date = getTodayDateStringUTC();
  const startTime = new Date().toISOString();

  const maxYield = options?.maxYield ?? config.maxYield;
  const maxIterations = options?.maxIterations ?? DEFAULT_MAX_ITERATIONS;
  const maxQueries = options?.maxQueries ?? DEFAULT_MAX_QUERIES;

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

  const allDiscoveredRawCandidates: ListingCandidate[] = [];
  const sourcesQueriedSet = new Set<string>();
  const stageFailureReasons: string[] = [];

  try {
    // 3. Hydrate Candidate Context Snapshot
    const context = await jobFinderContextSource.hydrate(candidateId);
    const linkChecker =
      options?.linkChecker ||
      (process.env.NODE_ENV === 'test'
        ? async (url: string) => {
            if (isJobAggregatorUrl(url)) {
              return {
                active: false,
                disposition: 'REDIRECTED_OR_STALE' as const,
                error: `Third-party job aggregator URL rejected: ${url}`,
                finalUrl: url,
              };
            }
            if (isGenericCareersLandingPage(url)) {
              return {
                active: false,
                disposition: 'REDIRECTED_OR_STALE' as const,
                error: `Generic careers landing page URL rejected: ${url}`,
                finalUrl: url,
              };
            }
            const isDead = url.includes('404') || url.includes('dead') || url.includes('410') || url.includes('expired');
            const isStale = url.includes('stale') || url.includes('redirect');
            return {
              active: !isDead && !isStale,
              disposition: isStale
                ? ('REDIRECTED_OR_STALE' as const)
                : isDead
                  ? ('DEAD_ENDPOINT' as const)
                  : ('ALIVE' as const),
              status: isDead ? 404 : 200,
              finalUrl: url,
            };
          }
        : checkLinkDisposition);

    const circuitBreaker = new ProviderCircuitBreaker();

    const accumulatedValidatedListings: DiscoveredJobListing[] = [];
    const seenIdentityHashesInRun = new Set<string>();
    const seenNormalizedUrlsInRun = new Set<string>();
    const seenCompanyTitleKeysInRun = new Set<string>();
    const allRunEvaluatedDealbreakers = new Set<string>();

    let totalQueriesExecuted = 0;
    let consecutiveZeroYieldCount = 0;
    let totalUnscoredCount = 0;
    let overallPiiAssertionPassed = true;
    const loopTrace: LoopTraceStep[] = [];

    // 3. Multi-Step Bounded Agentic Discovery Loop (FR-021)
    for (let iteration = 1; iteration <= maxIterations; iteration++) {
      // Loop Guard 1: Target yield reached
      if (accumulatedValidatedListings.length >= maxYield) {
        if (loopTrace.length > 0) {
          loopTrace[loopTrace.length - 1].terminationReason = 'TARGET_YIELD_REACHED';
        }
        break;
      }

      // Loop Guard 2: Query budget exhausted
      if (totalQueriesExecuted >= maxQueries) {
        if (loopTrace.length > 0) {
          loopTrace[loopTrace.length - 1].terminationReason = 'QUERY_BUDGET_EXHAUSTED';
        }
        break;
      }

      // Loop Guard 3: Consecutive zero-yield termination
      if (consecutiveZeroYieldCount >= MAX_CONSECUTIVE_ZERO_YIELD) {
        if (loopTrace.length > 0) {
          loopTrace[loopTrace.length - 1].terminationReason = 'CONSECUTIVE_ZERO_YIELD';
        }
        break;
      }

      // 4. Ingest candidate listings for this iteration
      const {
        candidates: iterationCandidates,
        piiAssertionPassed,
        piiViolations,
        queriesExecuted,
        queryTarget,
      } = await ingestCandidateListings(candidateId, context, iteration, circuitBreaker);

      totalQueriesExecuted += queriesExecuted;
      if (!piiAssertionPassed) {
        overallPiiAssertionPassed = false;
        stageFailureReasons.push(...piiViolations);
      }

      allDiscoveredRawCandidates.push(...iterationCandidates);

      // 5. 30-Day Freshness Gate (Decision A4 / FR-008)
      const freshCandidates = filterFreshCandidates(iterationCandidates);

      // 6. Cross-Lifecycle Deduplication (checks historical Firestore + intra-run uniqueness)
      const unreturnedFromDb = await filterUnreturnedCandidates(candidateId, freshCandidates);
      const unreturnedCandidates = unreturnedFromDb.filter((c) => {
        const normUrl = (c.candidate.url || '').trim().toLowerCase().replace(/\/+$/, '');
        const compNorm = (c.candidate.company || '').trim().toLowerCase();
        const companyTitleKey = `${compNorm}:${c.candidate.normalizedTitle}`;
        return (
          !seenIdentityHashesInRun.has(c.identityHash) &&
          (normUrl.length === 0 || !seenNormalizedUrlsInRun.has(normUrl)) &&
          !seenCompanyTitleKeysInRun.has(companyTitleKey)
        );
      });

      // 7. Deterministic Zero-LLM Dealbreaker Pre-Filter (US5 / AGY-152)
      const dealbreakerFilteredCandidates: ListingCandidate[] = [];
      const candidateDealbreakerMap = new Map<string, string[]>();

      for (const { candidate, identityHash } of unreturnedCandidates) {
        const dbResult = evaluateDealbreakers(candidate, context);
        dbResult.dealbreakerVectorApplied.forEach((rule) => allRunEvaluatedDealbreakers.add(rule));

        if (dbResult.isViolated) {
          logger.info('[JobFinderRunner] Dropping listing violating dealbreakers (Zero LLM)', {
            company: candidate.company,
            title: candidate.title,
            violations: dbResult.violations,
          });
          continue;
        }

        dealbreakerFilteredCandidates.push(candidate);
        candidateDealbreakerMap.set(identityHash, dbResult.dealbreakerVectorApplied);
        candidateDealbreakerMap.set(candidate.url, dbResult.dealbreakerVectorApplied);
      }

      // 8. Batched Evidentiary Scoring Stage (US3 / US5 / AGY-136, AGY-154)
      let newlyQualifiedThisIteration = 0;
      if (dealbreakerFilteredCandidates.length > 0) {
        // Pre-rank candidates to prioritize target roles & search grounding before deep LLM scoring
        const candidatesToScore = rankCandidatesForScoring(
          dealbreakerFilteredCandidates,
          context,
          20
        );

        const evaluatedListings = await evaluateListingCandidatesBatched(
          context,
          candidatesToScore,
          undefined,
          options?.jevEvaluator
        );

        for (const listing of evaluatedListings) {
          listing.scoringDetails.dealbreakerVectorApplied =
            candidateDealbreakerMap.get(listing.identityHash) ||
            candidateDealbreakerMap.get(listing.applicationUrl) ||
            [];
        }

        const qualifyingCandidates = evaluatedListings.filter((l) => l.scoringDetails.isQualified);
        const unscoredThisIteration = evaluatedListings.filter(
          (l) => l.scoringDetails.scoringStatus === 'UNSCORED'
        ).length;
        totalUnscoredCount += unscoredThisIteration;

        // Intra-Run Deduplication (Resolving B1):
        // Immediately add non-qualifiers and UNSCORED candidates to seen sets so they are not re-evaluated
        for (const listing of evaluatedListings) {
          if (!listing.scoringDetails.isQualified) {
            seenIdentityHashesInRun.add(listing.identityHash);
            const normUrl = (listing.applicationUrl || '').trim().toLowerCase().replace(/\/+$/, '');
            if (normUrl) seenNormalizedUrlsInRun.add(normUrl);
            const compNorm = (listing.company || '').trim().toLowerCase();
            seenCompanyTitleKeysInRun.add(`${compNorm}:${listing.normalizedTitle}`);
          }
        }

        // 9. Link Pre-Validation & Reachability Check
        for (const listing of qualifyingCandidates) {
          if (accumulatedValidatedListings.length >= maxYield) {
            break;
          }

          const normUrl = (listing.applicationUrl || '').trim().toLowerCase().replace(/\/+$/, '');
          const compNorm = (listing.company || '').trim().toLowerCase();
          const companyTitleKey = `${compNorm}:${listing.normalizedTitle}`;

          if (
            seenIdentityHashesInRun.has(listing.identityHash) ||
            (normUrl.length > 0 && seenNormalizedUrlsInRun.has(normUrl)) ||
            seenCompanyTitleKeysInRun.has(companyTitleKey)
          ) {
            logger.info('[JobFinderRunner] Discarding intra-run duplicate listing', {
              title: listing.title,
              company: listing.company,
              url: listing.applicationUrl,
            });
            continue;
          }

          let linkCheck: any;
          try {
            linkCheck = await linkChecker(listing.applicationUrl);
          } catch (err: any) {
            linkCheck = { active: false, disposition: 'DEAD_ENDPOINT', error: err.message };
          }

          if (!linkCheck.active || linkCheck.disposition === 'REDIRECTED_OR_STALE') {
            logger.info('[JobFinderRunner] Discarding inactive or stale redirect listing', {
              title: listing.title,
              company: listing.company,
              url: listing.applicationUrl,
              disposition: linkCheck.disposition,
            });
            // Mark reachability failure as seen so it is not re-checked in subsequent iterations
            seenIdentityHashesInRun.add(listing.identityHash);
            if (normUrl.length > 0) {
              seenNormalizedUrlsInRun.add(normUrl);
            }
            seenCompanyTitleKeysInRun.add(companyTitleKey);
            continue;
          }

          listing.verifiedAt = new Date().toISOString();
          if (linkCheck.finalUrl) {
            listing.canonicalUrl = linkCheck.finalUrl;
          }

          seenIdentityHashesInRun.add(listing.identityHash);
          if (normUrl.length > 0) {
            seenNormalizedUrlsInRun.add(normUrl);
          }
          seenCompanyTitleKeysInRun.add(companyTitleKey);
          accumulatedValidatedListings.push(listing);
          newlyQualifiedThisIteration++;
        }
      }

      // Update zero-yield streak tracking
      if (newlyQualifiedThisIteration === 0) {
        consecutiveZeroYieldCount++;
      } else {
        consecutiveZeroYieldCount = 0;
      }

      // Record iteration telemetry step
      const isLastIteration =
        iteration === maxIterations ||
        accumulatedValidatedListings.length >= maxYield ||
        totalQueriesExecuted >= maxQueries ||
        consecutiveZeroYieldCount >= MAX_CONSECUTIVE_ZERO_YIELD;

      const terminationReason =
        accumulatedValidatedListings.length >= maxYield
          ? 'TARGET_YIELD_REACHED'
          : totalQueriesExecuted >= maxQueries
            ? 'QUERY_BUDGET_EXHAUSTED'
            : consecutiveZeroYieldCount >= MAX_CONSECUTIVE_ZERO_YIELD
              ? 'CONSECUTIVE_ZERO_YIELD'
              : iteration === maxIterations
                ? 'MAX_ITERATIONS_REACHED'
                : undefined;

      loopTrace.push({
        iteration,
        queryTarget,
        queryType: iteration === 1 ? 'HYBRID' : 'SEARCH_GROUNDED',
        candidatesFetchedCount: iterationCandidates.length,
        freshCandidatesCount: freshCandidates.length,
        unreturnedCandidatesCount: unreturnedCandidates.length,
        qualifyingCandidatesCount: newlyQualifiedThisIteration,
        consecutiveZeroYieldCount,
        accumulatedYield: accumulatedValidatedListings.length,
        terminationReason: isLastIteration ? terminationReason : undefined,
      });

      // Break if reached target yield or termination condition
      if (isLastIteration) {
        break;
      }
    }

    // 10. Persist Listings to Firestore under user_profiles/{candidateId}/job_listings/{hash}
    // Global tier re-sort before persistence to guarantee Direct > Adjacent ordering
    function getTierWeight(l: DiscoveredJobListing): number {
      const def = l.scoringDetails.jev?.defensibility;
      if (def === 'exceptional_direct_hire') return 4;
      if (def === 'defensible_adjacent_hire') return 3;
      return 1;
    }
    accumulatedValidatedListings.sort((a, b) => {
      const tierDiff = getTierWeight(b) - getTierWeight(a);
      if (tierDiff !== 0) return tierDiff;
      return b.scoringDetails.compositeScore - a.scoringDetails.compositeScore;
    });

    if (accumulatedValidatedListings.length > 0) {
      const batch = adminDb.batch();
      for (const listing of accumulatedValidatedListings) {
        const listingRef = adminDb.doc(
          `user_profiles/${candidateId}/job_listings/${listing.identityHash}`
        );
        batch.set(listingRef, listing);
      }
      await batch.commit();
    }

    const endTime = new Date().toISOString();
    const sourcesQueried = Array.from(
      new Set(allDiscoveredRawCandidates.map((c) => c.source.sourcePlatform))
    );

    // 11. Record Execution Attempt Telemetry
    if (totalUnscoredCount > 0 && accumulatedValidatedListings.length === 0) {
      if (!context.degradedReasons) context.degradedReasons = [];
      if (!context.degradedReasons.includes('JEV_UNAVAILABLE') && !context.degradedReasons.includes('MISSING_RESUME')) {
        context.degradedReasons.push('JEV_UNAVAILABLE');
      }
      context.isDegraded = true;
    }

    // Only listings that survived the 30-day freshness gate reach cross-run dedup, so
    // `freshCandidatesCount` is the population the dedup step actually considered. Using
    // `allDiscoveredRawCandidates` (populated pre-freshness) would classify an all-stale
    // sweep as "already returned" for listings that were never eligible.
    const totalFresh = loopTrace.reduce((acc, t) => acc + (t.freshCandidatesCount || 0), 0);
    const totalUnreturned = loopTrace.reduce((acc, t) => acc + (t.unreturnedCandidatesCount || 0), 0);
    const zeroYieldReason =
      accumulatedValidatedListings.length === 0
        ? totalFresh > 0 && totalUnreturned === 0
          ? 'ALL_PREVIOUSLY_RETURNED'
          : context.degradedReasons?.includes('MISSING_RESUME')
            ? 'MISSING_RESUME_EVIDENCE'
            : totalUnscoredCount > 0
              ? 'JEV_UNAVAILABLE'
              : 'NO_QUALIFYING_CANDIDATES'
        : undefined;

    const attemptData: Omit<ExecutionAttempt, 'attemptNumber'> = {
      startedAt: startTime,
      completedAt: endTime,
      status: 'SUCCESS',
      jobsDiscoveredCount: allDiscoveredRawCandidates.length,
      jobsQualifyingCount: accumulatedValidatedListings.length,
      jobsPersistedCount: accumulatedValidatedListings.length,
      sourcesQueried,
      stageFailureReasons,
      diagnostics: {
        isDegraded: context.isDegraded,
        degradedReasons: context.degradedReasons,
        unscoredCount: totalUnscoredCount,
        dealbreakerCountApplied: allRunEvaluatedDealbreakers.size,
        totalIterations: loopTrace.length,
        loopTrace,
        circuitBreakerStatus: circuitBreaker.getStatus(),
        zeroYield: accumulatedValidatedListings.length === 0,
        zeroYieldReason,
      },
    };

    await recordExecutionAttempt(candidateId, AGENT_ID, AGENT_VERSION, attemptData, date, {
      contextSourceFlags: context.statusFlags,
      piiAssertionPassed: overallPiiAssertionPassed,
    });

    return {
      candidateId,
      date,
      status: 'SUCCESS',
      jobsDiscoveredCount: allDiscoveredRawCandidates.length,
      jobsQualifyingCount: accumulatedValidatedListings.length,
      jobsPersistedCount: accumulatedValidatedListings.length,
      persistedListings: accumulatedValidatedListings,
      sourcesQueried,
      contextSourceFlags: context.statusFlags,
      piiAssertionPassed: overallPiiAssertionPassed,
      diagnostics: {
        isDegraded: context.isDegraded,
        degradedReasons: context.degradedReasons,
        unscoredCount: totalUnscoredCount,
        totalIterations: loopTrace.length,
        loopTrace,
        circuitBreakerStatus: circuitBreaker.getStatus(),
        zeroYield: accumulatedValidatedListings.length === 0,
        zeroYieldReason,
      },
    };
  } catch (err: any) {
    logger.error('[JobFinderRunner] Discovery run encountered an unhandled error', {
      candidateId,
      date,
      error: err?.message,
    });
    try {
      await recordExecutionAttempt(
        candidateId,
        AGENT_ID,
        AGENT_VERSION,
        {
          status: 'FAILED',
          startedAt: startTime,
          completedAt: new Date().toISOString(),
          jobsDiscoveredCount: allDiscoveredRawCandidates.length,
          jobsQualifyingCount: 0,
          jobsPersistedCount: 0,
          sourcesQueried: Array.from(sourcesQueriedSet),
          stageFailureReasons: stageFailureReasons.length > 0 ? stageFailureReasons : [err?.message || 'Unknown discovery error'],
          diagnostics: {
            error: err?.message || 'Unknown discovery error',
          },
        },
        date
      );
    } catch (auditErr: any) {
      logger.error('[JobFinderRunner] Failed to record FAILED execution attempt', {
        candidateId,
        date,
        error: auditErr?.message,
      });
    }
    throw err;
  } finally {
    if (lockResult.lockId) {
      await releaseLeaseLock(candidateId, lockResult.lockId);
    }
  }
}
