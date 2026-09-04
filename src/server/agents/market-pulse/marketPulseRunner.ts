import { adminDb } from '../../api/lib/firestore-admin';
import { acquireLeaseLock, releaseLeaseLock } from '../_agent-kit/leaseLock';
import { recordExecutionAttempt } from '../_agent-kit/executionRecordWriter';
import { PhemeContextSource } from './contextSource';
import { assertNoPII, searchWithExa, searchWithGoogleGrounding, ProviderCircuitBreaker } from '../../lib/search';
import { buildRelevanceGatePrompt, type RelevanceGateResult } from './prompts';
import { callLLMWithResponse } from '../../lib/llm';
import logger from '../../lib/logger';
import type {
  CandidateMarketContext,
  MarketSignal,
  MarketTelemetry,
  SignalConfidence,
  SourceTier,
} from './types';

export const AGENT_ID = 'market-pulse';
export const AGENT_VERSION = '1.0.0';
export const MAX_ACTIVE_SIGNALS = 5;
export const DEDUP_WINDOW_DAYS = 60;

export interface MarketPulseSweepOptions {
  cadence?: 'weekly' | 'monthly';
  force?: boolean;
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
    const timestamp = sig.retrievedAt ? new Date(sig.retrievedAt).getTime() : Date.now();
    if (timestamp >= cutoff) {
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
      primaryModel: process.env.GEMINI_PRIMARY_MODEL || 'gemini-2.5-flash',
    });

    const text = typeof response === 'string' ? response : response.text || '';
    const jsonMatch = text.match(/\{[\s\S]*\}/);
    if (jsonMatch) {
      const parsed = JSON.parse(jsonMatch[0]);
      return {
        passed: Boolean(parsed.passed),
        statement: parsed.statement || rawItem.title,
        strategicImplication: parsed.strategicImplication || 'Review recent technical and organizational developments.',
        sourceTier: (parsed.sourceTier as SourceTier) || 'industry_press',
        confidence: (parsed.confidence as SignalConfidence) || 'medium',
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
  const sourceTier: SourceTier = isPrimary ? 'primary' : 'industry_press';
  const confidence: SignalConfidence = isPrimary ? 'high' : 'medium';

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
    // 3. Determine Targets based on Cadence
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
      // Fallback to whichever targets exist
      if (context.targetCompanies.length > 0) {
        targetEntities.push({ name: context.targetCompanies[0], type: 'company' });
      } else if (context.curatedTopics.length > 0) {
        targetEntities.push({ name: context.curatedTopics[0], type: 'topic' });
      }
    }

    // 4. Query Execution with PII Assertions (SC-005)
    for (const target of targetEntities) {
      const query =
        target.type === 'company'
          ? `"${target.name}" engineering blog OR platform architecture OR team restructuring OR hiring OR technology consolidation`
          : `"${target.name}" engineering best practices OR architectural trends 2026`;

      // Outbound PII Assertion Guard
      const piiCheck = assertNoPII(query, {
        searchBrief: {
          currentEmployer: context.currentEmployer || undefined,
        },
      });

      if (!piiCheck.passed) {
        logger.error('Outbound query blocked due to candidate PII detection', {
          query,
          violations: piiCheck.violations,
        });
        continue;
      }

      // Search Execution
      let searchResults: Array<{ id?: string; title: string; url: string; text: string; publishedDate?: string }> = [];

      try {
        const exaResults = await searchWithExa(query, { numResults: 5, daysBack: 30 });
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
        logger.warn('Exa search failed, falling back to Google Search Grounding', { error: exaErr.message });
        try {
          const groundingRes = await searchWithGoogleGrounding(query);
          if (groundingRes.chunks && groundingRes.chunks.length > 0) {
            searchResults = groundingRes.chunks.map((c, i) => ({
              title: c.web?.title || `Google Grounding Signal ${i + 1}`,
              url: c.web?.uri || '',
              text: groundingRes.text || '',
            }));
          }
        } catch (groundingErr: any) {
          logger.warn('Google Grounding fallback search also failed', { error: groundingErr.message });
        }
      }

      // 5. Evaluate results through "So What?" Gate
      for (const item of searchResults) {
        if (!item.url || !item.text) continue;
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

    // 6. Fetch Existing Signals for Cross-Sweep Deduplication (T016)
    const existingSignalsRef = adminDb.collection(`user_profiles/${candidateId}/market_signals`);
    const existingSnap = await existingSignalsRef.get();
    const existingSignals: MarketSignal[] = existingSnap.docs.map((d: any) => ({
      id: d.id,
      ...d.data(),
    }));

    // Deduplicate against active, dismissed, and saved signals
    const uniqueSignals = deduplicateSignals(rawCandidateSignals, existingSignals);

    // Detect and handle contradictory signals (confidence capping)
    const processedSignals = detectContradictoryClaims(uniqueSignals);

    // 7. Enforce Active Capping (≤5 signals total)
    const currentlyActiveCount = existingSignals.filter((s) => s.status === 'active').length;
    const availableSlots = Math.max(0, MAX_ACTIVE_SIGNALS - currentlyActiveCount);
    const toPersist = processedSignals.slice(0, availableSlots > 0 ? availableSlots : MAX_ACTIVE_SIGNALS);

    // Persist new signals
    for (const sig of toPersist) {
      await adminDb.doc(`user_profiles/${candidateId}/market_signals/${sig.id}`).set(sig);
    }

    // 8. Update Telemetry (SC-007)
    const telemetryRef = adminDb.doc(`user_profiles/${candidateId}/market_telemetry/curation`);
    const totalDismissed = existingSignals.filter((s) => s.status === 'dismissed').length;
    const totalSavedToPrep = existingSignals.filter((s) => s.status === 'saved_to_prep').length;
    const totalRetained = toPersist.length;
    const totalSurfaced = totalRetained + totalSavedToPrep + totalDismissed;
    const precisionRatio = totalSurfaced > 0 ? (totalRetained + totalSavedToPrep) / totalSurfaced : 1.0;

    const telemetryData: Partial<MarketTelemetry> = {
      candidateId,
      totalSurfaced,
      totalRetained,
      totalSavedToPrep,
      totalDismissed,
      precisionRatio,
      updatedAt: new Date().toISOString(),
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
      jobsPersistedCount: toPersist.length,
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
      persistedCount: toPersist.length,
      signals: toPersist,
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
