import { adminDb } from '../../api/lib/firestore-admin';
import { acquireLeaseLock, releaseLeaseLock } from '../_agent-kit/leaseLock';
import { recordExecutionAttempt } from '../_agent-kit/executionRecordWriter';
import { PhemeContextSource } from './contextSource';
import { searchWithExa, searchWithGoogleGrounding, ProviderCircuitBreaker } from '../../lib/search';
import { assertPhemeQueryNoPII } from './piiAssertion';
import { buildRelevanceGatePrompt, type RelevanceGateResult } from './prompts';
import { callLLMWithResponse } from '../../lib/llm';
import logger from '../../lib/logger';
import {
  MarketSignalSchema,
  type CandidateMarketContext,
  type MarketSignal,
  type MarketTelemetry,
  type SignalConfidence,
  type SourceTier,
} from './types';

export const AGENT_ID = 'market-pulse';
export const AGENT_VERSION = '1.0.0';
export const MAX_ACTIVE_SIGNALS = 5;
export const DEDUP_WINDOW_DAYS = 60;

export interface MarketPulseSweepOptions {
  cadence?: 'weekly' | 'monthly';
  force?: boolean;
  circuitBreaker?: ProviderCircuitBreaker;
}

export interface MarketPulseSweepResult {
  status: 'SUCCESS' | 'HALTED_SPARSE' | 'LOCKED' | 'FAILED';
  cadence: 'weekly' | 'monthly';
  evaluatedCount: number;
  passedGateCount: number;
  persistedCount: number;
  signals: MarketSignal[];
  reason?: string;
  error?: string;
}

function normalizeText(text: string): string {
  return text.toLowerCase().replace(/[^a-z0-9]/g, ' ').replace(/\s+/g, ' ').trim();
}

/**
 * Deduplicates newly surfaced signals against previously seen signals (active, dismissed, saved_to_prep)
 * within the 60-day cross-sweep deduplication window. (T016 / FR-005)
 */
export function deduplicateSignals(
  newCandidates: MarketSignal[],
  existingSignals: MarketSignal[]
): MarketSignal[] {
  const existingUrls = new Set<string>();
  const existingNormalizedStatements = new Set<string>();

  const cutoff = Date.now() - DEDUP_WINDOW_DAYS * 24 * 3600 * 1000;

  for (const sig of existingSignals) {
    const isPermanent = sig.status === 'dismissed' || sig.status === 'saved_to_prep';
    const timestamp = sig.retrievedAt ? new Date(sig.retrievedAt).getTime() : Date.now();
    if (isPermanent || timestamp >= cutoff) {
      if (sig.sourceUrl) {
        existingUrls.add(sig.sourceUrl.trim().toLowerCase());
      }
      const norm = `${sig.targetEntity.toLowerCase()}:${normalizeText(sig.statement)}`;
      existingNormalizedStatements.add(norm);
    }
  }

  const result: MarketSignal[] = [];
  const seenInBatch = new Set<string>();

  for (const candidate of newCandidates) {
    const urlKey = candidate.sourceUrl?.trim().toLowerCase();
    const stmtKey = `${candidate.targetEntity.toLowerCase()}:${normalizeText(candidate.statement)}`;

    if (urlKey && existingUrls.has(urlKey)) {
      continue;
    }
    if (existingNormalizedStatements.has(stmtKey)) {
      continue;
    }
    if (seenInBatch.has(stmtKey) || (urlKey && seenInBatch.has(urlKey))) {
      continue;
    }

    if (urlKey) seenInBatch.add(urlKey);
    seenInBatch.add(stmtKey);
    result.push(candidate);
  }

  return result;
}

/**
 * Detects contradictory signals for the same entity across the sweep and caps confidence
 * to "medium" or "unverified", surfacing tension honestly per specification. (T016)
 */
