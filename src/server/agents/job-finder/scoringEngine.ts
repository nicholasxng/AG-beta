import { callLLM } from '../../lib/llm';
import { buildBatchedScoringPrompt, BatchedEvaluationResponseZodSchema, ListingNarrative } from './prompts';
import { computeCanonicalIdentityHash, normalizeTitle } from './canonicalIdentity';
import { CandidateContextSnapshot, ListingCandidate } from './types';
import { DiscoveredJobListing, DimensionScore, RenormalizationEntry, SearchBrief } from '../../../shared/types';
import { JevEvaluator, defaultJevEvaluator, JevEvaluationAnswers } from '../../lib/jev/jevEvaluator';
import logger from '../../lib/logger';

export const DIMENSION_DEFAULT_WEIGHT = 20;

function parseSalaryNumber(val: any): number | null {
  if (typeof val === 'number' && !isNaN(val)) return val;
  if (typeof val === 'string') {
    const cleaned = val.replace(/[^0-9.]/g, '');
    const num = parseFloat(cleaned);
    if (!isNaN(num)) {
      if (val.toLowerCase().includes('k') && num < 1000) return num * 1000;
      return num;
    }
  }
  return null;
}

function evaluateLocationFit(
  candidateLocation: ListingCandidate['location'],
  searchBrief?: SearchBrief
): DimensionScore {
  if (!searchBrief?.location) {
    return {
      score: 16,
      weightUsed: DIMENSION_DEFAULT_WEIGHT,
      rationale: 'Standard geographic fit; no specific location preferences configured.',
      evidenceFieldRefs: ['location'],
    };
  }

  const mustHave = (searchBrief.location.mustHave || []).map((l: any) =>
    (typeof l === 'string' ? l : l.text || '').toLowerCase()
  );
  const wouldLike = (searchBrief.location.wouldLike || []).map((l: any) =>
    (typeof l === 'string' ? l : l.text || '').toLowerCase()
  );
  const exclusions = (searchBrief.location.exclusions || []).map((l: any) =>
    (typeof l === 'string' ? l : l.text || '').toLowerCase()
  );

  const locCity = (candidateLocation.city || '').toLowerCase();
  const locState = (candidateLocation.state || '').toLowerCase();
  const locStr = `${locCity} ${locState}`.trim();
  const isRemote = candidateLocation.isRemote || candidateLocation.arrangement === 'remote';

  // 1. Exclusion conflicts
  for (const excl of exclusions) {
    if (excl && (locStr.includes(excl) || (excl.includes('remote') && isRemote))) {
      return {
        score: 0,
        weightUsed: DIMENSION_DEFAULT_WEIGHT,
        rationale: `Location conflicts with candidate exclusion criteria (${excl}).`,
        evidenceFieldRefs: ['location.exclusions'],
      };
    }
  }

  // 2. Remote arrangement check
  const wantsRemote = mustHave.some((m) => m.includes('remote')) || wouldLike.some((w) => w.includes('remote'));
  if (isRemote) {
    if (wantsRemote || mustHave.length === 0) {
      return {
        score: 20,
        weightUsed: DIMENSION_DEFAULT_WEIGHT,
        rationale: 'Remote arrangement directly matches candidate location preferences.',
        evidenceFieldRefs: ['location.mustHave'],
      };
    }
    return {
      score: 16,
      weightUsed: DIMENSION_DEFAULT_WEIGHT,
      rationale: 'Remote arrangement satisfies flexible geographic preferences.',
      evidenceFieldRefs: ['location.wouldLike'],
    };
  }

  const BAY_AREA_CITIES = [
    'san francisco',
    'san jose',
    'oakland',
    'santa clara',
    'sunnyvale',
    'palo alto',
    'mountain view',
    'berkeley',
    'fremont',
    'cupertino',
    'redwood city',
    'san mateo',
  ];

  // 3. Must-have match
  for (const mh of mustHave) {
    const city = (candidateLocation.city || '').toLowerCase().trim();
    const isBayAreaMatch =
      (mh.includes('bay area') || mh.includes('san francisco')) &&
      BAY_AREA_CITIES.includes(city);

    if (
      mh &&
      (locStr.includes(mh) ||
        mh.includes(locStr) ||
        (city.length > 2 && mh.includes(city)) ||
        isBayAreaMatch)
    ) {
      return {
        score: 20,
        weightUsed: DIMENSION_DEFAULT_WEIGHT,
        rationale: `Matches primary location preference (${candidateLocation.city || ''}, ${candidateLocation.state || ''}).`,
        evidenceFieldRefs: ['location.mustHave'],
      };
    }
  }

  // 4. Would-like match
  for (const wl of wouldLike) {
    const city = (candidateLocation.city || '').toLowerCase().trim();
    const isBayAreaMatch =
      (wl.includes('bay area') || wl.includes('san francisco') || wl.includes('northern california')) &&
      BAY_AREA_CITIES.includes(city);

    if (
      wl &&
      (locStr.includes(wl) ||
        wl.includes(locStr) ||
        (city.length > 2 && wl.includes(city)) ||
        isBayAreaMatch)
    ) {
      return {
        score: 16,
        weightUsed: DIMENSION_DEFAULT_WEIGHT,
        rationale: `Matches secondary location preference (${candidateLocation.city || ''}, ${candidateLocation.state || ''}).`,
        evidenceFieldRefs: ['location.wouldLike'],
      };
    }
  }

  if (mustHave.length === 0) {
    return {
      score: 16,
      weightUsed: DIMENSION_DEFAULT_WEIGHT,
      rationale: 'General geographic fit with candidate profile.',
      evidenceFieldRefs: ['location'],
    };
  }

  return {
    score: 12,
    weightUsed: DIMENSION_DEFAULT_WEIGHT,
    rationale: 'Location is outside primary preferences but does not conflict with active exclusions.',
    evidenceFieldRefs: ['location.mustHave'],
  };
}

