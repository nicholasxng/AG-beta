import { adminDb } from '../../api/lib/firestore-admin';
import { acquireLeaseLock, releaseLeaseLock } from '../_agent-kit/leaseLock';
import { withLlmSession } from '../../lib/llm';
import {
  getExecutionRecord,
  getTodayDateStringUTC,
  recordExecutionAttempt,
} from '../_agent-kit/executionRecordWriter';
import { jobFinderContextSource } from './contextSource';
import { filterUnreturnedCandidates } from './deduplication';
import {
  extractExplicitReqId,
  normalizeCompany,
  normalizeReqOrUrl,
} from './canonicalIdentity';
import { isQualifyingVerdict, simulateListingsBatch } from './simulator';
import { evaluateDealbreakers } from './dealbreakerFilter';
import { assertNoPII } from './piiAssertion';
import { fetchGreenhouseJobs } from './adapters/greenhouseAdapter';
import { fetchLeverJobs } from './adapters/leverAdapter';
import { fetchAshbyJobs } from './adapters/ashbyAdapter';
import { executeSearchGroundingDiscovery } from './adapters/googleSearchProvider';
import { executeExaDiscovery } from './adapters/exaAdapter';
import { discoverTargetCompanies, type CompanyScoutResult } from './companyScout';
import { filterFreshCandidates } from './freshnessFilter';
import { deriveLocationClauses } from './briefNormalization';
import {
  checkLinkDisposition,
  isJobAggregatorUrl,
  isGenericCareersLandingPage,
  retryTransientLinkCheck,
  shouldDiscardListingForLinkStatus,
} from '../../lib/link_checker';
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

export const AGENT_ID = 'job-finder';
export const AGENT_VERSION = '1.0.0';
export const DEFAULT_MAX_YIELD = 10;
export const DEFAULT_MAX_ITERATIONS = 3;
export const DEFAULT_MAX_QUERIES = 20;
export const MAX_CONSECUTIVE_ZERO_YIELD = 2;
export const MAX_LISTINGS_PER_COMPANY = 2;

export { ProviderCircuitBreaker };

/**
 * Derives the execution status from context quality and qualifying yield.
 *
 * A degraded run that persisted only mismatches is still a zero-yield run for
 * retry purposes; the 24-hour guard must not suppress the next attempt.
 */
export function deriveRunStatus(
  context: Pick<CandidateContextSnapshot, 'isDegraded' | 'statusFlags'>,
  qualifyingCount: number,
  stageFailureReasons: string[],
): ExecutionAttempt['status'] {
  if (context.statusFlags.searchBrief !== 'present') {
    return 'PARTIAL';
  }
  if (context.isDegraded && qualifyingCount === 0) {
    return 'PARTIAL';
  }
  if (stageFailureReasons.length > 0) {
    return 'PARTIAL';
  }
  return 'SUCCESS';
}

/**
 * Creates candidate mock listings for test/mock execution based on candidate context.
 */