export function detectContradictoryClaims(signals: MarketSignal[]): MarketSignal[] {
  const entityGroups = new Map<string, MarketSignal[]>();

  for (const sig of signals) {
    const entity = sig.targetEntity.toLowerCase();
    const group = entityGroups.get(entity) || [];
    group.push(sig);
    entityGroups.set(entity, group);
  }

  const expansionRegex = /\b(?:expand(?:ing|ed|s|ion)?|expansion|grow(?:th|ing)?|hir(?:ing|e|es)?|headcount\s+increase|openings?|scale|scaling)\b/i;
  const contractionRegex = /\b(?:layoff(?:s)?|cut(?:s|ting)?|freeze|restructur(?:ing|ed)?|reduction|downsize|downsizing)\b/i;

  const adjustedSignals: MarketSignal[] = [];

  for (const [, group] of entityGroups) {
    const hasExpansion = group.some((s) => expansionRegex.test(s.statement));
    const hasContraction = group.some((s) => contractionRegex.test(s.statement));

    if (hasExpansion && hasContraction) {
      for (const sig of group) {
        let newConf: SignalConfidence = sig.confidence;
        if (sig.confidence === 'high') {
          newConf = 'medium';
        }
        let stmt = sig.statement;
        if (!stmt.includes('Tension/Contradiction')) {
          stmt = `${stmt} [Tension/Contradiction: Conflicting reports on hiring vs restructuring]`;
        }
        adjustedSignals.push({
          ...sig,
          confidence: newConf,
          statement: stmt,
        });
      }
    } else {
      adjustedSignals.push(...group);
    }
  }

  return adjustedSignals;
}

/**
 * Detects whether a source URL belongs to a community tier platform (FR-003).
 */
export function isCommunityUrl(url: string): boolean {
  return /(?:reddit\.com|teamblind\.com|news\.ycombinator\.com|x\.com|twitter\.com|linkedin\.com|substack\.com|medium\.com)/i.test(url);
}

/**
 * Evaluates candidate raw web content through the "So What?" relevance gate.
 */
export async function evaluateRelevanceGate(
  context: CandidateMarketContext,
  targetEntity: string,
  entityType: 'company' | 'topic',
  rawItem: { title: string; url: string; text: string; publishedDate?: string }
): Promise<RelevanceGateResult> {
  const prompt = buildRelevanceGatePrompt({
    targetEntity,
    entityType,
    primaryRole: context.primaryRole,
    seniorityLevel: context.seniorityLevel,
    sourceTitle: rawItem.title,
    sourceUrl: rawItem.url,
    rawText: rawItem.text,
  });

  try {
    const response = await callLLMWithResponse(prompt, {
      temperature: 0,
      geminiApiKey: process.env.GEMINI_API_KEY || 'mock-key',
      primaryModel: process.env.GEMINI_PRIMARY_MODEL,
      fallbackModel: process.env.GEMINI_FALLBACK_MODEL,
      thinkingBudget: 0,
    });

    const text = typeof response === 'string' ? response : response.text || '';
    const jsonMatch = text.match(/\{[\s\S]*\}/);
    if (jsonMatch) {
      const parsed = JSON.parse(jsonMatch[0]);
      let sourceTier = (parsed.sourceTier as SourceTier) || 'industry_press';
      // URL-based tier override: ensure community URLs are never classified as primary/industry (MEDIUM-1 / FR-003)
      if (isCommunityUrl(rawItem.url)) {
        sourceTier = 'community';
      }
      let confidence = (parsed.confidence as SignalConfidence) || 'medium';
      if (sourceTier === 'community') {
        confidence = 'unverified';
      }
      return {
        passed: Boolean(parsed.passed),
        statement: parsed.statement || rawItem.title,
        strategicImplication: parsed.strategicImplication || 'Review recent technical and organizational developments.',
        sourceTier,
        confidence,
        reasonForDiscard: parsed.reasonForDiscard,
      };
    }
  } catch (err: any) {
    logger.warn('LLM Relevance Gate call failed, applying fallback heuristic evaluation', {
      error: err.message,
    });
  }

  // Fallback heuristic evaluation
  const isGenericPr = /press\s+release|award|q\d\s+earnings\s+call|announces\s+quarterly/i.test(rawItem.title);
  if (isGenericPr) {
    return {
      passed: false,
      statement: rawItem.title,
      strategicImplication: '',
      sourceTier: 'industry_press',
      confidence: 'unverified',
      reasonForDiscard: 'Generic PR or earnings announcement lacking engineering relevance.',
    };
  }

  const isPrimary = /(?:engineering|tech|blog)\./i.test(rawItem.url);
  const isCommunity = isCommunityUrl(rawItem.url);
  const sourceTier: SourceTier = isCommunity ? 'community' : isPrimary ? 'primary' : 'industry_press';
  const confidence: SignalConfidence = isCommunity ? 'unverified' : isPrimary ? 'high' : 'medium';

  return {
    passed: true,
    statement: rawItem.title,
    strategicImplication: `Highlight relevant experience and architecture competencies for ${targetEntity}.`,
    sourceTier,
    confidence,
  };
}

