import { callLLM } from '../../lib/llm';
import { buildBatchedScoringPrompt, BatchedEvaluationResponseZodSchema, ListingNarrative } from './prompts';
import { computeCanonicalIdentityHash, normalizeTitle } from './canonicalIdentity';
import { CandidateContextSnapshot, ListingCandidate } from './types';
import { DiscoveredJobListing, DimensionScore, RenormalizationEntry, SearchBrief } from '../../../shared/types';
import { JevEvaluator, defaultJevEvaluator, JevEvaluationAnswers } from '../../lib/jev/jevEvaluator';
import logger from '../../lib/logger';

export const SUBSTANTIVE_DIMENSION_MAX = 50;

/**
 * Defensible Adjacent Hire Calibration:
 * In a recruiter first screen, a candidate with defensible adjacent domain or discipline experience
 * (e.g., strong engineering fundamentals adapting to an adjacent domain) is a solid interview candidate.
 * Awarding 35/50 (70%) for defensibility combined with demonstrated competency depth (20–40/50)
 * correctly places these candidates in the 55–75 composite match band.
 */
export const DEFENSIBLE_ADJACENT_SCORE = 35;

function evaluateLocationFit(
  candidateLocation: ListingCandidate['location'],
  _searchBrief?: SearchBrief
): DimensionScore {
  const isRemote = candidateLocation.isRemote || candidateLocation.arrangement === 'remote';
  let rationale = 'Standard geographic fit; no specific exclusions violated. Logistical filter passed (0 points).';

  if (isRemote) {
    rationale = 'Remote arrangement recorded for candidate review. Logistical filter passed (0 points).';
  } else if (candidateLocation.city) {
    const locStr = [candidateLocation.city, candidateLocation.state].filter(Boolean).join(', ');
    rationale = `Location (${locStr}) recorded for candidate review. Logistical filter passed (0 points).`;
  }

  return {
    score: 0,
    weightUsed: 0,
    rationale,
    evidenceFieldRefs: ['location'],
  };
}

function evaluateCompensationFit(
  candidate: ListingCandidate,
  _context: CandidateContextSnapshot
): DimensionScore {
  const rawSalary = candidate.publishedSalary?.raw;
  let rationale = 'No published salary specified; treated neutrally with zero score penalty.';

  if (rawSalary && rawSalary.trim().length > 0) {
    rationale = `Published compensation (${rawSalary.trim()}) recorded for candidate review. Logistical filter passed (0 points).`;
  }

  return {
    score: 0,
    weightUsed: 0,
    rationale,
    evidenceFieldRefs: rawSalary ? ['publishedSalary'] : [],
  };
}

function evaluateCulturalFit(
  _context: CandidateContextSnapshot,
  answers: JevEvaluationAnswers | undefined
): DimensionScore {
  const cultRaw = answers?.cultural_alignment?.score;
  const rationale = cultRaw !== undefined
    ? `Cultural alignment: Level ${cultRaw.toFixed(2)}/4.0 evaluated neutrally in substantive match score (0 points).`
    : 'Cultural alignment evaluated neutrally in substantive match score (0 points).';

  return {
    score: 0,
    weightUsed: 0,
    rationale,
    evidenceFieldRefs: ['careerMemories'],
  };
}

function synthesizeRoleAlignment(answers: JevEvaluationAnswers | undefined): DimensionScore {
  const defChoice = answers?.hiring_manager_defensibility?.choice;
  const atsRisk = answers?.ats_keyword_vulnerability?.noul;
  const gapType = answers?.bridgeable_gap_type?.choice;

  let score = 0;
  let description = 'Indefensible mismatch: Functional discipline and core requirements do not align.';

  if (defChoice === 'exceptional_direct_hire') {
    score = SUBSTANTIVE_DIMENSION_MAX;
    description = 'Direct match: Background and seniority directly satisfy primary responsibilities and core qualifications.';
  } else if (defChoice === 'defensible_adjacent_hire') {
    score = DEFENSIBLE_ADJACENT_SCORE;
    description = `Defensible adjacent hire: Strong transferable skills and domain depth (${gapType || 'domain adaptation'}).`;
  } else if (defChoice === 'moderate_stretch_hire') {
    score = 20;
    description = `Moderate stretch: Relevant foundational skills with notable seniority or competency gaps (${gapType || 'stretch'}).`;
  }

  const atsText = typeof atsRisk === 'number' ? ` ATS keyword vulnerability: ${atsRisk.toFixed(2)}.` : '';

  return {
    score,
    weightUsed: SUBSTANTIVE_DIMENSION_MAX,
    rationale: `${description}${atsText}`,
    evidenceFieldRefs: ['targetJobs.exampleRoleTitles'],
  };
}

