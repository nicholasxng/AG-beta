import { callLLM } from '../../lib/llm';
import { getJobDiscoveryConfig } from '../../config/env';
import { buildBatchedScoringPrompt, BatchedEvaluationResponseZodSchema, ListingEvaluation } from './prompts';
import { computeCanonicalIdentityHash, normalizeTitle } from './canonicalIdentity';
import { CandidateContextSnapshot, ListingCandidate } from './types';
import { DiscoveredJobListing, DimensionScore, RenormalizationEntry } from '../../../shared/types';
import logger from '../../lib/logger';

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

  const apiKey = process.env.GEMINI_GROUNDING_API_KEY || process.env.GEMINI_API_KEY || 'mock-api-key';
  const model = process.env.GEMINI_GROUNDING_MODEL || process.env.GEMINI_PRIMARY_MODEL || 'gemini-3.6-flash';
  const CHUNK_SIZE = 5;
  const evaluationsMap = new Map<number, ListingEvaluation>();

  // Process in sub-batches of up to 5 candidates per prompt to avoid token truncation
  for (let chunkStart = 0; chunkStart < candidates.length; chunkStart += CHUNK_SIZE) {
    const chunkCandidates = candidates.slice(chunkStart, chunkStart + CHUNK_SIZE);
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
          evaluationsMap.set(chunkStart + ev.listingIndex, ev);
        }
      } else {
        logger.warn('[ScoringEngine] Zod validation failed on batched evaluation chunk', {
          chunkStart,
          error: validated.error.issues,
        });
      }
    } catch (err: any) {
      logger.warn('[ScoringEngine] Batched evaluation LLM error for chunk', {
        candidateId: context.candidateId,
        chunkStart,
        error: err.message,
      });
    }
  }

  const evaluatedListings: DiscoveredJobListing[] = [];

  for (let idx = 0; idx < candidates.length; idx++) {
    const candidate = candidates[idx];
    const evaluation = evaluationsMap.get(idx);

    const renormalizationLog: RenormalizationEntry[] = [];
    let currentTotalWeight = 100;

    // 1. Role & Title Alignment (Base weight: 20)
    // Zero-out score if evaluation failed so unverified jobs are never marked qualified
    const roleAlignment: DimensionScore = {
      score: evaluation?.dimensions?.roleAlignment?.score ?? 0,
      weightUsed: DIMENSION_DEFAULT_WEIGHT,
      rationale:
        evaluation?.dimensions?.roleAlignment?.rationale ??
        'Evaluation unavailable; role alignment scored 0.',
      evidenceFieldRefs: evaluation?.dimensions?.roleAlignment?.evidenceFieldRefs ?? [],
    };

    // 2. Technical & Domain Competencies (Base weight: 20)
    const technicalCompetencies: DimensionScore = {
      score: evaluation?.dimensions?.technicalCompetencies?.score ?? 0,
      weightUsed: DIMENSION_DEFAULT_WEIGHT,
      rationale:
        evaluation?.dimensions?.technicalCompetencies?.rationale ??
        'Evaluation unavailable; technical competencies scored 0.',
      evidenceFieldRefs: evaluation?.dimensions?.technicalCompetencies?.evidenceFieldRefs ?? [],
    };

    // 3. Location & Work Arrangement (Base weight: 20)
    const locationArrangement: DimensionScore = {
      score: evaluation?.dimensions?.locationArrangement?.score ?? 0,
      weightUsed: DIMENSION_DEFAULT_WEIGHT,
      rationale:
        evaluation?.dimensions?.locationArrangement?.rationale ??
        'Evaluation unavailable; location scored 0.',
      evidenceFieldRefs: evaluation?.dimensions?.locationArrangement?.evidenceFieldRefs ?? [],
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
        score: evaluation?.dimensions?.compensationFit?.score ?? 0,
        weightUsed: DIMENSION_DEFAULT_WEIGHT,
        rationale:
          evaluation?.dimensions?.compensationFit?.rationale ??
          'Published salary evaluated against compensation expectations.',
        evidenceFieldRefs: evaluation?.dimensions?.compensationFit?.evidenceFieldRefs ?? [],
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
        score: evaluation?.dimensions?.culturalFit?.score ?? 0,
        weightUsed: DIMENSION_DEFAULT_WEIGHT,
        rationale:
          evaluation?.dimensions?.culturalFit?.rationale ??
          'Evaluated working style and career trajectory against career memories.',
        evidenceFieldRefs: evaluation?.dimensions?.culturalFit?.evidenceFieldRefs ?? [],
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
      companyMarketContext: evaluation?.companyMarketContext,
      advisorTake: evaluation?.advisorTake,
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
    (a, b) => (b.scoringDetails?.compositeScore ?? 0) - (a.scoringDetails?.compositeScore ?? 0)
  );
}
