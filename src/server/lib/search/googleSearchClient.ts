import { callLLMWithResponse, type LLMConfig, type LLMResponseResult } from '../llm';
import logger from '../logger';
import type { GoogleSearchOptions, GroundingChunk, GroundingSearchResult } from './types';

/**
 * Executes a Gemini prompt with Google Search Grounding enabled.
 * Extracts textual synthesis and structured grounding citation chunks.
 *
 * NOTE: Propagates underlying LLM/network errors to callers so that higher-level
 * orchestrators can record circuit breaker failures or trigger fallbacks. Callers
 * should wrap invocations in a try/catch boundary or circuit breaker guard.
 */
export async function searchWithGoogleGrounding(
  prompt: string,
  options: GoogleSearchOptions = {},
  customLLMCaller?: (prompt: string | any[], config: LLMConfig) => Promise<string | LLMResponseResult>
): Promise<GroundingSearchResult> {
  const llmCaller = customLLMCaller || callLLMWithResponse;

  const config: LLMConfig = {
    geminiApiKey: process.env.GEMINI_GROUNDING_API_KEY || process.env.GEMINI_API_KEY || 'mock-api-key',
    primaryModel: options.model || process.env.GEMINI_GROUNDING_MODEL || process.env.GEMINI_PRIMARY_MODEL || 'gemini-2.5-flash',
    temperature: options.temperature ?? 0,
    tools: [{ googleSearch: {} }],
  };

  const finalPrompt = options.systemInstruction
    ? `${options.systemInstruction}\n\n${prompt}`
    : prompt;

  try {
    const rawResult = await llmCaller(finalPrompt, config);

    let text = '';
    let chunks: GroundingChunk[] = [];

    if (typeof rawResult === 'string') {
      text = rawResult;
    } else if (rawResult && typeof rawResult === 'object') {
      text = rawResult.text || '';
      chunks = rawResult.groundingMetadata?.groundingChunks || [];
    }

    logger.info('[GoogleSearchClient] Grounding query executed successfully', {
      promptPreview: prompt.slice(0, 100),
      chunksCount: chunks.length,
      textLength: text.length,
    });

    return {
      text,
      chunks,
      rawResponse: typeof rawResult === 'object' ? rawResult : undefined,
    };
  } catch (err: any) {
    logger.error('[GoogleSearchClient] Grounding query failed', {
      error: err.message,
      status: err.status || err.statusCode,
    });
    throw err;
  }
}
