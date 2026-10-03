import 'dotenv/config';
import { callLLM } from '../../src/server/lib/llm';
import { buildBatchedScoringPrompt, BatchedEvaluationResponseZodSchema } from '../../src/server/agents/job-finder/prompts';
import { CandidateContextSnapshot, ListingCandidate } from '../../src/server/agents/job-finder/types';

export interface PromptfooContext {
  vars?: Record<string, unknown>;
}

export interface PromptfooProviderResponse {
  output?: string;
  error?: string;
}

export default class JobFinderScoringProvider {
  private providerId: string;

  constructor(options: { id?: string } = {}) {
    this.providerId = options.id || 'job-finder-scoring-production';
  }

  id(): string {
    return this.providerId;
  }

  async callApi(_promptText: string, context?: PromptfooContext): Promise<PromptfooProviderResponse> {
    try {
      const vars = context?.vars || {};
      const candidateContext = vars.context as CandidateContextSnapshot;
      const candidates = vars.candidates as ListingCandidate[];
      const jevUnderwriting = vars.jevUnderwriting as any[] | undefined;

      const prompt = buildBatchedScoringPrompt(candidateContext, candidates, jevUnderwriting);

      const apiKey = process.env.GEMINI_GROUNDING_API_KEY || process.env.GEMINI_API_KEY;
      const rawResult = await callLLM(prompt, {
        geminiApiKey: apiKey,
        primaryModel: process.env.GEMINI_PRIMARY_MODEL || 'gemini-3.6-flash',
        fallbackModel: process.env.GEMINI_FALLBACK_MODEL || 'gemini-3.7-flash',
        temperature: 0,
        responseMimeType: 'application/json',
      });

      const parsed = JSON.parse(rawResult);
      const validated = BatchedEvaluationResponseZodSchema.parse(parsed);

      return {
        output: JSON.stringify(validated, null, 2),
      };
    } catch (err: unknown) {
      const errorMsg = err instanceof Error ? err.message : String(err);
      return {
        error: `JobFinderScoringProvider error: ${errorMsg}`,
      };
    }
  }
}