function evaluateCompensationFit(
  candidate: ListingCandidate,
  context: CandidateContextSnapshot,
  currentTotalWeight: number
): {
  dimension: DimensionScore;
  newTotalWeight: number;
  renormalizationEntry?: RenormalizationEntry;
} {
  const hasPublishedSalary = Boolean(
    candidate.publishedSalary &&
      (candidate.publishedSalary.min !== undefined ||
        candidate.publishedSalary.max !== undefined ||
        (candidate.publishedSalary.raw && candidate.publishedSalary.raw.trim().length > 0))
  );

  if (!hasPublishedSalary) {
    // Proportional Renormalization for omitted salary (FR-012 / A8)
    const priorSum = currentTotalWeight;
    const newTotalWeight = currentTotalWeight - DIMENSION_DEFAULT_WEIGHT;
    const renormalizationEntry: RenormalizationEntry = {
      dimension: 'compensationFit',
      reason: 'MISSING_SALARY',
      priorSumWeight: priorSum,
      newSumWeight: newTotalWeight,
    };

    return {
      dimension: {
        score: 0,
        weightUsed: 0,
        rationale: 'Salary omitted by employer; treated neutrally and excluded from match score penalty.',
        evidenceFieldRefs: [],
      },
      newTotalWeight,
      renormalizationEntry,
    };
  }

  const candidateSalary =
    candidate.publishedSalary?.min ??
    candidate.publishedSalary?.max ??
    parseSalaryNumber(candidate.publishedSalary?.raw);

  const expectedMin = parseSalaryNumber(context.searchBrief?.compensation?.minimum?.value);

  let score = 16;
  let rationale = 'Published salary provided; within standard market expectation ranges.';

  if (candidateSalary && expectedMin) {
    if (candidateSalary >= expectedMin) {
      score = 20;
      rationale = `Published salary meets or exceeds candidate minimum expectation ($${expectedMin.toLocaleString()}).`;
    } else if (candidateSalary >= expectedMin * 0.9) {
      score = 14;
      rationale = `Published salary is within 10% below candidate minimum expectation ($${expectedMin.toLocaleString()}).`;
    } else {
      score = 6;
      rationale = `Published salary is significantly below candidate minimum expectation ($${expectedMin.toLocaleString()}).`;
    }
  }

  return {
    dimension: {
      score,
      weightUsed: DIMENSION_DEFAULT_WEIGHT,
      rationale,
      evidenceFieldRefs: ['compensation.minimum'],
    },
    newTotalWeight: currentTotalWeight,
  };
}

