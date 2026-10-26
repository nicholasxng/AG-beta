import 'dotenv/config';
import { callLLM } from '../../src/server/lib/llm';
import { getLlmModels } from '../../src/server/config/models';
import { RECRUITING_AGENT_PROMPT } from '../../src/server/agents/prompts';
import { RecruitingResponseSchema, AssessmentsResponseZodSchema } from '../../src/server/agents/schemas';

export interface PromptfooContext {
  vars?: Record<string, unknown>;
}

export interface PromptfooProviderResponse {
  output?: string;
  error?: string;
}

export default class RecruiterProductionProvider {
  private providerId: string;

  constructor(options: { id?: string } = {}) {
    this.providerId = options.id || 'recruiting-agent-production';
  }

  id(): string {
    return this.providerId;
  }

  async callApi(_promptText: string, context?: PromptfooContext): Promise<PromptfooProviderResponse> {
    try {
      const vars = context?.vars || {};
      const background =
        typeof vars.background === 'string'
          ? vars.background
          : JSON.stringify(vars.background ?? '');
      const jobs =
        typeof vars.jobs === 'string'
          ? vars.jobs
          : JSON.stringify(vars.jobs ?? []);

      // Production prompt interpolation (exact match to src/server/agents/workflow.ts:139)
      const interpolatedPrompt = RECRUITING_AGENT_PROMPT
        .replace('{background}', background)
        .replace('{jobs}', jobs);

      // Execute through the real production LLM pipeline (with structured outputs & auto-token capping)
      const models = getLlmModels();
      const rawResult = await callLLM(interpolatedPrompt, {
        primaryModel: models.primary,
        fallbackModel: models.fallback,
        responseMimeType: 'application/json',
        responseSchema: RecruitingResponseSchema,
      });

      // Validate through production Zod schema
      const parsed = JSON.parse(rawResult);
      const validated = AssessmentsResponseZodSchema.parse(parsed);

      return {
        output: JSON.stringify(validated, null, 2),
      };
    } catch (err: unknown) {
      const errorMsg = err instanceof Error ? err.message : String(err);
      return {
        error: `Production recruiter pipeline error: ${errorMsg}`,
      };
    }
  }
}
