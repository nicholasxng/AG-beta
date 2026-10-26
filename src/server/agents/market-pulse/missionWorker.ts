import { randomUUID } from 'crypto';
import { adminDb } from '../../api/lib/firestore-admin';
import { acquireLeaseLock, releaseLeaseLock } from '../_agent-kit/leaseLock';
import { PhemeContextSource } from './contextSource';
import {
  searchWithExa,
  searchWithGoogleGrounding,
  ProviderCircuitBreaker,
} from '../../lib/search';
import { callLLMWithResponse } from '../../lib/llm';
import { getLlmModels } from '../../config/env';
import { buildDossierSynthesisPrompt } from './prompts';
import { assertPhemeQueryNoPII } from './piiAssertion';
import {
  ResearchMission,
  ResearchMissionSchema,
  IntelligenceDossier,
  IntelligenceDossierSchema,
  SourceTier,
  SignalConfidence,
} from './types';
import logger from '../../lib/logger';

export const circuitBreaker = new ProviderCircuitBreaker();

/**
 * Extracts a candidate topic or company entity from a raw prompt string.
 */
export function extractTargetEntityFromPrompt(rawPrompt: string, targetCompanies: string[] = []): string {
  // 1. Check against candidate's known target companies
  for (const company of targetCompanies) {
    if (new RegExp(`\\b${company}\\b`, 'i').test(rawPrompt)) {
      return company;
    }
  }

  // 2. Extract after preposition (e.g., "at Stripe", "for FinOps", "on Netflix")
  const prepMatch = rawPrompt.match(/\b(?:at|for|on|about|into)\s+([A-Za-z0-9\s-]+?)(?:\s+at|\s+for|\?|\.|$)/i);
  if (prepMatch && prepMatch[1] && prepMatch[1].trim().length > 1) {
    return prepMatch[1].trim();
  }

  // 3. Fall back to first 4 words of the prompt
  return rawPrompt.trim().split(/\s+/).slice(0, 4).join(' ');
}

/**
 * Creates a queued research mission in Firestore and dispatches the background worker.
 * Returns an immediate acknowledgment within the <2s SLA (SC-003).
 */
export async function createAndDispatchMission(
  candidateId: string,
  rawPrompt: string
): Promise<{ missionId: string; acknowledgedMessage: string }> {
  const missionId = `msn-${Date.now()}-${randomUUID().slice(0, 8)}`;
  const trimmedPrompt = rawPrompt.trim();

  const mission: ResearchMission = {
    id: missionId,
    candidateId,
    rawPrompt: trimmedPrompt,
    refinedObjective: trimmedPrompt,
    status: 'queued',
    progressState: 'Queued for investigation...',
    requestedAt: new Date().toISOString(),
  };

  const parsed = ResearchMissionSchema.safeParse(mission);
  if (!parsed.success) {
    logger.error('Failed to validate initial research mission schema', { errors: parsed.error.format() });
    throw new Error('Invalid research mission data');
  }

  const missionRef = adminDb.doc(`user_profiles/${candidateId}/research_missions/${missionId}`);
  await missionRef.set(parsed.data);

  logger.info('Research mission queued', { candidateId, missionId, prompt: trimmedPrompt });

  // Fire and forget background worker execution
  executeResearchMission(candidateId, missionId).catch((err) => {
    logger.error('Background research mission worker failed unexpectedly', {
      candidateId,
      missionId,
      error: err.message,
    });
  });

  return {
    missionId,
    acknowledgedMessage: `Pheme has queued your research inquiry: "${trimmedPrompt}". Your dossier will be ready shortly.`,
  };
}

/**
 * Executes a 4-state asynchronous research mission worker.
 * Transitions: queued -> in_progress -> completed | failed
 */
