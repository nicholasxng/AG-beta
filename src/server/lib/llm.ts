import { GoogleGenAI, ThinkingLevel } from '@google/genai';

export interface LLMConfig {
  geminiApiKey?: string;
  primaryModel?: string;
  fallbackModel?: string;
  useFallback?: boolean;
  temperature?: number;
  thinkingLevel?: string; // "MINIMAL" | "LOW" | "HIGH"
  thinkingBudget?: number;
  maxOutputTokens?: number;
  onChunk?: (chunk: string) => void;
  responseMimeType?: string;
  responseSchema?: any;
  tools?: any[];
  toolConfig?: any;
}

export interface LLMResponseResult {
  text: string;
  rawResponse?: any;
  finishReason?: string;
  groundingMetadata?: any;
}

export async function callLLM(prompt: string | any[], config: LLMConfig): Promise<string> {
  const result = await callLLMWithResponse(prompt, config);
  return result.text;
}

export async function callLLMWithResponse(prompt: string | any[], config: LLMConfig): Promise<LLMResponseResult> {
  const maxRetries = 5;
  let lastError: any;

  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    try {
      return await executeLLMWithResponse(prompt, config, attempt);
    } catch (e: any) {
      lastError = e;
      const errorMessage = e.message || '';
      const isRateLimit =
        errorMessage.includes('429') || errorMessage.includes('quota') || errorMessage.includes('RESOURCE_EXHAUSTED');

      const isTimeout = errorMessage.includes('timed out');
      const isUnavailable = errorMessage.includes('503') || errorMessage.includes('UNAVAILABLE');
      const isToolError = errorMessage.includes('Tool execution error') || errorMessage.includes('MALFORMED_FUNCTION_CALL');

      const isTransient =
        isRateLimit ||
        isTimeout ||
        isUnavailable ||
        isToolError ||
        errorMessage.includes('500') ||
        errorMessage.includes('502') ||
        errorMessage.includes('504') ||
        errorMessage.includes('INTERNAL') ||
        errorMessage.includes('timeout');

      if (!isTransient || attempt === maxRetries) {
        console.error(`LLM Call Error after ${attempt} attempts:`, e);
        throw e;
      }

      // Try to extract retry delay from Gemini API error structure
      const MAX_RETRY_DELAY_MS = 15000;
      let backoff = Math.pow(2, attempt) * 1000;
      if (isRateLimit) {
        let delaySec = 0;
        try {
          // The SDK error often wraps the JSON response in the message
          const match = errorMessage.match(/retryDelay[:\s"]+(\d+)s?/i);
          if (match && match[1]) {
            delaySec = parseInt(match[1], 10);
            console.log(`[LLM] Detected specific retry delay from upstream: ${delaySec}s`);
          }
        } catch (parseErr) {
          // ignore parsing error
        }

        // Multi-hour quota exhaustion check: fail fast if delay > 15s and no untried fallback
        if (delaySec > 15) {
          if (!config.useFallback && config.fallbackModel) {
            console.log(
              `[LLM] Quota exhausted on ${config.primaryModel} (${delaySec}s requested). Switching to fallback ${config.fallbackModel} immediately.`,
            );
            config.useFallback = true;
            backoff = 200;
          } else {
            console.error(
              `[LLM] Fatal quota exhaustion: upstream requested ${delaySec}s backoff, exceeding maximum limit (${MAX_RETRY_DELAY_MS / 1000}s). Aborting retry loop.`,
            );
            throw new Error(
              `Gemini API Quota Exhausted: Upstream requested ${delaySec}s delay, exceeding maximum allowed backoff (${MAX_RETRY_DELAY_MS / 1000}s).`,
            );
          }
        } else if (delaySec > 0) {
          backoff = Math.min((delaySec + 1) * 1000, MAX_RETRY_DELAY_MS);
        }

        // On FIRST rate limit, switch to fallback model immediately if available
        if (!config.useFallback && config.fallbackModel) {
          console.log(
            `[LLM] Rate limit hit on ${config.primaryModel}. Switching to fallback ${config.fallbackModel} immediately.`,
          );
          config.useFallback = true;
          backoff = 200; // Reset backoff to 200ms so fallback doesn't inherit primary 60s quota sleep
        }
      }

      // On 503 UNAVAILABLE (high demand), switch to fallback immediately
      if (isUnavailable && !config.useFallback && config.fallbackModel) {
        console.log(
          `[LLM] 503 High Demand on ${config.primaryModel}. Switching to fallback ${config.fallbackModel} immediately.`,
        );
        config.useFallback = true;
        backoff = 200;
      }

      // On timeout, also switch to fallback — model may be too slow for this task
      if (isTimeout && !config.useFallback && config.fallbackModel) {
        console.log(`[LLM] Timeout on ${config.primaryModel}. Switching to fallback ${config.fallbackModel}.`);
        config.useFallback = true;
        backoff = 200;
      }

      backoff = Math.min(backoff, MAX_RETRY_DELAY_MS);

      console.warn(
        `[LLM] Attempt ${attempt} failed (${isRateLimit ? 'Rate Limit' : 'Transient'}). Retrying in ${backoff}ms...`,
      );
      await new Promise((resolve) => setTimeout(resolve, backoff));
    }
  }
  throw lastError;
}

/**
 * Detects if the LLM output is stuck in a repetition loop.
 * Checks for any substring of `windowSize` chars repeating more than `maxRepeats` times.
 */
function detectRepetition(text: string, windowSize = 50, maxRepeats = 3): boolean {
  if (text.length < windowSize * (maxRepeats + 1)) return false;
  // Check the last portion of the text for a repeating pattern
  const tail = text.slice(-windowSize * (maxRepeats + 2));
  const pattern = tail.slice(-windowSize);
  let count = 0;
  let idx = 0;
  while ((idx = tail.indexOf(pattern, idx)) !== -1) {
    count++;
    idx += 1;
  }
  return count >= maxRepeats;
}

async function executeLLMWithResponse(
  prompt: string | any[],
  config: LLMConfig,
  attempt: number
): Promise<LLMResponseResult> {
  const onChunk = config.onChunk;
  const apiKey = config.geminiApiKey || process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY;
  if (!apiKey) {
    throw new Error('Gemini API key is required');
  }
  const ai = new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': `aistudio-build-retry-${attempt}` } },
  });

  let targetModel =
    config.useFallback && config.fallbackModel && config.fallbackModel !== config.primaryModel
      ? config.fallbackModel
      : config.primaryModel || process.env.GEMINI_PRIMARY_MODEL || 'gemini-3.8-flash';
  if (targetModel.startsWith('models/')) {
    targetModel = targetModel.replace('models/', '');
  }

  const genConfig: any = {};
  if (config.temperature !== undefined) {
    genConfig.temperature = config.temperature;
  }
  // Cap output tokens to prevent runaway generation (especially with constrained decoding)
  if (config.maxOutputTokens) {
    genConfig.maxOutputTokens = config.maxOutputTokens;
  } else if (config.responseMimeType === 'application/json') {
    // Auto-cap structured JSON output — assessments/app data should never exceed ~4K tokens
    genConfig.maxOutputTokens = 4096;
    console.log(`[LLM] Auto-capping maxOutputTokens to 4096 for structured JSON output`);
  }
  if (config.responseMimeType !== undefined) {
    genConfig.responseMimeType = config.responseMimeType;
  }
  if (config.responseSchema !== undefined) {
    genConfig.responseSchema = config.responseSchema;
  }
  if (config.tools !== undefined) {
    genConfig.tools = config.tools;
  }
  if (config.toolConfig !== undefined) {
    genConfig.toolConfig = config.toolConfig;
  }
  const isThinkingSupported =
    targetModel.includes('thinking') ||
    targetModel.startsWith('gemini-3.7') ||
    targetModel.startsWith('gemini-3.8');

  if (config.thinkingBudget !== undefined && isThinkingSupported) {
    genConfig.thinkingConfig = { thinkingBudget: config.thinkingBudget };
  } else if (config.thinkingLevel) {
    if (
      config.thinkingLevel === 'MINIMAL' &&
      (targetModel.startsWith('gemini-3.7') || targetModel.startsWith('gemini-3.8'))
    ) {
      genConfig.thinkingConfig = { thinkingBudget: 0 };
    } else if (targetModel.includes('thinking')) {
      let level: ThinkingLevel = ThinkingLevel.HIGH;
      if (config.thinkingLevel === 'LOW') level = ThinkingLevel.LOW;
      if (config.thinkingLevel === 'MINIMAL') level = ThinkingLevel.MINIMAL;
      genConfig.thinkingConfig = { thinkingLevel: level };
    }
  }

  // CRITICAL: When using structured JSON output, NEVER use streaming.
  // Gemini's structured output mode + streaming causes repetition loops.
  const isStructuredOutput = config.responseMimeType === 'application/json';
  const useStreaming = onChunk && !isStructuredOutput;

  const TIMEOUT_MS = isStructuredOutput ? 60000 : 150000; // 60s for JSON, 2.5min for free-text

  const startTime = Date.now();
  console.log(
    `[LLM] Attempt ${attempt} | Model: ${targetModel} | ${config.useFallback ? '(FALLBACK)' : '(PRIMARY)'} | Think: ${config.thinkingLevel || 'DEFAULT'} | Structured: ${isStructuredOutput} | Streaming: ${!!useStreaming}`,
  );
  if (isStructuredOutput) {
    console.log(`[LLM] Structured JSON output requested — forcing non-streaming generateContent`);
  }

  const execute = async () => {
    if (useStreaming) {
      const responseStream = await ai.models.generateContentStream({
        model: targetModel,
        contents: prompt,
        config: Object.keys(genConfig).length > 0 ? genConfig : undefined,
      });

      let fullText = '';
      let firstChunkReceived = false;
      let chunkCount = 0;
      try {
        for await (const chunk of responseStream) {
          if (!firstChunkReceived) {
            console.log(`[LLM] First chunk received after ${Date.now() - startTime}ms`);
            firstChunkReceived = true;
          }
          chunkCount++;
          if (chunk.text) {
            fullText += chunk.text;
            onChunk(chunk.text);

            // Safety net: detect repetition loops during streaming
            if (chunkCount % 20 === 0 && detectRepetition(fullText)) {
              console.error(
                `[LLM] REPETITION LOOP DETECTED at chunk ${chunkCount} (${fullText.length} chars). Aborting stream.`,
              );
              break;
            }
          }
        }
      } catch (streamErr: any) {
        console.error('[LLM] Stream iteration error:', streamErr);
        if (fullText) return { text: fullText, rawResponse: null, finishReason: 'STOP' };
        throw streamErr;
      }
      console.log(
        `[LLM] Stream complete. Chunks: ${chunkCount} | Duration: ${Date.now() - startTime}ms | Length: ${fullText.length}`,
      );
      return {
        text: fullText,
        rawResponse: null,
        finishReason: 'STOP',
      };
    } else {
      // Non-streaming path (also used for structured JSON output)
      const response = await ai.models.generateContent({
        model: targetModel,
        contents: prompt,
        config: Object.keys(genConfig).length > 0 ? genConfig : undefined,
      });

      const candidate = response.candidates?.[0];
      const finishReason = candidate?.finishReason;
      const groundingMetadata = candidate?.groundingMetadata;
      const text =
        response.text ||
        candidate?.content?.parts
          ?.map((p: any) => p.text)
          .filter(Boolean)
          .join('') ||
        '';

      console.log(`[LLM] Content generated in ${Date.now() - startTime}ms | Length: ${text.length}`);

      // Check for malformed tool executions or empty text returned when tools are active
      if (config.tools && config.tools.length > 0) {
        if (finishReason === 'MALFORMED_FUNCTION_CALL' || (text.trim() === '' && finishReason !== 'STOP')) {
          throw new Error(`Tool execution error: finishReason=${finishReason || 'UNKNOWN'}, empty text`);
        }
      }

      // Log a preview of structured output for debugging
      if (isStructuredOutput) {
        console.log(`[LLM] Structured output preview: ${text.substring(0, 300)}...`);
      }

      // Safety net: check for repetition in non-streaming output too
      if (detectRepetition(text)) {
        console.error(`[LLM] REPETITION DETECTED in response (${text.length} chars). Response may be malformed.`);
      }

      return {
        text,
        rawResponse: response,
        finishReason,
        groundingMetadata,
      };
    }
  };

  const timeoutPromise = new Promise<never>((_, reject) => {
    setTimeout(() => reject(new Error(`LLM request timed out after ${TIMEOUT_MS / 1000}s`)), TIMEOUT_MS);
  });

  return await Promise.race([execute(), timeoutPromise]);
}
