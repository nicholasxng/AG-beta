import { adminDb } from '../../api/lib/firestore-admin';
import type { DigestFeedResponse, IntelligenceDossier } from './types';
import logger from '../../lib/logger';
import { createAndDispatchMission } from './missionWorker';
import {
  getOrCreateDailyDigest,
  refreshDailyDigestForCandidate,
  type DigestRefreshResult,
} from './digestService';

export type MissionWorkerDelegate = (
  candidateId: string,
  rawPrompt: string
) => Promise<{ missionId: string; acknowledgedMessage: string }>;

export interface IPhemeService {
  getDossierForTopicOrEntity(candidateId: string, query: string): Promise<IntelligenceDossier | null>;
  commissionMission(candidateId: string, rawPrompt: string): Promise<{ missionId: string; acknowledgedMessage: string }>;
  getDailyDigest(params: {
    candidateId: string;
    localDate?: string;
    cursor?: string;
    limit?: number;
  }): Promise<DigestFeedResponse>;
  refreshDailyDigest(params: {
    candidateId: string;
    focusHint?: string;
  }): Promise<DigestRefreshResult>;
}

/**
 * Evaluates whether an intelligence dossier is stale based on its isStale flag
 * or 30-day expiration date (expiresAt).
 */
export function isDossierStale(dossier: Pick<IntelligenceDossier, 'isStale' | 'expiresAt'>): boolean {
  if (dossier.isStale === true) {
    return true;
  }
  if (!dossier.expiresAt) {
    return false;
  }
  const expiresAtMs = new Date(dossier.expiresAt).getTime();
  return Number.isNaN(expiresAtMs) ? false : Date.now() > expiresAtMs;
}

/**
 * Back-office facade Atlas calls for delegated research (ADR 009).
 *
 * The signals lifecycle (ambient briefing, curation telemetry, regex intent
 * detection, in-chat distillation) was removed with the legacy market-intel
 * dashboard; Atlas now reads intent from the conversation itself.
 */
export class PhemeService implements IPhemeService {
  private missionWorkerDelegate?: MissionWorkerDelegate;

  /**
   * Inject or register the concrete Phase 4 mission worker delegate
   */
  setMissionWorkerDelegate(delegate: MissionWorkerDelegate): void {
    this.missionWorkerDelegate = delegate;
  }

  /**
   * Fetches an active research dossier by topic or entity for focused interview coaching (FR-012).
   */
  async getDossierForTopicOrEntity(
    candidateId: string,
    query: string
  ): Promise<IntelligenceDossier | null> {
    try {
      const dossiersRef = adminDb.collection(`user_profiles/${candidateId}/intelligence_dossiers`);
      const snapshot = await dossiersRef.get();

      if (snapshot.empty) {
        return null;
      }

      const queryLower = query.toLowerCase().trim();

      for (const doc of snapshot.docs) {
        const dossier = doc.data() as IntelligenceDossier;
        if (
          dossier.topicOrEntity?.toLowerCase().includes(queryLower) ||
          queryLower.includes(dossier.topicOrEntity?.toLowerCase() || '')
        ) {
          const isStale = isDossierStale(dossier);

          return {
            ...dossier,
            isStale,
          };
        }
      }

      return null;
    } catch (err) {
      logger.error('Error fetching dossier for topic or entity', { candidateId, query, err });
      return null;
    }
  }

  /**
   * Commissions an asynchronous research mission (US2).
   */
  async commissionMission(
    candidateId: string,
    rawPrompt: string
  ): Promise<{ missionId: string; acknowledgedMessage: string }> {
    if (this.missionWorkerDelegate) {
      return this.missionWorkerDelegate(candidateId, rawPrompt);
    }

    return createAndDispatchMission(candidateId, rawPrompt);
  }

  /**
   * Returns the candidate's daily news digest stream, generating today's edition on demand (US1).
   */
  async getDailyDigest(params: {
    candidateId: string;
    localDate?: string;
    cursor?: string;
    limit?: number;
  }): Promise<DigestFeedResponse> {
    return getOrCreateDailyDigest(params);
  }

  /**
   * Refreshes the candidate's daily digest via chat tool invocation (US2).
   */
  async refreshDailyDigest(params: {
    candidateId: string;
    focusHint?: string;
  }): Promise<DigestRefreshResult> {
    return refreshDailyDigestForCandidate(params);
  }
}

export const phemeService = new PhemeService();