export async function executeResearchMission(
  candidateId: string,
  missionId: string,
  _options?: { skipLock?: boolean }
): Promise<{ success: boolean; dossierId?: string; error?: string }> {
  // 1. Acquire distributed lease lock (ADR-03)
  const lockResult = await acquireLeaseLock(candidateId, 'pheme-mission-worker', 10 * 60 * 1000);
  if (!lockResult.acquired) {
    logger.warn('Research mission worker lock held by active run', {
      candidateId,
      missionId,
      reason: lockResult.reason,
    });
    return { success: false, error: lockResult.reason || 'ACTIVE_LOCK_HELD' };
  }

  const lockId = lockResult.lockId!;
  const missionRef = adminDb.doc(`user_profiles/${candidateId}/research_missions/${missionId}`);

  try {
    const missionSnap = await missionRef.get();
    if (!missionSnap.exists) {
      throw new Error(`Mission ${missionId} not found`);
    }
    const mission = missionSnap.data() as ResearchMission;

    // 2. Transition state to in_progress
    await missionRef.update({
      status: 'in_progress',
      startedAt: new Date().toISOString(),
      progressState: 'Refining research objective...',
    });

    // 3. Hydrate candidate context
    const contextSource = new PhemeContextSource();
    const context = await contextSource.hydrate(candidateId);

    const topicOrEntity = extractTargetEntityFromPrompt(
      mission.rawPrompt,
      context.targetCompanies || []
    );

    // 4. Generate multi-angle search queries (T028 / ADR-04)
    const queries = [
      {
        angle: 'technical_architecture',
        provider: 'exa' as const,
        category: 'company' as const,
        query: `"${topicOrEntity}" engineering blog OR platform architecture OR technical practices`,
      },
      {
        angle: 'industry_benchmarks',
        provider: 'exa' as const,
        category: 'research paper' as const,
        query: `"${topicOrEntity}" tooling standards OR architecture patterns 2026`,
      },
      {
        angle: 'current_developments',
        provider: 'google-grounding' as const,
        query: `"${topicOrEntity}" hiring restructuring interview questions 2026`,
      },
    ];

    const searchPassages: Array<{
      title: string;
      url: string;
      content: string;
      tier?: SourceTier;
    }> = [];

    let queryIndex = 0;
    for (const q of queries) {
      queryIndex++;
      await missionRef.update({
        progressState: `Searching intelligence sources (${queryIndex}/${queries.length})...`,
      });

      // Assert PII exclusion (SC-005 / FR-014)
      const piiCheck = assertPhemeQueryNoPII(q.query, context);
      if (!piiCheck.passed) {
        logger.warn('Mission query blocked due to PII violation', { query: q.query, violations: piiCheck.violations });
        continue;
      }

      let queryResults: Array<{ title: string; url: string; text: string; tier?: SourceTier }> = [];

      // Execute via Exa or Google Grounding with Circuit Breaker failover
      if (q.provider === 'exa' && circuitBreaker.isAvailable('exa')) {
        try {
          const exaRes = await searchWithExa(q.query, {
            numResults: 2,
            category: q.category,
            daysBack: 90,
          });
          circuitBreaker.recordSuccess('exa');
          if (Array.isArray(exaRes)) {
            queryResults = exaRes.map((r) => ({
              title: r.title || `Update on ${topicOrEntity}`,
              url: r.url,
              text: r.text || '',
              tier: (q.category === 'company' ? 'primary' : 'industry_press') as SourceTier,
            }));
          }
        } catch (exaErr: any) {
          const status = exaErr?.status || exaErr?.response?.status;
          circuitBreaker.recordFailure('exa', status);
          logger.warn('Exa query failed in mission worker, attempting Google Grounding fallback', {
            error: exaErr.message,
            circuitStatus: circuitBreaker.getStatus(),
          });
        }
      }

      // Fallback to Google Grounding if Exa yielded no results
      if (queryResults.length === 0 && circuitBreaker.isAvailable('google-grounding')) {
        try {
          const groundingRes = await searchWithGoogleGrounding(q.query);
          circuitBreaker.recordSuccess('google-grounding');
          if (groundingRes.chunks && groundingRes.chunks.length > 0) {
            queryResults = groundingRes.chunks.map((c, i) => ({
              title: c.web?.title || `Google Search Grounding ${i + 1}`,
              url: c.web?.uri || '',
              text: groundingRes.text || '',
              tier: 'industry_press' as SourceTier,
            }));
          }
        } catch (groundingErr: any) {
          const status = groundingErr?.status || groundingErr?.response?.status;
          circuitBreaker.recordFailure('google-grounding', status);
          logger.warn('Google Grounding fallback failed in mission worker', {
            error: groundingErr.message,
          });
        }
      }

      for (const item of queryResults) {
        if (item.url && item.text) {
          searchPassages.push({
            title: item.title,
            url: item.url,
            content: item.text,
            tier: item.tier || 'industry_press',
          });
        }
      }
    }

    // 5. Compile 4-Section Structured Intelligence Dossier (T029 / FR-009)
    await missionRef.update({
      progressState: 'Synthesizing 4-section intelligence dossier...',
    });

    const synthesisPrompt = buildDossierSynthesisPrompt({
      topicOrEntity,
      rawPrompt: mission.rawPrompt,
      refinedObjective: mission.refinedObjective || mission.rawPrompt,
      candidateRole: context.primaryRole || 'Infrastructure Engineer',
      seniorityLevel: context.seniorityLevel || 'Senior',
      searchPassages: searchPassages.slice(0, 8),
    });

    const models = getLlmModels();
    const llmResponse = await callLLMWithResponse(synthesisPrompt, {
      temperature: 0.2,
      thinkingBudget: 0,
      geminiApiKey: process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY,
      primaryModel: models.primary,
      fallbackModel: models.fallback,
    });

    let rawText = llmResponse.text || '';
    if (rawText.includes('```json')) {
      rawText = rawText.replace(/```json\s*([\s\S]*?)\s*```/, '$1');
    } else if (rawText.includes('```')) {
      rawText = rawText.replace(/```\s*([\s\S]*?)\s*```/, '$1');
    }

    let parsedOutput: any = {};
    try {
      parsedOutput = JSON.parse(rawText.trim());
    } catch (parseErr: any) {
      logger.error('Failed to parse LLM dossier synthesis JSON', { rawText, error: parseErr.message });
      throw new Error('LLM failed to produce valid dossier JSON');
    }

    const dossierId = `dos-${Date.now()}-${randomUUID().slice(0, 8)}`;
    const now = new Date();
    // Expiration: 30 days after generatedAt (FR-013)
    const expiresAt = new Date(now.getTime() + 30 * 24 * 3600 * 1000).toISOString();

    const compiledDossier: IntelligenceDossier = {
      id: dossierId,
      missionId,
      candidateId,
      topicOrEntity,
      generatedAt: now.toISOString(),
      expiresAt,
      isStale: false,
      executiveSummary: parsedOutput.executiveSummary || `Intelligence dossier for ${topicOrEntity}.`,
      sections: {
        standard: parsedOutput.sections?.standard || {
          heading: 'Industry Standard',
          summary: 'Baseline conventions and ubiquitous tooling.',
          bulletPoints: [],
        },
        modernEdge: parsedOutput.sections?.modernEdge || {
          heading: 'Modern Edge',
          summary: 'Differentiators and cutting-edge practices.',
          bulletPoints: [],
        },
        traps: parsedOutput.sections?.traps || {
          heading: 'Dated Habits & Red Flags',
          summary: 'Outdated patterns and interview pitfalls.',
          bulletPoints: [],
        },
        positioningPlaybook: parsedOutput.sections?.positioningPlaybook || {
          heading: 'Candidate Positioning Playbook',
          summary: 'Interview framing and narrative strategy.',
          bulletPoints: [],
        },
      },
      citations:
        Array.isArray(parsedOutput.citations) &&
        parsedOutput.citations.some((c: any) => c && typeof c.url === 'string' && c.url.startsWith('http') && !c.url.includes('example.com'))
          ? parsedOutput.citations
              .filter((c: any) => c && typeof c.url === 'string' && c.url.startsWith('http') && !c.url.includes('example.com'))
              .map((c: any) => ({
                title: c.title || 'Source Citation',
                url: c.url,
                tier: (c.tier as SourceTier) || 'industry_press',
                snippet: c.snippet || '',
              }))
          : searchPassages.slice(0, 5).map((p) => ({
              title: p.title || 'Source Citation',
              url: p.url,
              tier: p.tier || 'industry_press',
              snippet: p.content?.slice(0, 200) || '',
            })),
      overallConfidence: (parsedOutput.overallConfidence as SignalConfidence) || 'medium',
    };

    const validatedDossier = IntelligenceDossierSchema.parse(compiledDossier);

    // Persist dossier to Firestore
    const dossierRef = adminDb.doc(`user_profiles/${candidateId}/intelligence_dossiers/${dossierId}`);
    await dossierRef.set(validatedDossier);

    // 6. Complete mission
    await missionRef.update({
      status: 'completed',
      dossierId,
      progressState: 'Dossier ready',
      completedAt: new Date().toISOString(),
    });

    logger.info('Research mission completed successfully', {
      candidateId,
      missionId,
      dossierId,
      topicOrEntity,
    });

    return { success: true, dossierId };
  } catch (err: any) {
    logger.error('Research mission failed with error', {
      candidateId,
      missionId,
      error: err.message,
    });

    await missionRef
      .update({
        status: 'failed',
        progressState: 'Failed',
        errorDiagnostics: {
          error: err.message,
          timestamp: new Date().toISOString(),
        },
      })
      .catch((updateErr: any) => {
        logger.error('Failed to update failed status for mission', { updateErr });
      });

    return { success: false, error: err.message };
  } finally {
    await releaseLeaseLock(candidateId, lockId);
    await dispatchNextQueuedMission(candidateId).catch((drainErr) => {
      logger.warn('Failed to drain next queued mission', { candidateId, error: drainErr.message });
    });
  }
}

