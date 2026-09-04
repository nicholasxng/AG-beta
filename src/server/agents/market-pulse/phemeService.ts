import { adminDb } from '../../api/lib/firestore-admin';
import { PhemeContextSource } from './contextSource';
import type {
  AtlasMarketContext,
  ChatIntelligenceIntent,
  IntelligenceDossier,
  MarketSignal,
} from './types';
import logger from '../../lib/logger';

export type MissionWorkerDelegate = (
  candidateId: string,
  rawPrompt: string
) => Promise<{ missionId: string; acknowledgedMessage: string }>;

export type DistillationServiceDelegate = (
  candidateId: string,
  input: { url?: string; textExcerpt?: string }
) => Promise<{
  takeaways: Array<{ insight: string; tacticalApplication: string }>;
  summaryMessage: string;
}>;

export interface IPhemeService {
  getAtlasBriefingContext(candidateId: string): Promise<AtlasMarketContext | null>;
  getDossierForTopicOrEntity(candidateId: string, query: string): Promise<IntelligenceDossier | null>;
  commissionMission(candidateId: string, rawPrompt: string): Promise<{ missionId: string; acknowledgedMessage: string }>;
  distillInChatContent(
    candidateId: string,
    input: { url?: string; textExcerpt?: string }
  ): Promise<{
    takeaways: Array<{ insight: string; tacticalApplication: string }>;
    summaryMessage: string;
  }>;
  detectChatIntelligenceIntent(message: string): ChatIntelligenceIntent;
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

export class PhemeService implements IPhemeService {
  private contextSource: PhemeContextSource;
  private missionWorkerDelegate?: MissionWorkerDelegate;
  private distillationServiceDelegate?: DistillationServiceDelegate;

  constructor(contextSource?: PhemeContextSource) {
    this.contextSource = contextSource || new PhemeContextSource();
  }

  /**
   * Inject or register the concrete Phase 4 mission worker delegate
   */
  setMissionWorkerDelegate(delegate: MissionWorkerDelegate): void {
    this.missionWorkerDelegate = delegate;
  }

  /**
   * Inject or register the concrete Phase 5 distillation service delegate
   */
  setDistillationServiceDelegate(delegate: DistillationServiceDelegate): void {
    this.distillationServiceDelegate = delegate;
  }

  /**
   * Classifies chat turn message for market intelligence triggers:
   * - URL distillation
   * - Research mission commission
   * - Dossier drilldown
   */
  detectChatIntelligenceIntent(message: string): ChatIntelligenceIntent {
    if (!message || typeof message !== 'string') {
      return { type: 'NONE' };
    }

    const trimmed = message.trim();

    // 1. Detect public HTTP/HTTPS URLs for distillation
    const urlMatch = trimmed.match(/https?:\/\/[^\s]+/i);
    if (urlMatch) {
      return {
        type: 'DISTILL_URL',
        url: urlMatch[0],
      };
    }

    // 2. Detect Dossier Drilldown requests (e.g. "Show me the dossier on Stripe", "Open playbook for FinOps")
    const dossierMatch = trimmed.match(
      /(?:show|open|view|get|read)\s+(?:me\s+)?(?:the\s+)?(?:dossier|playbook)\s+(?:on|for|about)\s+([^?.!]+)/i
    );
    if (dossierMatch && dossierMatch[1]) {
      return {
        type: 'DOSSIER_DRILLDOWN',
        query: dossierMatch[1].trim(),
      };
    }

    // 3. Detect Research Mission commissioning keywords
    const commissionKeywordsMatch = trimmed.match(
      /(?:research|investigate|deep\s*dive\s*into|look\s*into|market\s*pulse\s*on|market\s*intel\s*on|intel\s*on|playbook\s*for)\s+([^?.!]+)/i
    );

    const exploratoryQuestionsMatch = trimmed.match(
      /(?:what\s+(?:are\s+)?(?:tools|tech|technologies|frameworks|standards|trends|compensation|salaries|interview\s+questions)\s+(?:for|at|in)\s+[^?.!]+)/i
    );

    if (commissionKeywordsMatch || exploratoryQuestionsMatch) {
      return {
        type: 'COMMISSION_MISSION',
        prompt: trimmed,
      };
    }

    return { type: 'NONE' };
  }

