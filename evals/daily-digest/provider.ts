import 'dotenv/config';
import {
  interpretDigestBrief,
  filterAndDedupeSources,
  curateDigestArticles,
  sanitizeChatTranscriptForDigest,
} from '../../src/server/agents/market-pulse/digestBrief';
import { DAILY_DIGEST_EVAL_FIXTURES } from './fixtures';

export interface PromptfooContext {
  vars?: Record<string, unknown>;
}

export interface PromptfooProviderResponse {
  output?: string;
  error?: string;
}

export default class DailyDigestEvalProvider {
  private providerId: string;

  constructor(options: { id?: string } = {}) {
    this.providerId = options.id || 'daily-digest-production';
  }

  id(): string {
    return this.providerId;
  }

  async callApi(_promptText: string, context?: PromptfooContext): Promise<PromptfooProviderResponse> {
    try {
      const fixtureId = String(context?.vars?.fixtureId || '');
      const fixture = DAILY_DIGEST_EVAL_FIXTURES[fixtureId];
      if (!fixture) {
        return { error: `Unknown fixtureId: ${fixtureId}` };
      }

      const interpretation = await interpretDigestBrief({
        profileContext: fixture.profileContext,
        messages: fixture.messages,
      });

      if (interpretation.kind === 'clarify') {
        return {
          output: JSON.stringify({
            fixtureId,
            interpretation,
            articles: [],
            overflowArticles: [],
          }),
        };
      }

      const candidateSources = filterAndDedupeSources(fixture.frozenExaSources, new Set());
      const sanitizedTurns = sanitizeChatTranscriptForDigest(fixture.messages);
      const curated = await curateDigestArticles({
        editionId: `dig-eval-${fixtureId}`,
        surfacedAt: '2026-11-01T16:00:00.000Z',
        profileContext: fixture.profileContext,
        brief: interpretation.brief,
        sanitizedTurns,
        sources: candidateSources,
      });

      return {
        output: JSON.stringify({
          fixtureId,
          interpretation,
          articles: curated.articles,
          overflowArticles: curated.overflowArticles,
        }),
      };
    } catch (err: unknown) {
      const errorMsg = err instanceof Error ? err.message : String(err);
      return {
        error: `Daily digest eval pipeline error: ${errorMsg}`,
      };
    }
  }
}
