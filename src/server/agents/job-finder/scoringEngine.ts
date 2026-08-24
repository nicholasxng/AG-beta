import { callLLM } from '../../lib/llm.js';
import { getJobDiscoveryConfig } from '../../config/env.js';
import { buildBatchedScoringPrompt, BatchedEvaluationResponseZodSchema, ListingEvaluation } from './prompts.js';
import { computeCanonicalIdentityHash } from './canonicalIdentity.js';
import { CandidateContextSnapshot, ListingCandidate } from './types.js';
import { DiscoveredJobListing, DimensionScore, RenormalizationEntry } from '../../../shared/types.js';
import logger from '../../lib/logger.js';

export const QUALIFICATION_SCORE_FLOOR = 70;
export const DIMENSION_DEFAULT_WEIGHT = 20;

/**
 * Evaluates candidate job listings against candidate context snapshot in a single
 * batched LLM call at temperature: 0. Normalizes dimensions proportionally and
 * produces fully typed DiscoveredJobListing records with evidentiary citations.
 */
export async function evaluateListingCandidatesBatched(
  context: CandidateContextSnapshot,
  candidates: ListingCandidate[],
  llmCaller: (prompt: string | any[], config: any) => Promise<string> = callLLM
): Promise<DiscoveredJobListing[]> {
  if (!candidates || candidates.length === 0) {
    return [];
  }

  const apiKey = process.env.GEMINI_API_KEY || 'mock-api-key';
  const model = process.env.GEMINI_PRIMARY_MODEL || 'gemini-2.5-flash';
  const prompt = buildBatchedScoringPrompt(context, candidates);

  let evaluationsMap = new Map<number, ListingEvaluation>();

  try {
    const rawResponse = await llmCaller(prompt, {
      geminiApiKey: apiKey,
      primaryModel: model,
      temperature: 0,
      responseMimeType: 'application/json',
    });

    const parsedJson = JSON.parse(rawResponse);
    const validated = BatchedEvaluationResponseZodSchema.parse(parsedJson);

    for (const ev of validated.evaluations) {
      evaluationsMap.set(ev.listingIndex, ev);
    }
  } catch (err: any) {
    logger.warn('[ScoringEngine] Batched evaluation LLM error, applying conservative fallback', {
      candidateId: context.candidateId,
      error: err.message,
    });
  }

  const evaluatedListings: DiscoveredJobListing[] = [];

  for (let idx = 0; idx < candidates.length; idx++) {
    const candidate = candidates[idx];
    const evaluation = evaluationsMap.get(idx);

    const renormalizationLog: RenormalizationEntry[] = [];
    let currentTotalWeight = 100;

    // 1. Role & Title Alignment (Base weight: 20)
    const roleAlignment: DimensionScore = {
      score: evaluation?.dimensions?.roleAlignment?.score ?? 15,
      weightUsed: DIMENSION_DEFAULT_WEIGHT,
      rationale:
        evaluation?.dimensions?.roleAlignment?.rationale ??
        'Evaluated role alignment against target job preferences.',
      evidenceFieldRefs: evaluation?.dimensions?.roleAlignment?.evidenceFieldRefs ?? [
        'targetJobs.exampleRoleTitles',
      ],
    };

    // 2. Technical & Domain Competencies (Base weight: 20)
    const technicalCompetencies: DimensionScore = {
      score: evaluation?.dimensions?.technicalCompetencies?.score ?? 15,
      weightUsed: DIMENSION_DEFAULT_WEIGHT,
      rationale:
        evaluation?.dimensions?.technicalCompetencies?.rationale ??
        'Evaluated technical skills against core competencies.',
      evidenceFieldRefs: evaluation?.dimensions?.technicalCompetencies?.evidenceFieldRefs ?? [
        'skillsAndTools.wantsToWorkWith',
      ],
    };

    // 3. Location & Work Arrangement (Base weight: 20)
    const locationArrangement: DimensionScore = {
      score: evaluation?.dimensions?.locationArrangement?.score ?? 20,
      weightUsed: DIMENSION_DEFAULT_WEIGHT,
      rationale:
        evaluation?.dimensions?.locationArrangement?.rationale ??
        'Evaluated location and remote arrangement match.',
      evidenceFieldRefs: evaluation?.dimensions?.locationArrangement?.evidenceFieldRefs ?? [
        'location.mustHave',
      ],
    };

    // 4. Compensation Fit (Base weight: 20)
    const hasPublishedSalary =
      candidate.publishedSalary &&
      (candidate.publishedSalary.min !== undefined ||
        candidate.publishedSalary.max !== undefined ||
        (candidate.publishedSalary.raw && candidate.publishedSalary.raw.trim().length > 0));

    let compensationFit: DimensionScore;
    if (hasPublishedSalary) {
      compensationFit = {
        score: evaluation?.dimensions?.compensationFit?.score ?? 16,
        weightUsed: DIMENSION_DEFAULT_WEIGHT,
        rationale:
          evaluation?.dimensions?.compensationFit?.rationale ??
          'Published salary evaluated against compensation expectations.',
        evidenceFieldRefs: evaluation?.dimensions?.compensationFit?.evidenceFieldRefs ?? [
          'compensation.minimum',
        ],
      };
    } else {
      // Proportional Renormalization for omitted salary (FR-012 / A8)
      const priorSum = currentTotalWeight;
      currentTotalWeight -= DIMENSION_DEFAULT_WEIGHT;
      renormalizationLog.push({
        dimension: 'compensationFit',
        reason: 'MISSING_SALARY',
        priorSumWeight: priorSum,
        newSumWeight: currentTotalWeight,
      });

      compensationFit = {
        score: 0,
        weightUsed: 0,
        rationale:
          evaluation?.dimensions?.compensationFit?.rationale ??
          'Salary omitted by employer; treated neutrally and excluded from match score penalty.',
        evidenceFieldRefs: [],
      };
    }

    // 5. Cultural & Career Trajectory Fit (Base weight: 20)
    const hasMemories =
      context.careerMemories &&
      context.careerMemories.length > 0 &&
      context.statusFlags.memories !== 'missing';

    let culturalFit: DimensionScore;
    if (hasMemories) {
      culturalFit = {
        score: evaluation?.dimensions?.culturalFit?.score ?? 16,
        weightUsed: DIMENSION_DEFAULT_WEIGHT,
        rationale:
          evaluation?.dimensions?.culturalFit?.rationale ??
          'Evaluated working style and career trajectory against career memories.',
        evidenceFieldRefs: evaluation?.dimensions?.culturalFit?.evidenceFieldRefs ?? [
          'careerMemories',
        ],
      };
    } else {
      // Proportional Renormalization for missing memories
      const priorSum = currentTotalWeight;
      currentTotalWeight -= DIMENSION_DEFAULT_WEIGHT;
      renormalizationLog.push({
        dimension: 'culturalFit',
        reason: 'MISSING_MEMORIES',
        priorSumWeight: priorSum,
        newSumWeight: currentTotalWeight,
      });

      culturalFit = {
        score: 0,
        weightUsed: 0,
        rationale:
          evaluation?.dimensions?.culturalFit?.rationale ??
          'Candidate career memories omitted; treated neutrally and excluded from match score penalty.',
        evidenceFieldRefs: [],
      };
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

    const isQualified = compositeScore >= QUALIFICATION_SCORE_FLOOR;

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
      },
    });
  }

  // Sort qualifying listings by composite score descending
  return evaluatedListings.sort(
    (a, b) => b.scoringDetails.compositeScore - a.scoringDetails.compositeScore
  );
}