/**
 * Drains the next queued mission for a candidate after a lock is released.
 * Prevents concurrent submissions from sitting permanently queued when an earlier
 * mission held the lease lock (Fixes Codex P1 review finding).
 */
export async function dispatchNextQueuedMission(candidateId: string): Promise<string | null> {
  try {
    const missionsRef = adminDb.collection(`user_profiles/${candidateId}/research_missions`);
    const snap = await missionsRef.where('status', '==', 'queued').get();
    if (snap.empty) {
      return null;
    }

    // Sort by requestedAt ascending to process oldest first
    // ⚡ Bolt: Replace O(N log N) expensive Date parsing inside sort with O(1) lexicographical ISO string comparison
    const queuedDocs = snap.docs.slice().sort((a: any, b: any) => {
      const timeA = a.data()?.requestedAt || "";
      const timeB = b.data()?.requestedAt || "";
      if (timeA < timeB) return -1;
      if (timeA > timeB) return 1;
      return 0;
    });

    const nextMission = queuedDocs[0];
    logger.info('Draining next queued research mission after lock release', {
      candidateId,
      missionId: nextMission.id,
    });

    // Fire and forget sequential worker execution
    executeResearchMission(candidateId, nextMission.id).catch((err) => {
      logger.error('Background execution of queued research mission failed', {
        candidateId,
        missionId: nextMission.id,
        error: err.message,
      });
    });

    return nextMission.id;
  } catch (err: any) {
    logger.error('Failed to drain next queued research mission', { candidateId, error: err.message });
    return null;
  }
}