export function generateStubListingCandidates(
  _candidateId: string,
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
  circuitBreaker?: ProviderCircuitBreaker,
  options?: {
    remainingQueryBudget?: number;
    enableMockFallback?: boolean;
    seedCompanies?: string[];
  }
): Promise<{
  candidates: ListingCandidate[];
  piiAssertionPassed: boolean;
  piiViolations: string[];
  queriesExecuted: number;
  queryTarget: string;
  providerFailures: string[];
  providerSuccesses: string[];
}> {
  const candidates: ListingCandidate[] = [];
  const brief = context.searchBrief || {};
  let piiAssertionPassed = true;
  const piiViolations: string[] = [];
  const providerFailures: string[] = [];
  const providerSuccesses: string[] = [];
  let queriesExecuted = 0;
  const queryBudget = Math.max(0, options?.remainingQueryBudget ?? DEFAULT_MAX_QUERIES);

  const targetCompanies = [
    ...(brief.targetCompanies?.wouldLike || []).map((s: any) =>
      typeof s === 'string' ? s : s.text
    ),
    ...(brief.targetCompanies?.similarTo || []).map((s: any) =>
      typeof s === 'string' ? s : s.text
    ),
    ...(options?.seedCompanies || []),
  ].filter(Boolean);

  const uniqueTargetCompanies: string[] = [];
  const seenTargetCompanies = new Set<string>();
  for (const company of targetCompanies) {
    const key = normalizeCompany(company);
    if (!key || seenTargetCompanies.has(key)) continue;
    seenTargetCompanies.add(key);
    uniqueTargetCompanies.push(company);
  }

  const targetRoleTitles = (brief.targetJobs?.exampleRoleTitles || [])
    .map((s: any) => (typeof s === 'string' ? s : s.text))
    .filter(Boolean);

  const targetLocations = deriveLocationClauses(brief);
  const targetSkills = (brief.skillsAndTools?.wantsToWorkWith || [])
    .map((s: any) => (typeof s === 'string' ? s : s.text))
    .filter(Boolean);

  // Reserve at least 1 query slot for Channel 2 (Search-Grounded / Exa fallback) when role titles exist
  const reserveForSearchChannel = targetRoleTitles.length > 0 && queryBudget > 1 ? 1 : 0;
  const atsQueryCap = Math.max(0, queryBudget - reserveForSearchChannel);

  // 1. Direct ATS Ingestion Channel (Greenhouse, Lever, Ashby)
  // Partition target companies across iterations (batch of 2 per iteration)
  const batchStart = (iteration - 1) * 2;
  const iterationCompanies = uniqueTargetCompanies.slice(batchStart, batchStart + 2);

  for (const company of iterationCompanies) {
    if (queriesExecuted >= atsQueryCap) {
      break;
    }
    if (
      circuitBreaker &&
      !circuitBreaker.isAvailable('greenhouse') &&
      !circuitBreaker.isAvailable('lever') &&
      !circuitBreaker.isAvailable('ashby')
    ) {
      logger.warn('[JobFinderRunner] All ATS providers circuit-broken, skipping direct ATS queries');
      break;
    }

    if (queriesExecuted < atsQueryCap && (!circuitBreaker || circuitBreaker.isAvailable('greenhouse'))) {
      try {
        queriesExecuted++;
        const gh = await fetchGreenhouseJobs(company, company);
        candidates.push(...gh);
        providerSuccesses.push('greenhouse');
        circuitBreaker?.recordSuccess('greenhouse');
      } catch (err: any) {
        circuitBreaker?.recordFailure('greenhouse', err.status);
        providerFailures.push(`GREENHOUSE_FETCH_FAILED: ${company}: ${err.message}`);
        logger.warn('[JobFinderRunner] Greenhouse fetch error for company', { company, error: err.message });
      }
    }

    if (queriesExecuted < atsQueryCap && (!circuitBreaker || circuitBreaker.isAvailable('lever'))) {
      try {
        queriesExecuted++;
        const lev = await fetchLeverJobs(company, company);
        candidates.push(...lev);
        providerSuccesses.push('lever');
        circuitBreaker?.recordSuccess('lever');
      } catch (err: any) {
        circuitBreaker?.recordFailure('lever', err.status);
        providerFailures.push(`LEVER_FETCH_FAILED: ${company}: ${err.message}`);
        logger.warn('[JobFinderRunner] Lever fetch error for company', { company, error: err.message });
      }
    }

    if (queriesExecuted < atsQueryCap && (!circuitBreaker || circuitBreaker.isAvailable('ashby'))) {
      try {
        queriesExecuted++;
        const ash = await fetchAshbyJobs(company, company);
        candidates.push(...ash);
        providerSuccesses.push('ashby');
        circuitBreaker?.recordSuccess('ashby');
      } catch (err: any) {
        circuitBreaker?.recordFailure('ashby', err.status);
        providerFailures.push(`ASHBY_FETCH_FAILED: ${company}: ${err.message}`);
        logger.warn('[JobFinderRunner] Ashby fetch error for company', { company, error: err.message });
      }
    }
  }

  // 2. Google Search Grounding & Exa Channel with progressive query refinement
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

  if (selectedRoles.length > 0 && queriesExecuted < queryBudget) {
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
      if (
        iteration === 1 &&
        exaKey &&
        queriesExecuted < queryBudget &&
        (!circuitBreaker || circuitBreaker.isAvailable('exa'))
      ) {
        try {
          queriesExecuted++;
          const exaCandidates = await executeExaDiscovery(
            selectedRoles,
            [locationClause],
            context
          );
          providerSuccesses.push('exa');
          circuitBreaker?.recordSuccess('exa');
          if (exaCandidates.length > 0) {
            candidates.push(...exaCandidates);
            exaDiscoveredCount = exaCandidates.length;
            logger.info('[JobFinderRunner] Ingested candidate listings from Exa Neural Search', {
              count: exaDiscoveredCount,
            });
          }
        } catch (err: any) {
          circuitBreaker?.recordFailure('exa', err?.status);
          providerFailures.push(`EXA_SEARCH_FAILED: ${err.message}`);
          logger.warn('[JobFinderRunner] Exa Neural Search failed, falling back to Google Search', {
            error: err.message,
          });
        }
      }

      // 2B. Secondary / Fallback: Google Search Grounding (Iteration > 1 or Exa yielded 0 / unavailable)
      if (
        exaDiscoveredCount === 0 &&
        queriesExecuted < queryBudget &&
        (!circuitBreaker || circuitBreaker.isAvailable('googleSearch'))
      ) {
        try {
          queriesExecuted++;
          const grounded = await executeSearchGroundingDiscovery(
            selectedRoles,
            [locationClause],
            undefined,
            context
          );
          providerSuccesses.push('googleSearch');
          circuitBreaker?.recordSuccess('googleSearch');
          if (grounded.length > 0) {
            candidates.push(...grounded);
          }
        } catch (err: any) {
          circuitBreaker?.recordFailure('googleSearch', err.status);
          providerFailures.push(`GOOGLE_SEARCH_FAILED: ${err.message}`);
          logger.warn('[JobFinderRunner] Search Grounding fetch error', { error: err.message });
        }
      }
    }
  }

  // T059: Fallback to stub generator ONLY in mock/test environments when not explicitly disabled
  const allowMockFallback =
    options?.enableMockFallback !== false && (isMockEnv() || process.env.NODE_ENV === 'test');
  if (candidates.length === 0 && allowMockFallback) {
    return {
      candidates: generateStubListingCandidates(candidateId, context),
      piiAssertionPassed,
      piiViolations,
      queriesExecuted,
      queryTarget: queryTargetDesc || 'Mock Stub Provider',
      providerFailures,
      providerSuccesses: [...providerSuccesses, 'mock'],
    };
  }

  return {
    candidates,
    piiAssertionPassed,
    piiViolations,
    queriesExecuted,
    queryTarget: queryTargetDesc || 'Direct ATS / Search Grounding',
    providerFailures,
    providerSuccesses,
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

    // 6. Heavy penalty for non-technical disciplines
    if (/account director|account executive|sales|recruiter|people partner|office manager|legal|counsel|marketing|finance manager|payroll/i.test(c.title)) {
      score -= 200;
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
  options?: JobDiscoveryOptions & { linkChecker?: typeof checkLinkDisposition }
): Promise<JobDiscoveryResult> {
  // Consistent per-run session id (spec Edge Case: Background Scheduled Runs)
  // so every OpenCode Go request in this sweep shares prompt-cache affinity.
  return withLlmSession(`bg_${candidateId}`, () => runJobDiscoveryInner(candidateId, options));
}

async function runJobDiscoveryInner(
  candidateId: string,
  options?: JobDiscoveryOptions & { linkChecker?: typeof checkLinkDisposition }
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

    const accumulatedQualifyingListings: DiscoveredJobListing[] = [];
    const accumulatedMismatchListings: DiscoveredJobListing[] = [];
    const seenIdentityHashesInRun = new Set<string>();
    const seenNormalizedUrlsInRun = new Set<string>();
    const seenCompanyTitleKeysInRun = new Set<string>();
    const allRunEvaluatedDealbreakers = new Set<string>();
    const qualifyingCountsByCompany = new Map<string, number>();

    let totalQueriesExecuted = 0;
    let consecutiveZeroYieldCount = 0;
    let overallPiiAssertionPassed = true;
    const loopTrace: LoopTraceStep[] = [];

    // Company-first discovery: find a few unfamiliar companies that match the
    // brief, then let the existing direct ATS adapters query them. Tests and
    // mock environments skip the outbound call unless exercised directly.
    const companyScout: CompanyScoutResult = isMockEnv()
      ? { query: null, companies: [], queriesExecuted: 0, skippedReason: 'MOCK_ENV' }
      : await discoverTargetCompanies(context.searchBrief, {
          remainingQueryBudget: maxQueries,
        });
    totalQueriesExecuted += companyScout.queriesExecuted;
    const scoutCompanyNames = companyScout.companies.map((company) => company.name);

    // 3. Multi-Step Bounded Agentic Discovery Loop (FR-021)
    for (let iteration = 1; iteration <= maxIterations; iteration++) {
      // Loop Guard 1: Target yield reached (strictly caps qualifying listings per FR-014)
      if (accumulatedQualifyingListings.length >= maxYield) {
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
        providerFailures,
        providerSuccesses,
      } = await ingestCandidateListings(candidateId, context, iteration, circuitBreaker, {
        remainingQueryBudget: Math.max(0, maxQueries - totalQueriesExecuted),
        enableMockFallback: options?.enableMockFallback,
        seedCompanies: scoutCompanyNames,
      });

      totalQueriesExecuted += queriesExecuted;
      if (!piiAssertionPassed) {
        overallPiiAssertionPassed = false;
        stageFailureReasons.push(...piiViolations);
      }
      // Only treat provider errors as a stage failure when no provider in this
      // iteration succeeded. A failed primary with a healthy fallback that
      // returns zero results is a legitimate empty run, not an outage.
      if (providerFailures.length > 0 && providerSuccesses.length === 0) {
        stageFailureReasons.push(...providerFailures);
      }

      allDiscoveredRawCandidates.push(...iterationCandidates);

      // 5. 30-Day Freshness Gate (Decision A4 / FR-008)
      const freshCandidates = filterFreshCandidates(iterationCandidates);

      // 6. Cross-Lifecycle Deduplication (checks historical Firestore + intra-run uniqueness)
      const unreturnedFromDb = await filterUnreturnedCandidates(candidateId, freshCandidates);
      const unreturnedCandidates = unreturnedFromDb.filter((c) => {
        const normUrl = normalizeReqOrUrl('', c.candidate.url);
        const compNorm = normalizeCompany(c.candidate.company);
        const explicitReq = extractExplicitReqId(c.candidate.reqId, c.candidate.url);
        const companyTitleKey = explicitReq
          ? `${compNorm}:${c.candidate.normalizedTitle}:${explicitReq}`
          : `${compNorm}:${c.candidate.normalizedTitle}`;
        return (
          !seenIdentityHashesInRun.has(c.identityHash) &&
          (normUrl.length === 0 || !seenNormalizedUrlsInRun.has(normUrl)) &&
          !seenCompanyTitleKeysInRun.has(companyTitleKey)
        );
      });

      // 7. Deterministic Zero-LLM Dealbreaker Pre-Filter (US5 / AGY-152)
      // Note: Violating candidates are dropped prior to simulation. Evaluated rules are tracked at the run level
      // via allRunEvaluatedDealbreakers. Per-candidate dealbreaker maps were deprecated with LegacyScoringDetails.
      const dealbreakerFilteredCandidates: ListingCandidate[] = [];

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

        candidate.identityHash = identityHash;
        dealbreakerFilteredCandidates.push(candidate);
      }

      // 8. Link Pre-Validation & Intra-Run Deduplication (Stage 2 Hygiene Gate - FR-002, Principle III)
      let newlyQualifiedThisIteration = 0;
      if (dealbreakerFilteredCandidates.length > 0) {
        const candidatesToVerify = rankCandidatesForScoring(
          dealbreakerFilteredCandidates,
          context,
          15
        );

        const verifiedCandidates: ListingCandidate[] = [];
        for (const candidate of candidatesToVerify) {
          const identityHash = candidate.identityHash!;
          const normUrl = normalizeReqOrUrl('', candidate.url);
          const compNorm = normalizeCompany(candidate.company);
          const explicitReq = extractExplicitReqId(candidate.reqId, candidate.url);
          const companyTitleKey = explicitReq
            ? `${compNorm}:${candidate.normalizedTitle}:${explicitReq}`
            : `${compNorm}:${candidate.normalizedTitle}`;

          if (
            seenIdentityHashesInRun.has(identityHash) ||
            (normUrl.length > 0 && seenNormalizedUrlsInRun.has(normUrl)) ||
            seenCompanyTitleKeysInRun.has(companyTitleKey)
          ) {
            logger.info('[JobFinderRunner] Discarding intra-run duplicate listing', {
              title: candidate.title,
              company: candidate.company,
              url: candidate.url,
            });
            continue;
          }

          let linkCheck: any;
          try {
            linkCheck = await retryTransientLinkCheck(linkChecker, candidate.url);
          } catch (err: any) {
            linkCheck = { active: false, disposition: 'DEAD_ENDPOINT', error: err.message };
          }

          if (shouldDiscardListingForLinkStatus(linkCheck)) {
            logger.info('[JobFinderRunner] Discarding inactive or stale redirect listing', {
              title: candidate.title,
              company: candidate.company,
              url: candidate.url,
              disposition: linkCheck.disposition,
            });
            continue;
          }

          if (!linkCheck.active && linkCheck.disposition === 'TRANSIENT') {
            candidate.needsVerification = true;
            logger.info('[JobFinderRunner] Keeping listing with unverified link after transient failure', {
              title: candidate.title,
              company: candidate.company,
              url: candidate.url,
              disposition: linkCheck.disposition,
            });
          }

          if (linkCheck.finalUrl) {
            candidate.canonicalUrl = linkCheck.finalUrl;
          }

          seenIdentityHashesInRun.add(identityHash);
          if (normUrl.length > 0) {
            seenNormalizedUrlsInRun.add(normUrl);
          }
          seenCompanyTitleKeysInRun.add(companyTitleKey);
          verifiedCandidates.push(candidate);
        }

        // 9. Shift-Left Application Simulator (Stage 3 - FR-005, FR-014)
        if (verifiedCandidates.length > 0) {
          const simulatedListings = await simulateListingsBatch(
            verifiedCandidates,
            context,
            {
              jevEvaluator: options?.jevEvaluator,
            }
          );

          for (const listing of simulatedListings) {
            const isQualifying = Boolean(listing.simulation && isQualifyingVerdict(listing.simulation.verdict));

            // maxYield strictly caps qualifying listings; mismatch listings do not consume maxYield
            if (isQualifying && accumulatedQualifyingListings.length >= maxYield) {
              continue;
            }

            if (!listing.simulationProgress) {
              listing.simulationProgress = {
                completedPunchlistIds: [],
                updatedAt: listing.verifiedAt,
              };
            }

            if (isQualifying) {
              const companyKey = normalizeCompany(listing.company);
              const companyCount = qualifyingCountsByCompany.get(companyKey) || 0;
              if (companyCount >= MAX_LISTINGS_PER_COMPANY) {
                logger.info('[JobFinderRunner] Skipping listing over per-company yield cap', {
                  company: listing.company,
                  title: listing.title,
                  limit: MAX_LISTINGS_PER_COMPANY,
                });
                continue;
              }
              qualifyingCountsByCompany.set(companyKey, companyCount + 1);
              accumulatedQualifyingListings.push(listing);
              newlyQualifiedThisIteration++;
            } else {
              accumulatedMismatchListings.push(listing);
            }
          }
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
        accumulatedQualifyingListings.length >= maxYield ||
        totalQueriesExecuted >= maxQueries ||
        consecutiveZeroYieldCount >= MAX_CONSECUTIVE_ZERO_YIELD;

      const terminationReason =
        accumulatedQualifyingListings.length >= maxYield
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
        accumulatedYield: accumulatedQualifyingListings.length,
        terminationReason: isLastIteration ? terminationReason : undefined,
      });

      // Break if reached target yield or termination condition
      if (isLastIteration) {
        break;
      }
    }

    const allPersistedListings: DiscoveredJobListing[] = [
      ...accumulatedQualifyingListings,
      ...accumulatedMismatchListings,
    ];

    // 10. Persist Listings to Firestore under user_profiles/{candidateId}/job_listings/{hash}
    if (allPersistedListings.length > 0) {
      const batch = adminDb.batch();
      for (const listing of allPersistedListings) {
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

    // Missing profile context is not a clean success. A degraded run that
    // still qualified at least one role can stand as SUCCESS; a degraded
    // zero-qualifying-yield run must be PARTIAL so the 24-hour guard retries.
    const runStatus = deriveRunStatus(
      context,
      accumulatedQualifyingListings.length,
      stageFailureReasons,
    );

    // 11. Record Execution Attempt Telemetry
    const attemptData: Omit<ExecutionAttempt, 'attemptNumber'> = {
      startedAt: startTime,
      completedAt: endTime,
      status: runStatus,
      jobsDiscoveredCount: allDiscoveredRawCandidates.length,
      jobsQualifyingCount: accumulatedQualifyingListings.length,
      jobsPersistedCount: allPersistedListings.length,
      sourcesQueried,
      stageFailureReasons,
      diagnostics: {
        isDegraded: context.isDegraded,
        degradedReasons: context.degradedReasons,
        dealbreakerCountApplied: allRunEvaluatedDealbreakers.size,
        totalIterations: loopTrace.length,
        totalQueriesExecuted,
        loopTrace,
        circuitBreakerStatus: circuitBreaker.getStatus(),
        zeroYield: accumulatedQualifyingListings.length === 0,
        zeroYieldReason: accumulatedQualifyingListings.length === 0 ? 'NO_QUALIFYING_CANDIDATES' : undefined,
        companyScout: {
          query: companyScout.query,
          companies: scoutCompanyNames,
          queriesExecuted: companyScout.queriesExecuted,
          skippedReason: companyScout.skippedReason,
        },
      },
    };

    await recordExecutionAttempt(candidateId, AGENT_ID, AGENT_VERSION, attemptData, date, {
      contextSourceFlags: context.statusFlags,
      piiAssertionPassed: overallPiiAssertionPassed,
    });

    return {
      candidateId,
      date,
      status: runStatus,
      jobsDiscoveredCount: allDiscoveredRawCandidates.length,
      jobsQualifyingCount: accumulatedQualifyingListings.length,
      jobsPersistedCount: allPersistedListings.length,
      persistedListings: allPersistedListings,
      sourcesQueried,
      contextSourceFlags: context.statusFlags,
      piiAssertionPassed: overallPiiAssertionPassed,
      diagnostics: {
        isDegraded: context.isDegraded,
        totalIterations: loopTrace.length,
        totalQueriesExecuted,
        loopTrace,
        circuitBreakerStatus: circuitBreaker.getStatus(),
        dealbreakerCountApplied: allRunEvaluatedDealbreakers.size,
        zeroYield: accumulatedQualifyingListings.length === 0,
        companyScout: {
          query: companyScout.query,
          companies: scoutCompanyNames,
          queriesExecuted: companyScout.queriesExecuted,
          skippedReason: companyScout.skippedReason,
        },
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