function synthesizeTechnicalCompetencies(answers: JevEvaluationAnswers | undefined): DimensionScore {
  const depth = answers?.transferable_competency_depth?.score ?? 0;
  const score = Math.min(SUBSTANTIVE_DIMENSION_MAX, Math.max(0, Math.round((depth / 4.0) * SUBSTANTIVE_DIMENSION_MAX)));

  return {
    score,
    weightUsed: SUBSTANTIVE_DIMENSION_MAX,
    rationale: `Transferable competency depth: Level ${depth.toFixed(2)}/4.0 based on verified experience and track record.`,
    evidenceFieldRefs: ['resume.bullets'],
  };
}

/**
 * Evaluates candidate job listings against candidate context snapshot.
 *
 * Recruiter-First Screening Architecture:
 * 1. TypeSafe AI Jev (System 1) evaluates role defensibility, transferable competency depth,
 *    ATS vulnerability, bridgeable gaps, and cultural alignment per job.
 * 2. Pure Substantive 50/50 Model:
 *    - Role Defensibility: up to 50 points based on hiring manager defensibility verdict.
 *    - Competency Depth: up to 50 points based on verified transferable depth (0.0–4.0 -> 0–50).
 *    - Logistics (Location, Compensation, Cultural Fit) receive 0 points and 0 weight.
 *      Deterministic dealbreaker boundaries are strictly enforced pre-LLM in dealbreakerFilter.ts.
 * 3. Pure Verdict Gate: isQualified <=> defensibility in {'exceptional_direct_hire', 'defensible_adjacent_hire'}.
 * 4. Gemini runs strictly for qualitative narrative (companyMarketContext, advisorTake) in the voice of
 *    that specific employer's lead internal recruiter, grounded in Jev's underwriting verdict.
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
      const chunkJev = chunkCandidates.map((_, i) => jevResults[qualifyingIndices[chunkStart + i]]);
      const prompt = buildBatchedScoringPrompt(context, chunkCandidates, chunkJev);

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
          rawSumWeight: 100,
          dimensions: {
            roleAlignment: { score: 0, weightUsed: SUBSTANTIVE_DIMENSION_MAX, rationale: 'Jev evaluation timed out or failed.', evidenceFieldRefs: [] },
            technicalCompetencies: { score: 0, weightUsed: SUBSTANTIVE_DIMENSION_MAX, rationale: 'Jev evaluation timed out or failed.', evidenceFieldRefs: [] },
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

    // 1. Role Alignment (Jev defensibility: up to 50 pts)
    const roleAlignment = synthesizeRoleAlignment(jevRes.answers);

    // 2. Technical Competencies (Jev transferable competency depth: up to 50 pts)
    const technicalCompetencies = synthesizeTechnicalCompetencies(jevRes.answers);

    // 3. Location & Work Arrangement (Deterministic candidate search brief alignment: 0 pts, informational)
    const locationArrangement = evaluateLocationFit(candidate.location, context.searchBrief);

    // 4. Compensation Fit (Deterministic: 0 pts, informational)
    const compensationFit = evaluateCompensationFit(candidate, context);

    // 5. Cultural Fit (Jev cultural alignment: 0 pts, informational)
    const culturalFit = evaluateCulturalFit(context, jevRes.answers);

    // Calculate Substantive Recruiter First Screen Score (0-100)
    // 100% substantive fit: Role Defensibility (50 pts) + Competency Depth (50 pts)
    const rawSumScore = roleAlignment.score + technicalCompetencies.score;
    const rawSumWeight = 100;
    const compositeScore = Math.max(0, Math.min(100, rawSumScore));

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