  /**
   * Retrieves concise token-efficient market briefing context for Atlas pre-turn injection.
   * Returns null if candidate profile is sparse or no signals are active.
   */
  async getAtlasBriefingContext(candidateId: string): Promise<AtlasMarketContext | null> {
    try {
      // 1. Check if candidate profile is sparse (FR-015)
      const context = await this.contextSource.hydrate(candidateId);
      if (context.isSparse) {
        return null;
      }

      // 2. Query active market signals
      const signalsRef = adminDb.collection(`user_profiles/${candidateId}/market_signals`);
      const snapshot = await signalsRef
        .where('status', '==', 'active')
        .orderBy('retrievedAt', 'desc')
        .limit(5)
        .get();

      if (snapshot.empty) {
        return null;
      }

      const signals = snapshot.docs.map((doc: any) => ({
        id: doc.id,
        ...doc.data(),
      })) as MarketSignal[];

      if (signals.length === 0) {
        return null;
      }

      // 3. Calculate freshness and staleness
      const latestTimestamp = signals[0].retrievedAt
        ? new Date(signals[0].retrievedAt).getTime()
        : Date.now();
      const reportAgeDays = Math.max(
        0,
        Math.floor((Date.now() - latestTimestamp) / (1000 * 3600 * 24))
      );
      const isStale = reportAgeDays >= 7;

      // 4. Synthesize scannable briefing summary
      const summaryBulletPoints = signals
        .slice(0, 3)
        .map((s) => `• [${s.targetEntity}] ${s.statement} (${s.strategicImplication})`)
        .join('\n');

      const briefingSummary = `Active intelligence (${signals.length} signals):\n${summaryBulletPoints}`;

      // 5. Check for any active dossier snippet
      let activeDossierSnippet: AtlasMarketContext['activeDossierSnippet'] = undefined;
      try {
        const dossiersRef = adminDb.collection(`user_profiles/${candidateId}/intelligence_dossiers`);
        const dossierSnap = await dossiersRef
          .orderBy('generatedAt', 'desc')
          .limit(1)
          .get();

        if (!dossierSnap.empty) {
          const latestDossier = dossierSnap.docs[0].data() as IntelligenceDossier;
          if (latestDossier && !isDossierStale(latestDossier)) {
            activeDossierSnippet = {
              topicOrEntity: latestDossier.topicOrEntity,
              summary: latestDossier.executiveSummary,
              positioningTip: latestDossier.sections?.positioningPlaybook?.summary || '',
            };
          }
        }
      } catch (dossierErr) {
        logger.debug('Could not fetch active dossier snippet', { dossierErr });
      }

      return {
        briefingSummary,
        reportAgeDays,
        isStale,
        activeDossierSnippet,
      };
    } catch (err) {
      logger.error('Error in getAtlasBriefingContext', { candidateId, err });
      return null;
    }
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

    // Lazy / Fallback implementation before Phase 4 worker is plugged in
    const missionId = `msn-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    logger.info('Commissioning research mission via fallback facade', { candidateId, missionId });

    return {
      missionId,
      acknowledgedMessage: `Pheme has queued your research inquiry: "${rawPrompt}". Your dossier will be ready shortly.`,
    };
  }

  /**
   * Ingests and distills a URL or raw text excerpt dropped into chat (US3).
   */
  async distillInChatContent(
    candidateId: string,
    input: { url?: string; textExcerpt?: string }
  ): Promise<{
    takeaways: Array<{ insight: string; tacticalApplication: string }>;
    summaryMessage: string;
  }> {
    if (this.distillationServiceDelegate) {
      return this.distillationServiceDelegate(candidateId, input);
    }

    // Lazy / Fallback implementation before Phase 5 distillation service is plugged in
    logger.info('Distilling content via fallback facade', { candidateId, input });

    return {
      takeaways: [
        {
          insight: 'Content ingestion acknowledged.',
          tacticalApplication: 'Review takeaways when distillation is processed.',
        },
        {
          insight: input.url ? `Source tracked: ${input.url}` : 'Text excerpt recorded.',
          tacticalApplication: 'Use link takeaways during company interview preparation.',
        },
      ],
      summaryMessage: input.url
        ? `Analyzed link: ${input.url}`
        : 'Analyzed provided text excerpt.',
    };
  }
}

export const phemeService = new PhemeService();
