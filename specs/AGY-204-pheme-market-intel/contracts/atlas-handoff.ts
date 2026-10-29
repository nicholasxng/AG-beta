/**
 * Atlas Handoff Contract: Market Intelligence Context Injection, Intent Detection & Progressive Disclosure
 *
 * Defines the state schema extensions, intent classifier, and service interface for Atlas
 * (AccountPartner) to consume Pheme market intelligence lazily without bloating turn tokens.
 */

import { z } from 'zod';
import { IntelligenceDossier } from '../../../src/server/agents/market-pulse/types';

/**
 * Injected into OnboardingStateAnnotation.market_context
 */
export const AtlasMarketContextSchema = z.object({
  briefingSummary: z.string().max(1500).optional(), // 2-3 sentence overview + key bullet points
  reportAgeDays: z.number().nonnegative().optional(),
  isStale: z.boolean().default(false), // True if report age > 7 days
  activeDossierSnippet: z
    .object({
      topicOrEntity: z.string(),
      summary: z.string(),
      positioningTip: z.string(),
    })
    .optional(),
});

export type AtlasMarketContext = z.infer<typeof AtlasMarketContextSchema>;

/**
 * Intent classification detected from incoming user turn in chat
 */
export type ChatIntelligenceIntent =
  | { type: 'NONE' }
  | { type: 'DISTILL_URL'; url: string }
  | { type: 'DISTILL_TEXT'; excerpt: string }
  | { type: 'COMMISSION_MISSION'; prompt: string; targetTopicOrCompany?: string }
  | { type: 'DOSSIER_DRILLDOWN'; query: string };

/**
 * Service Facade Interface implemented by PhemeService
 * Located at: src/server/agents/market-pulse/phemeService.ts
 */
export interface IPhemeService {
  /**
   * Retrieves or compiles a token-efficient summary for Atlas pre-turn injection.
   * Returns empty if candidate profile is sparse or no signals are active.
   */
  getAtlasBriefingContext(candidateId: string): Promise<AtlasMarketContext | null>;

  /**
   * Progressive Disclosure (FR-012):
   * Fetches an active research dossier by topic or entity for focused interview coaching.
   */
  getDossierForTopicOrEntity(candidateId: string, query: string): Promise<IntelligenceDossier | null>;

  /**
   * Commissions an asynchronous research mission from a natural language request in chat (US2-A1).
   */
  commissionMission(
    candidateId: string,
    rawPrompt: string,
  ): Promise<{ missionId: string; acknowledgedMessage: string }>;

  /**
   * Ingests and distills a URL or raw text excerpt dropped into chat (US3).
   */
  distillInChatContent(
    candidateId: string,
    input: { url?: string; textExcerpt?: string },
  ): Promise<{
    takeaways: Array<{ insight: string; tacticalApplication: string }>;
    summaryMessage: string;
  }>;

  /**
   * Classifies an incoming message turn for research intent or URL/text snippet.
   */
  detectChatIntelligenceIntent(message: string): ChatIntelligenceIntent;
}

/**
 * Deterministic prompt formatter for casualChatNode instructions in AccountPartner.ts
 */
export function formatAtlasMarketPulseBlock(context: AtlasMarketContext): string {
  if (!context.briefingSummary && !context.activeDossierSnippet) {
    return '';
  }

  const lines: string[] = ['<ACTIVE_MARKET_PULSE>'];

  if (context.isStale) {
    lines.push(
      `NOTE: Market intelligence report is ${context.reportAgeDays} days old. Caveat market trends with the report date.`,
    );
  }

  if (context.briefingSummary) {
    lines.push(`CURRENT MARKET CONTEXT:\n${context.briefingSummary}`);
  }

  if (context.activeDossierSnippet) {
    lines.push(
      `ACTIVE TOPIC INTELLIGENCE (${context.activeDossierSnippet.topicOrEntity}):\n` +
        `- Overview: ${context.activeDossierSnippet.summary}\n` +
        `- Recommended Candidate Pitch: ${context.activeDossierSnippet.positioningTip}`,
    );
  }

  lines.push('</ACTIVE_MARKET_PULSE>');
  return lines.join('\n\n');
}