/**
 * Executes an ambient background intelligence sweep for a candidate (T015 & T016).
 */
export async function runMarketPulseSweep(
  candidateId: string,
  options: MarketPulseSweepOptions = {},
  customContextSource?: PhemeContextSource
): Promise<MarketPulseSweepResult> {
  const cadence = options.cadence || 'weekly';
  const startTime = Date.now();

  // 1. Context Hydration & Sparse Profile Guard (FR-015)
  const contextSource = customContextSource || new PhemeContextSource();
  const context = await contextSource.hydrate(candidateId);

  if (context.isSparse) {
    logger.info('Halting MarketPulse sweep: Candidate profile is sparse', {
      candidateId,
      reason: context.sparseReason,
    });
    return {
      status: 'HALTED_SPARSE',
      cadence,
      evaluatedCount: 0,
      passedGateCount: 0,
      persistedCount: 0,
      signals: [],
      reason: context.sparseReason || 'Candidate profile is sparse.',
    };
  }

  // 2. Acquire Distributed Lease Lock (T015)
  const lockResult = await acquireLeaseLock(candidateId, AGENT_ID);
  if (!lockResult.acquired) {
    logger.warn('MarketPulse sweep locked by another active run', {
      candidateId,
      reason: lockResult.reason,
    });
    return {
      status: 'LOCKED',
      cadence,
      evaluatedCount: 0,
      passedGateCount: 0,
      persistedCount: 0,
      signals: [],
      reason: 'Active lease lock held by another process.',
    };
  }

  let evaluatedCount = 0;
  let passedGateCount = 0;
  const rawCandidateSignals: MarketSignal[] = [];

  try {
    // 3. Determine Targets based on Cadence (CR-MED-7 / FR-001)
    const targetEntities: Array<{ name: string; type: 'company' | 'topic' }> = [];

    if (cadence === 'weekly') {
      const companies = context.targetCompanies.slice(0, 5);
      for (const comp of companies) {
        targetEntities.push({ name: comp, type: 'company' });
      }
    } else {
      const topics = context.curatedTopics.slice(0, 5);
      for (const topic of topics) {
        targetEntities.push({ name: topic, type: 'topic' });
      }
    }

    if (targetEntities.length === 0) {
      logger.info(`Halting MarketPulse ${cadence} sweep: No ${cadence === 'weekly' ? 'target companies' : 'curated topics'} configured`, {
        candidateId,
        cadence,
      });
      return {
        status: 'HALTED_SPARSE',
        cadence,
        evaluatedCount: 0,
        passedGateCount: 0,
        persistedCount: 0,
        signals: [],
        reason: `No ${cadence === 'weekly' ? 'target companies' : 'curated topics'} configured for ${cadence} sweep.`,
      };
    }

    const circuitBreaker = options.circuitBreaker || new ProviderCircuitBreaker(2);

    // 4. Fetch Existing Signals for Pre-Gate & Cross-Sweep Deduplication (T016 / CR-MED-9 / T024H)
    const existingSignalsRef = adminDb.collection(`user_profiles/${candidateId}/market_signals`);
    const existingSnap = await existingSignalsRef.get();
    const existingSignals: MarketSignal[] = existingSnap.docs.map((d: any) => ({
      id: d.id,
      ...d.data(),
    }));

    const existingUrls = new Set<string>();
    const cutoff = Date.now() - DEDUP_WINDOW_DAYS * 24 * 3600 * 1000;
    for (const sig of existingSignals) {
      const isPermanent = sig.status === 'dismissed' || sig.status === 'saved_to_prep';
      const timestamp = sig.retrievedAt ? new Date(sig.retrievedAt).getTime() : Date.now();
      if (isPermanent || timestamp >= cutoff) {
        if (sig.sourceUrl) {
          existingUrls.add(sig.sourceUrl.trim().toLowerCase());
        }
      }
    }
    const seenInBatchUrls = new Set<string>();

    // 5. Query Execution with PII Assertions & Pre-Gate Dedupe (SC-005 / CR-MED-5 / T024H)
    for (const target of targetEntities) {
      if (rawCandidateSignals.length >= MAX_ACTIVE_SIGNALS) {
        break;
      }

      const query =
        target.type === 'company'
          ? `"${target.name}" engineering blog OR platform architecture OR team restructuring OR hiring OR technology consolidation`
          : `"${target.name}" engineering best practices OR architectural trends 2026`;

      // Outbound PII Assertion Guard with candidateName (CR-MED-5)
      const piiCheck = assertPhemeQueryNoPII(query, context);

      if (!piiCheck.passed) {
        logger.error('Outbound query blocked due to candidate PII detection', {
          query,
          violations: piiCheck.violations,
        });
        continue;
      }

      // Search Execution with ProviderCircuitBreaker (T024E / CR-LOW-11, TRA-HIGH-3, T024H: numResults clamped to 2)
      let searchResults: Array<{ id?: string; title: string; url: string; text: string; publishedDate?: string }> = [];

      if (circuitBreaker.isAvailable('exa')) {
        try {
          const exaResults = await searchWithExa(query, { numResults: 2, daysBack: 30 });
          circuitBreaker.recordSuccess('exa');
          if (Array.isArray(exaResults) && exaResults.length > 0) {
            searchResults = exaResults.map((r) => ({
              id: r.id,
              title: r.title || `Update on ${target.name}`,
              url: r.url,
              text: r.text || '',
              publishedDate: r.publishedDate,
            }));
          }
        } catch (exaErr: any) {
          const status = exaErr?.status || exaErr?.response?.status;
          circuitBreaker.recordFailure('exa', status);
          logger.warn('Exa search failed, falling back to Google Search Grounding', {
            error: exaErr.message,
            circuitStatus: circuitBreaker.getStatus(),
          });
        }
      }

      if (searchResults.length === 0 && circuitBreaker.isAvailable('google-grounding')) {
        try {
          const groundingRes = await searchWithGoogleGrounding(query);
          circuitBreaker.recordSuccess('google-grounding');
          if (groundingRes.chunks && groundingRes.chunks.length > 0) {
            searchResults = groundingRes.chunks.map((c, i) => ({
              title: c.web?.title || `Google Grounding Signal ${i + 1}`,
              url: c.web?.uri || '',
              text: groundingRes.text || '',
            }));
          }
        } catch (groundingErr: any) {
          const status = groundingErr?.status || groundingErr?.response?.status;
          circuitBreaker.recordFailure('google-grounding', status);
          logger.warn('Google Grounding fallback search also failed', {
            error: groundingErr.message,
            circuitStatus: circuitBreaker.getStatus(),
          });
        }
      }

      // 6. Pre-Gate Dedupe and Evaluate through "So What?" Gate
      for (const item of searchResults) {
        if (rawCandidateSignals.length >= MAX_ACTIVE_SIGNALS) {
          break;
        }

        const urlKey = item.url?.trim().toLowerCase();
        if (!urlKey || !item.text) continue;

        // Pre-gate deduplication (T024H): skip URLs already in existingSignals or seen in current batch
        if (existingUrls.has(urlKey) || seenInBatchUrls.has(urlKey)) {
          logger.debug('Skipping already-seen URL in pre-gate dedupe', { url: item.url });
          continue;
        }
        seenInBatchUrls.add(urlKey);

        evaluatedCount++;
        const gateResult = await evaluateRelevanceGate(context, target.name, target.type, item);

        if (gateResult.passed) {
          passedGateCount++;
          const signalId = `sig-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
          const now = new Date().toISOString();
          rawCandidateSignals.push({
            id: signalId,
            candidateId,
            targetEntity: target.name,
            entityType: target.type,
            statement: gateResult.statement,
            strategicImplication: gateResult.strategicImplication,
            sourceUrl: item.url,
            sourceTitle: item.title,
            sourceTier: gateResult.sourceTier,
            confidence: gateResult.confidence,
            retrievedAt: now,
            provenance: {
              evaluatedCount: 1,
              passedGateCount: 1,
            },
            status: 'active',
            createdAt: now,
            updatedAt: now,
          });
        }
      }
    }

    // Deduplicate against active, dismissed, and saved signals (safety pass)
    const uniqueSignals = deduplicateSignals(rawCandidateSignals, existingSignals);

    // Detect and handle contradictory signals (confidence capping)
    const processedSignals = detectContradictoryClaims(uniqueSignals);

    // 7. Enforce Active Capping (≤5 signals total) (CR-MED-4)
    const currentlyActiveCount = existingSignals.filter((s) => s.status === 'active').length;
    const availableSlots = Math.max(0, MAX_ACTIVE_SIGNALS - currentlyActiveCount);
    const toPersist = availableSlots > 0 ? processedSignals.slice(0, availableSlots) : [];

    // Persist new signals with strict Zod validation (CR-MED-6 / Principle II)
    const validatedToPersist: MarketSignal[] = [];
    for (const sig of toPersist) {
      const parseResult = MarketSignalSchema.safeParse(sig);
      if (!parseResult.success) {
        logger.error('MarketSignal failed Zod validation before Firestore persistence', {
          signalId: sig.id,
          errors: parseResult.error.format(),
        });
        continue;
      }
      await adminDb.doc(`user_profiles/${candidateId}/market_signals/${sig.id}`).set(parseResult.data);
      validatedToPersist.push(parseResult.data);
    }

    // 8. Update Telemetry (SC-007 / CR-HIGH-3 / T024B)
    const telemetryRef = adminDb.doc(`user_profiles/${candidateId}/market_telemetry/curation`);
    const totalDismissed = existingSignals.filter((s) => s.status === 'dismissed').length;
    const totalSavedToPrep = existingSignals.filter((s) => s.status === 'saved_to_prep').length;
    const totalRetained = validatedToPersist.length;
    const totalSurfaced = totalRetained + totalSavedToPrep + totalDismissed;
    const precisionRatio = totalSurfaced > 0 ? (totalRetained + totalSavedToPrep) / totalSurfaced : 1.0;

    const nowIso = new Date().toISOString();
    const telemetryData: Partial<MarketTelemetry> = {
      candidateId,
      rollingWindowStartDate: nowIso,
      totalSurfaced,
      totalRetained,
      totalSavedToPrep,
      totalDismissed,
      precisionRatio,
      evaluatedCount,
      passedGateCount,
      lastSweepDate: nowIso,
      updatedAt: nowIso,
    };
    await telemetryRef.set(telemetryData, { merge: true });

    // 9. Record Execution Attempt
    const executionDurationMs = Date.now() - startTime;
    await recordExecutionAttempt(candidateId, AGENT_ID, AGENT_VERSION, {
      startedAt: new Date(startTime).toISOString(),
      completedAt: new Date().toISOString(),
      status: 'SUCCESS',
      jobsDiscoveredCount: evaluatedCount,
      jobsQualifyingCount: passedGateCount,
      jobsPersistedCount: validatedToPersist.length,
      sourcesQueried: targetEntities.map((t) => t.name),
      stageFailureReasons: [],
      diagnostics: {
        executionDurationMs,
      },
    });

    return {
      status: 'SUCCESS',
      cadence,
      evaluatedCount,
      passedGateCount,
      persistedCount: validatedToPersist.length,
      signals: validatedToPersist,
    };
  } catch (err: any) {
    logger.error('Error during MarketPulse ambient sweep', { candidateId, err: err.message });
    await recordExecutionAttempt(candidateId, AGENT_ID, AGENT_VERSION, {
      startedAt: new Date(startTime).toISOString(),
      completedAt: new Date().toISOString(),
      status: 'FAILED',
      jobsDiscoveredCount: evaluatedCount,
      jobsQualifyingCount: passedGateCount,
      jobsPersistedCount: 0,
      sourcesQueried: [],
      stageFailureReasons: [err.message],
      diagnostics: {
        executionDurationMs: Date.now() - startTime,
        error: err.message,
      },
    });

    return {
      status: 'FAILED',
      cadence,
      evaluatedCount,
      passedGateCount,
      persistedCount: 0,
      signals: [],
      error: err.message,
    };
  } finally {
    if (lockResult.lockId) {
      await releaseLeaseLock(candidateId, lockResult.lockId);
    }
  }
}