/**
 * Scans for research missions stuck in 'queued' status beyond a TTL threshold (e.g. 15m)
 * and transitions them to 'failed' with diagnostic metadata to prevent orphaned UI states (MEDIUM-7).
 */
export async function recoverStaleQueuedMissions(
  candidateId: string,
  maxAgeMs = 15 * 60 * 1000
): Promise<number> {
  const missionsRef = adminDb.collection(`user_profiles/${candidateId}/research_missions`);
  const snap = await missionsRef.where('status', '==', 'queued').get();
  const now = Date.now();
  let recoveredCount = 0;

  for (const doc of snap.docs) {
    const data = doc.data() as ResearchMission;
    const requestedAtMs = new Date(data.requestedAt || 0).getTime();
    if (now - requestedAtMs > maxAgeMs) {
      await doc.ref.update({
        status: 'failed',
        progressState: 'Failed',
        errorDiagnostics: {
          reason: 'QUEUED_TIMEOUT',
          message: `Mission timed out in queue after ${Math.round((now - requestedAtMs) / 60000)} minutes without execution`,
          timestamp: new Date().toISOString(),
        },
      });
      recoveredCount++;
      logger.warn('Recovered orphaned queued research mission', {
        candidateId,
        missionId: doc.id,
        stuckMinutes: Math.round((now - requestedAtMs) / 60000),
      });
    }
  }

  return recoveredCount;
}