function evaluateCulturalFit(
  context: CandidateContextSnapshot,
  answers: JevEvaluationAnswers | undefined,
  currentTotalWeight: number
): {
  dimension: DimensionScore;
  newTotalWeight: number;
  renormalizationEntry?: RenormalizationEntry;
} {
  const hasMemories = Boolean(
    context.careerMemories &&
      context.careerMemories.length > 0 &&
      context.statusFlags.memories !== 'missing'
  );

  if (!hasMemories) {
    // Proportional Renormalization for missing memories (FR-012 / A8)
    const priorSum = currentTotalWeight;
    const newTotalWeight = currentTotalWeight - DIMENSION_DEFAULT_WEIGHT;
    const renormalizationEntry: RenormalizationEntry = {
      dimension: 'culturalFit',
      reason: 'MISSING_MEMORIES',
      priorSumWeight: priorSum,
      newSumWeight: newTotalWeight,
    };

    return {
      dimension: {
        score: 0,
        weightUsed: 0,
        rationale: 'Candidate career memories omitted; treated neutrally and excluded from match score penalty.',
        evidenceFieldRefs: [],
      },
      newTotalWeight,
      renormalizationEntry,
    };
  }

  const cultRaw = answers?.cultural_alignment?.score ?? 2;
  const score = Math.min(20, Math.max(0, Math.round((cultRaw / 4.0) * 20)));

  return {
    dimension: {
      score,
      weightUsed: DIMENSION_DEFAULT_WEIGHT,
      rationale: `Cultural and operating environment alignment: Level ${cultRaw.toFixed(2)}/4.0 based on career memories.`,
      evidenceFieldRefs: ['careerMemories'],
    },
    newTotalWeight: currentTotalWeight,
  };
}

function synthesizeRoleAlignment(answers: JevEvaluationAnswers | undefined): DimensionScore {
  const defChoice = answers?.hiring_manager_defensibility?.choice;
  const atsRisk = answers?.ats_keyword_vulnerability?.noul;
  const gapType = answers?.bridgeable_gap_type?.choice;

  let score = 0;
  let description = 'Indefensible mismatch: Functional discipline and core requirements do not align.';

  if (defChoice === 'exceptional_direct_hire') {
    score = 20;
    description = 'Direct match: Background and seniority directly satisfy primary responsibilities and core qualifications.';
  } else if (defChoice === 'defensible_adjacent_hire') {
    score = 8;
    description = `Defensible adjacent hire: Strong transferable skills and domain depth (${gapType || 'domain adaptation'}).`;
  } else if (defChoice === 'moderate_stretch_hire') {
    score = 4;
    description = `Moderate stretch: Relevant foundational skills with notable seniority or competency gaps (${gapType || 'stretch'}).`;
  }

  const atsText = typeof atsRisk === 'number' ? ` ATS keyword vulnerability: ${atsRisk.toFixed(2)}.` : '';

  return {
    score,
    weightUsed: DIMENSION_DEFAULT_WEIGHT,
    rationale: `${description}${atsText}`,
    evidenceFieldRefs: ['targetJobs.exampleRoleTitles'],
  };
}

function synthesizeTechnicalCompetencies(answers: JevEvaluationAnswers | undefined): DimensionScore {
  const depth = answers?.transferable_competency_depth?.score ?? 0;
  const score = Math.min(20, Math.max(0, Math.round((depth / 4.0) * 20)));

  return {
    score,
    weightUsed: DIMENSION_DEFAULT_WEIGHT,
    rationale: `Transferable competency depth: Level ${depth.toFixed(2)}/4.0 based on verified experience and track record.`,
    evidenceFieldRefs: ['resume.bullets'],
  };
}

/**
 * Evaluates candidate job listings against candidate context snapshot.
 *
 * Scoring Architecture (ADR-009):
 * 1. TypeSafe AI Jev (System 1) evaluates role defensibility, transferable competency depth,
 *    ATS vulnerability, bridgeable gaps, and cultural alignment per job.
 * 2. Deterministic calibration mappings compute 5 equal-weight dimensions (0-20 points).
 * 3. Proportional renormalization is preserved for omitted salary and missing memories.
 * 4. Pure Verdict Gate: isQualified <=> defensibility in {'exceptional_direct_hire', 'defensible_adjacent_hire'}.
 * 5. Gemini runs in parallel strictly for qualitative narrative (companyMarketContext, advisorTake).
 */
export async function evaluateListingCandidatesBatched(
  context: CandidateContextSnapshot,
  candidates: ListingCandidate[],
  llmCaller: (prompt: string | any[], config: any) => Promise<string> = callLLM,
  jevEvaluatorInstance: JevEvaluator = defaultJevEvaluator
): Promise<DiscoveredJobListing[]> {
  if (!candidates || candidates.length === 0) {
    return [];
  }

  // 1. Evaluate all candidates via TypeSafe Jev (System 1 Decision Engine)
  const jevResults = await jevEvaluatorInstance.evaluateListingsBatched(context, candidates);

  // 2. Identify qualifying candidates for targeted qualitative narrative generation
  const qualifyingIndices: number[] = [];
  const qualifyingCandidates: ListingCandidate[] = [];

  for (let i = 0; i < candidates.length; i++) {
    const defensibility = jevResults[i]?.answers?.hiring_manager_defensibility?.choice;
    if (defensibility === 'exceptional_direct_hire' || defensibility === 'defensible_adjacent_hire') {
      qualifyingIndices.push(i);
      qualifyingCandidates.push(candidates[i]);
    }
  }

  // 3. Concurrently generate qualitative narrative via Gemini STRICTLY for qualifying candidates
  const apiKey = process.env.GEMINI_GROUNDING_API_KEY || process.env.GEMINI_API_KEY || 'mock-api-key';
  const model = process.env.GEMINI_GROUNDING_MODEL || process.env.GEMINI_PRIMARY_MODEL || 'gemini-3.6-flash';
  const CHUNK_SIZE = 5;
  const narrativeMap = new Map<number, ListingNarrative>();

  if (qualifyingCandidates.length > 0) {
    for (let chunkStart = 0; chunkStart < qualifyingCandidates.length; chunkStart += CHUNK_SIZE) {
      const chunkCandidates = qualifyingCandidates.slice(chunkStart, chunkStart + CHUNK_SIZE);
      const prompt = buildBatchedScoringPrompt(context, chunkCandidates);

      try {
        const rawResponse = await llmCaller(prompt, {
          geminiApiKey: apiKey,
          primaryModel: model,
          temperature: 0,
          maxOutputTokens: 16384,
          responseMimeType: 'application/json',
        });

        const parsedJson = JSON.parse(rawResponse);
        const validated = BatchedEvaluationResponseZodSchema.safeParse(parsedJson);

        if (validated.success) {
          for (const ev of validated.data.evaluations) {
            const originalIndex = qualifyingIndices[chunkStart + ev.listingIndex];
            if (originalIndex !== undefined) {
              narrativeMap.set(originalIndex, ev);
            }
          }
        } else {
          logger.warn('[ScoringEngine] Zod validation failed on batched narrative chunk', {
            chunkStart,
            error: validated.error.issues,
          });
        }
      } catch (err: any) {
        logger.warn('[ScoringEngine] Batched narrative LLM error for chunk', {
          candidateId: context.candidateId,
          chunkStart,
          error: err.message,
        });
      }
    }
  }

  // 4. Assemble evaluated listings with calibrated deterministic mappings & native Jev blocks
  const evaluatedListings: DiscoveredJobListing[] = [];

  for (let idx = 0; idx < candidates.length; idx++) {
    const candidate = candidates[idx];
    const jevRes = jevResults[idx];
    const narrative = narrativeMap.get(idx);

    const renormalizationLog: RenormalizationEntry[] = [];
    let currentTotalWeight = 100;

    // Handle Jev evaluation failure (isolate as UNSCORED without failing batch)
    if (!jevRes || jevRes.status === 'UNSCORED') {
      const identityHash =
        candidate.identityHash ||
        computeCanonicalIdentityHash({
          company: candidate.company,
          title: candidate.title,
          location: candidate.location,
          reqId: candidate.reqId,
          url: candidate.url,
          level: candidate.level,
        });

      evaluatedListings.push({
        identityHash,
        candidateId: context.candidateId,
        title: candidate.title,
        normalizedTitle: candidate.normalizedTitle || candidate.title,
        company: candidate.company,
        location: candidate.location,
        level: candidate.level || normalizeTitle(candidate.title).level || 'unspecified',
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
        companyMarketContext: narrative?.companyMarketContext,
        advisorTake: narrative?.advisorTake,
        presentationStatus: 'DISMISSED',
        scoringDetails: {
          compositeScore: 0,
          rawSumScore: 0,
          rawSumWeight: 0,
          dimensions: {
            roleAlignment: { score: 0, weightUsed: 0, rationale: 'Jev evaluation timed out or failed.', evidenceFieldRefs: [] },
            technicalCompetencies: { score: 0, weightUsed: 0, rationale: 'Jev evaluation timed out or failed.', evidenceFieldRefs: [] },
            locationArrangement: { score: 0, weightUsed: 0, rationale: 'Jev evaluation timed out or failed.', evidenceFieldRefs: [] },
            compensationFit: { score: 0, weightUsed: 0, rationale: 'Jev evaluation timed out or failed.', evidenceFieldRefs: [] },
            culturalFit: { score: 0, weightUsed: 0, rationale: 'Jev evaluation timed out or failed.', evidenceFieldRefs: [] },
          },
          dealbreakerVectorApplied: [],
          isQualified: false,
          renormalizationLog: [],
          scoringStatus: 'UNSCORED',
        },
      });
      continue;
    }

    // 1. Role Alignment (Jev defensibility)
    const roleAlignment = synthesizeRoleAlignment(jevRes.answers);

    // 2. Technical Competencies (Jev transferable competency depth)
    const technicalCompetencies = synthesizeTechnicalCompetencies(jevRes.answers);

    // 3. Location & Work Arrangement (Deterministic candidate search brief alignment)
    const locationArrangement = evaluateLocationFit(candidate.location, context.searchBrief);

    // 4. Compensation Fit (Deterministic with proportional renormalization for omitted salary)
    const compResult = evaluateCompensationFit(candidate, context, currentTotalWeight);
    const compensationFit = compResult.dimension;
    currentTotalWeight = compResult.newTotalWeight;
    if (compResult.renormalizationEntry) {
      renormalizationLog.push(compResult.renormalizationEntry);
    }

    // 5. Cultural Fit (Jev cultural alignment with proportional renormalization for missing memories)
    const cultResult = evaluateCulturalFit(context, jevRes.answers, currentTotalWeight);
    const culturalFit = cultResult.dimension;
    currentTotalWeight = cultResult.newTotalWeight;
    if (cultResult.renormalizationEntry) {
      renormalizationLog.push(cultResult.renormalizationEntry);
    }

    // Calculate Proportional Normalized Composite Score (0-100)
    const rawSumScore =
      roleAlignment.score +
      technicalCompetencies.score +
      locationArrangement.score +
      compensationFit.score +
      culturalFit.score;

    const rawSumWeight =
      roleAlignment.weightUsed +
      technicalCompetencies.weightUsed +
      locationArrangement.weightUsed +
      compensationFit.weightUsed +
      culturalFit.weightUsed;

    const compositeScore =
      rawSumWeight > 0 ? Math.round((rawSumScore / rawSumWeight) * 100) : 0;

    // Native Verdict Qualification:
    // A listing qualifies iff Jev deems it an exceptional direct hire or defensible adjacent hire.
    const defensibilityChoice = jevRes.answers?.hiring_manager_defensibility?.choice;
    const isQualified =
      defensibilityChoice === 'exceptional_direct_hire' ||
      defensibilityChoice === 'defensible_adjacent_hire';

    const identityHash =
      candidate.identityHash ||
      computeCanonicalIdentityHash({
        company: candidate.company,
        title: candidate.title,
        location: candidate.location,
        reqId: candidate.reqId,
        url: candidate.url,
        level: candidate.level,
      });

    evaluatedListings.push({
      identityHash,
      candidateId: context.candidateId,
      title: candidate.title,
      normalizedTitle: candidate.normalizedTitle || candidate.title,
      company: candidate.company,
      location: candidate.location,
      level: candidate.level || normalizeTitle(candidate.title).level || 'unspecified',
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
      companyMarketContext: narrative?.companyMarketContext,
      advisorTake: narrative?.advisorTake,
      presentationStatus: isQualified ? 'PENDING_PRESENTATION' : 'DISMISSED',
      scoringDetails: {
        compositeScore,
        rawSumScore,
        rawSumWeight,
        dimensions: {
          roleAlignment,
          technicalCompetencies,
          locationArrangement,
          compensationFit,
          culturalFit,
        },
        dealbreakerVectorApplied: [],
        isQualified,
        renormalizationLog,
        scoringStatus: 'SCORED_JEV',
        jev: {
          defensibility: defensibilityChoice || 'indefensible_mismatch',
          competencyDepth: jevRes.answers?.transferable_competency_depth?.score ?? 0,
          atsKeywordVulnerability: Math.max(0, Math.min(1, jevRes.answers?.ats_keyword_vulnerability?.noul ?? 0)),
          gapType: jevRes.answers?.bridgeable_gap_type?.choice,
          culturalAlignment: jevRes.answers?.cultural_alignment?.score,
          confidence: jevRes.answers?.hiring_manager_defensibility?.confidence,
          latencyMs: jevRes.latencyMs,
        },
      },
    });
  }

  // Pre-sort evaluated listings by Tier:
  // Tier 1: exceptional_direct_hire (4)
  // Tier 2: defensible_adjacent_hire (3)
  // Tier 3: moderate_stretch_hire (2)
  // Tier 4: indefensible_mismatch / UNSCORED (1)
  // Sub-sorted by compositeScore descending, then competencyDepth descending
  function getTierWeight(l: DiscoveredJobListing): number {
    const def = l.scoringDetails.jev?.defensibility;
    if (def === 'exceptional_direct_hire') return 4;
    if (def === 'defensible_adjacent_hire') return 3;
    if (def === 'moderate_stretch_hire') return 2;
    return 1;
  }

  return evaluatedListings.sort((a, b) => {
    const tierDiff = getTierWeight(b) - getTierWeight(a);
    if (tierDiff !== 0) return tierDiff;

    const scoreDiff = b.scoringDetails.compositeScore - a.scoringDetails.compositeScore;
    if (scoreDiff !== 0) return scoreDiff;

    const depthA = a.scoringDetails.jev?.competencyDepth ?? 0;
    const depthB = b.scoringDetails.jev?.competencyDepth ?? 0;
    return depthB - depthA;
  });
}
