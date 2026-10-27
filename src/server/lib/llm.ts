import { AsyncLocalStorage } from 'node:async_hooks';
import { GoogleGenAI, ThinkingLevel } from '@google/genai';
import { ChatGoogleGenerativeAI } from '@langchain/google-genai';
import { ChatOpenAI } from '@langchain/openai';
import { getLlmProviderConfig, isMockEnv, type LlmProviderConfig } from '../config/env';
import logger from './logger';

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
  /** Correlation id for x-opencode-session (FR-003); falls back to withLlmSession context. */
  sessionId?: string;
  /** Force a provider for this call (e.g. OCR fallback forces 'gemini'). */
  provider?: 'opencode' | 'gemini';
  /** Explicit OpenCode Go key — also opts this call into OpenCode even when the active provider is gemini. */
  openCodeApiKey?: string;
}

// ---------------------------------------------------------------------------
// Session correlation (research.md §4): AsyncLocalStorage + x-opencode-session.
// ---------------------------------------------------------------------------

const llmSessionStorage = new AsyncLocalStorage<string>();

export function normalizeSessionId(raw: string): string {
  return `ses_${String(raw).replace(/^ses_/, '')}`;
}

export function withLlmSession<T>(sessionId: string, fn: () => Promise<T>): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    llmSessionStorage.run(normalizeSessionId(sessionId), () => {
      fn().then(resolve, reject);
    });
  });
}

export function getActiveSessionId(explicitSessionId?: string): string {
  if (explicitSessionId) return normalizeSessionId(explicitSessionId);
  const fromStore = llmSessionStorage.getStore();
  if (fromStore) return fromStore;
  return 'ses_atlas_default';
}

/**
 * Express middleware that establishes the LLM session context for the rest of
 * the request (T014/T015): downstream handlers and their async continuations
 * inherit the `x-opencode-session` correlation id via AsyncLocalStorage.
 */
export function llmSessionMiddleware(
  resolveThreadId?: (req: any) => string | undefined,
): (req: any, res: any, next: () => void) => void {
  return (req, res, next) => {
    const threadId =
      (resolveThreadId ? resolveThreadId(req) : undefined) ||
      req.body?.threadId ||
      req.body?.thread_id ||
      req.params?.threadId ||
      req.user?.uid ||
      'default';
    withLlmSession(threadId, async () => {
      next();
    }).catch((err) => {
      logger.warn('llmSessionMiddleware: session context error', { error: err?.message });
    });
  };
}

/**
 * Strips optional markdown code fences (```json ... ```) that open-weight models
 * wrap around structured JSON despite response_format enforcement (FR-006).
 */
export function sanitizeJsonOutput(text: string): string {
  let out = text.trim();
  const fenced = out.match(/^```[a-zA-Z]*\s*\n([\s\S]*?)\n?```\s*$/);
  if (fenced) {
    out = fenced[1].trim();
  }
  return out;
}

function logTelemetry(record: Record<string, unknown>): void {
  try {
    logger.info('[LLM Telemetry]', record);
  } catch {
    console.log('[LLM Telemetry]', JSON.stringify(record));
  }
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

interface LlmTarget {
  provider: 'opencode' | 'gemini';
  model: string;
}

function isMultimodalPrompt(prompt: string | any[]): boolean {
  return (
    Array.isArray(prompt) &&
    prompt.some((p: any) => p?.inlineData || p?.parts?.some((sub: any) => sub?.inlineData))
  );
}

function hasGoogleSearchTools(config: LLMConfig): boolean {
  return Array.isArray(config.tools) && config.tools.some((t: any) => t?.googleSearch !== undefined);
}

function stripModelsPrefix(model: string): string {
  return model.startsWith('models/') ? model.replace('models/', '') : model;
}

/**
 * Resolves the ordered failover chain for one call (US1 scenario 3 / FR-005):
 * OpenCode primary → OpenCode fallback → Gemini backup primary → Gemini backup fallback.
 *
 * Gemini is forced for googleSearch grounding, multimodal binary input, or an
 * explicit `config.provider === 'gemini'` — and when the resolved provider is
 * gemini (unless `config.openCodeApiKey` explicitly opts the call into OpenCode).
 */
function resolveTargetChain(prompt: string | any[], config: LLMConfig): LlmTarget[] {
  const providerConfig = getLlmProviderConfig({
    primary: config.primaryModel,
    fallback: config.fallbackModel,
  });
  const forceGemini =
    config.provider === 'gemini' || hasGoogleSearchTools(config) || isMultimodalPrompt(prompt);
  const explicitOpenCode = Boolean(config.openCodeApiKey);
  const useOpenCode = !forceGemini && (providerConfig.provider === 'opencode' || explicitOpenCode);

  if (!useOpenCode) {
    // Forced-Gemini / legacy Gemini calls: an explicit config.primaryModel is
    // honored (grounding callers pass GEMINI_GROUNDING_MODEL); otherwise use the
    // active provider's Gemini model — or the Gemini backup models in OpenCode mode.
    const primary = stripModelsPrefix(
      config.primaryModel ||
        (providerConfig.provider === 'opencode' ? providerConfig.geminiBackupPrimary : providerConfig.primary),
    );
    const chain: LlmTarget[] = [{ provider: 'gemini', model: primary }];
    const fallback = config.fallbackModel ? stripModelsPrefix(config.fallbackModel) : undefined;
    if (fallback && fallback !== primary) {
      chain.push({ provider: 'gemini', model: fallback });
    } else if (forceGemini && providerConfig.provider === 'opencode') {
      // Forced-Gemini calls (grounding/OCR) in OpenCode mode always get a backup tier.
      const backup = stripModelsPrefix(providerConfig.geminiBackupFallback);
      if (backup !== primary) chain.push({ provider: 'gemini', model: backup });
    }
    return chain;
  }

  const chain: LlmTarget[] = [{ provider: 'opencode', model: providerConfig.primary }];
  if (providerConfig.fallback && providerConfig.fallback !== providerConfig.primary) {
    chain.push({ provider: 'opencode', model: providerConfig.fallback });
  }
  // Last-resort cross-provider degradation when Gemini credentials exist (FR-005).
  if (process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY) {
    chain.push({ provider: 'gemini', model: providerConfig.geminiBackupPrimary });
    if (providerConfig.geminiBackupFallback !== providerConfig.geminiBackupPrimary) {
      chain.push({ provider: 'gemini', model: providerConfig.geminiBackupFallback });
    }
  }
  return chain;
}

export async function callLLMWithResponse(prompt: string | any[], config: LLMConfig): Promise<LLMResponseResult> {
  const maxRetries = 5;
  const chain = resolveTargetChain(prompt, config);
  let targetIndex = config.useFallback && chain.length > 1 ? 1 : 0;
  let lastError: any;

  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    const target = chain[targetIndex];
    try {
      return await executeLLMWithResponse(prompt, config, attempt, target, targetIndex);
    } catch (e: any) {
      lastError = e;
      const errorMessage = e.message || '';
      const isRateLimit =
        errorMessage.includes('429') || errorMessage.includes('quota') || errorMessage.includes('RESOURCE_EXHAUSTED');

      const isTimeout = errorMessage.includes('timed out');
      const isUnavailable = errorMessage.includes('503') || errorMessage.includes('UNAVAILABLE');
      const isToolError = errorMessage.includes('Tool execution error') || errorMessage.includes('MALFORMED_FUNCTION_CALL');
      const isRegionRestriction =
        errorMessage.includes('region/privacy restriction') || errorMessage.includes('Settings > Privacy');

      const isTransient =
        isRateLimit ||
        isTimeout ||
        isUnavailable ||
        isToolError ||
        isRegionRestriction ||
        errorMessage.includes('500') ||
        errorMessage.includes('502') ||
        errorMessage.includes('504') ||
        errorMessage.includes('INTERNAL') ||
        errorMessage.includes('timeout');

      if (!isTransient || attempt === maxRetries) {
        console.error(`LLM Call Error after ${attempt} attempts:`, e);
        throw e;
      }

      let backoff = Math.pow(2, attempt) * 1000;
      const hasNextTarget = targetIndex < chain.length - 1;
      const nextModel = hasNextTarget ? chain[targetIndex + 1].model : target.model;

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

        if (delaySec > 15) {
          if (hasNextTarget) {
            console.log(
              `[LLM] Quota exhausted on ${target.model} (${delaySec}s requested). Switching to ${nextModel} immediately.`,
            );
            targetIndex++;
            backoff = 200;
          } else {
            console.error(
              `[LLM] Fatal quota exhaustion: upstream requested ${delaySec}s backoff. Aborting retry loop.`,
            );
            throw new Error(
              `Gemini API Quota Exhausted: Upstream requested ${delaySec}s delay.`,
            );
          }
        } else {
          if (delaySec > 0) {
            backoff = Math.min((delaySec + 1) * 1000, 10000); // Add 1 second buffer, capped at 10s max
          }
          // On FIRST rate limit, switch to the next failover tier immediately if available
          if (hasNextTarget) {
            console.log(
              `[LLM] Rate limit hit on ${target.model}. Switching to ${nextModel} immediately.`,
            );
            targetIndex++;
            backoff = 200; // Reset backoff to 200ms so the next tier doesn't inherit the primary quota sleep
          }
        }
      } else if (!isToolError && hasNextTarget) {
        // US1 scenario 3 / SC-004: transient failures and regional restrictions
        // fail over to the next tier within 200ms instead of surfacing an error.
        const reason = isUnavailable
          ? '503 High Demand'
          : isTimeout
            ? 'Timeout'
            : isRegionRestriction
              ? 'Region/privacy restriction (enable Global region in OpenCode Console Settings > Privacy)'
              : 'Transient error';
        console.log(`[LLM] ${reason} on ${target.model}. Switching to ${nextModel} immediately.`);
        targetIndex++;
        backoff = 200;
      }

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
  attempt: number,
  target: LlmTarget,
  tierIndex: number,
): Promise<LLMResponseResult> {
  if (target.provider === 'opencode') {
    return executeOpenCodeLLM(prompt, config, attempt, target, tierIndex);
  }
  return executeGeminiLLM(prompt, config, attempt, target, tierIndex);
}

async function executeGeminiLLM(
  prompt: string | any[],
  config: LLMConfig,
  attempt: number,
  target: LlmTarget,
  tierIndex: number,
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

  const targetModel = stripModelsPrefix(target.model);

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
    `[LLM] Attempt ${attempt} | Provider: gemini | Model: ${targetModel} | ${tierIndex > 0 ? `(TIER ${tierIndex})` : '(PRIMARY)'} | Think: ${config.thinkingLevel || 'DEFAULT'} | Structured: ${isStructuredOutput} | Streaming: ${!!useStreaming}`,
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

  let timeoutTimer: ReturnType<typeof setTimeout> | undefined;
  const timeoutPromise = new Promise<never>((_, reject) => {
    timeoutTimer = setTimeout(() => reject(new Error(`LLM request timed out after ${TIMEOUT_MS / 1000}s`)), TIMEOUT_MS);
  });

  try {
    return await Promise.race([execute(), timeoutPromise]);
  } finally {
    clearTimeout(timeoutTimer);
  }
}

// ---------------------------------------------------------------------------
// OpenCode Go — OpenAI-compatible chat completions (research.md §1)
// ---------------------------------------------------------------------------

function buildOpenAIMessages(prompt: string | any[], config: LLMConfig): any[] {
  const messages: any[] = [];
  if (config.responseSchema !== undefined) {
    messages.push({
      role: 'system',
      content: `Respond with a single JSON object that strictly conforms to this JSON Schema: ${JSON.stringify(config.responseSchema)}`,
    });
  }
  if (typeof prompt === 'string') {
    messages.push({ role: 'user', content: prompt });
    return messages;
  }
  for (const entry of prompt as any[]) {
    if (typeof entry?.content === 'string') {
      const role = entry.role === 'model' || entry.role === 'assistant' ? 'assistant' : entry.role === 'system' ? 'system' : 'user';
      messages.push({ role, content: entry.content });
      continue;
    }
    const role = entry?.role === 'model' ? 'assistant' : 'user';
    const text = (entry?.parts || [])
      .map((p: any) => (typeof p?.text === 'string' ? p.text : ''))
      .filter(Boolean)
      .join('');
    if (text) messages.push({ role, content: text });
  }
  return messages;
}

function extractAllowanceHeaders(headers: Headers): Record<string, string> {
  const allowanceHeaders: Record<string, string> = {};
  headers.forEach((value, key) => {
    const k = key.toLowerCase();
    if (k.startsWith('x-ratelimit-') || k.startsWith('x-opencode-')) allowanceHeaders[k] = value;
  });
  return allowanceHeaders;
}

/**
 * Shared outbound interceptor (research.md §4): injects auth/session/client
 * headers, measures latency, and logs an AllowanceUsageRecord (FR-003/FR-007).
 * Never logs secret values — only model/session/tokens/allowance metrics.
 */
async function openCodeFetch(
  providerConfig: LlmProviderConfig,
  apiKey: string,
  sessionId: string,
  model: string,
  body: any,
  attempt: number,
  signal?: AbortSignal,
): Promise<{ response: Response; finishTelemetry: (usage?: any) => void }> {
  const url = `${providerConfig.openCodeBaseUrl}/chat/completions`;
  const startedAt = Date.now();
  const response = await fetch(url, {
    method: 'POST',
    signal,
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
      'User-Agent': providerConfig.openCodeUserAgent,
      'x-opencode-session': sessionId,
    },
    body: JSON.stringify(body),
  });

  const allowanceHeaders = extractAllowanceHeaders(response.headers);

  const finishTelemetry = (usage?: any) => {
    logTelemetry({
      provider: 'opencode',
      model,
      sessionId,
      attempt,
      latencyMs: Date.now() - startedAt,
      promptTokens: usage?.prompt_tokens,
      cachedTokens: usage?.prompt_tokens_details?.cached_tokens,
      completionTokens: usage?.completion_tokens,
      // OpenCode Go subscription allowance metrics returned in usage.opencode
      opencodeAllowance: usage?.opencode,
      allowanceHeaders: Object.keys(allowanceHeaders).length > 0 ? allowanceHeaders : undefined,
    });
  };

  if (!response.ok) {
    const errText = await response.text().catch(() => '');
    finishTelemetry(undefined);
    const isRegionRestriction =
      response.status === 403 && /region|privacy|restrict|not allowed|unavailable/i.test(errText);
    if (isRegionRestriction) {
      throw new Error(
        `OpenCode Go region/privacy restriction (403): ${errText.slice(0, 200)} — enable the Global region in OpenCode Console Settings > Privacy`,
      );
    }
    throw new Error(`OpenCode Go request failed: ${response.status} ${response.statusText} ${errText.slice(0, 200)}`);
  }

  return { response, finishTelemetry };
}

async function executeOpenCodeLLM(
  prompt: string | any[],
  config: LLMConfig,
  attempt: number,
  target: LlmTarget,
  tierIndex: number,
): Promise<LLMResponseResult> {
  const providerConfig = getLlmProviderConfig({
    primary: config.primaryModel,
    fallback: config.fallbackModel,
  });
  const apiKey = config.openCodeApiKey || providerConfig.openCodeApiKey;
  if (!apiKey) {
    throw new Error('OpenCode Go API key is required');
  }
  const sessionId = getActiveSessionId(config.sessionId);

  const isStructuredOutput = config.responseMimeType === 'application/json';
  const useStreaming = Boolean(config.onChunk) && !isStructuredOutput;

  const body: any = {
    model: target.model,
    messages: buildOpenAIMessages(prompt, config),
  };
  if (config.temperature !== undefined) body.temperature = config.temperature;
  if (config.maxOutputTokens) {
    body.max_tokens = config.maxOutputTokens;
  } else if (isStructuredOutput) {
    body.max_tokens = 4096;
    console.log(`[LLM] Auto-capping max_tokens to 4096 for structured JSON output`);
  }
  if (isStructuredOutput) {
    body.response_format = { type: 'json_object' };
  }
  if (useStreaming) {
    body.stream = true;
    body.stream_options = { include_usage: true };
  }

  const TIMEOUT_MS = isStructuredOutput ? 60000 : 150000;
  const startTime = Date.now();
  console.log(
    `[LLM] Attempt ${attempt} | Provider: opencode | Model: ${target.model} | ${tierIndex > 0 ? `(TIER ${tierIndex})` : '(PRIMARY)'} | Structured: ${isStructuredOutput} | Streaming: ${useStreaming} | Session: ${sessionId}`,
  );

  const execute = async (signal?: AbortSignal): Promise<LLMResponseResult> => {
    const { response, finishTelemetry } = await openCodeFetch(
      providerConfig,
      apiKey!,
      sessionId,
      target.model,
      body,
      attempt,
      signal,
    );

    if (useStreaming) {
      const onChunk = config.onChunk!;
      let fullText = '';
      let chunkCount = 0;
      let usage: any;
      const reader = response.body!.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      try {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split('\n');
          buffer = lines.pop() || '';
          for (const line of lines) {
            const trimmed = line.trim();
            if (!trimmed.startsWith('data:')) continue;
            const payload = trimmed.slice(5).trim();
            if (!payload || payload === '[DONE]') continue;
            try {
              const parsed = JSON.parse(payload);
              if (parsed.usage) usage = parsed.usage;
              const delta = parsed.choices?.[0]?.delta?.content;
              if (delta) {
                fullText += delta;
                chunkCount++;
                onChunk(delta);
                // Safety net: detect repetition loops during streaming
                if (chunkCount % 20 === 0 && detectRepetition(fullText)) {
                  console.error(
                    `[LLM] REPETITION LOOP DETECTED at chunk ${chunkCount} (${fullText.length} chars). Aborting stream.`,
                  );
                  break;
                }
              }
            } catch {
              // ignore malformed SSE frames
            }
          }
        }
      } catch (streamErr: any) {
        console.error('[LLM] OpenCode stream iteration error:', streamErr);
        if (fullText) {
          finishTelemetry(usage);
          return { text: fullText, rawResponse: null, finishReason: 'STOP' };
        }
        finishTelemetry(usage);
        throw streamErr;
      }
      finishTelemetry(usage);
      console.log(
        `[LLM] OpenCode stream complete. Chunks: ${chunkCount} | Duration: ${Date.now() - startTime}ms | Length: ${fullText.length}`,
      );
      return { text: fullText, rawResponse: null, finishReason: 'STOP' };
    }

    const data = await response.json();
    const choice = data?.choices?.[0];
    let text: string = choice?.message?.content ?? '';
    const finishReason = choice?.finish_reason;
    finishTelemetry(data?.usage);

    if (isStructuredOutput) {
      text = sanitizeJsonOutput(text);
      console.log(`[LLM] Structured output preview: ${text.substring(0, 300)}...`);
    }
    if (detectRepetition(text)) {
      console.error(`[LLM] REPETITION DETECTED in response (${text.length} chars). Response may be malformed.`);
    }
    console.log(`[LLM] OpenCode content generated in ${Date.now() - startTime}ms | Length: ${text.length}`);

    return {
      text,
      rawResponse: data,
      finishReason,
      groundingMetadata: undefined,
    };
  };

  const controller = new AbortController();
  let timeoutTimer: ReturnType<typeof setTimeout> | undefined;
  const timeoutPromise = new Promise<never>((_, reject) => {
    timeoutTimer = setTimeout(() => {
      // Abort the in-flight request so timed-out calls cannot complete/bill in
      // the background after failover (PR review follow-up).
      controller.abort();
      reject(new Error(`LLM request timed out after ${TIMEOUT_MS / 1000}s`));
    }, TIMEOUT_MS);
  });

  try {
    return await Promise.race([execute(controller.signal), timeoutPromise]);
  } finally {
    clearTimeout(timeoutTimer);
  }
}

// ---------------------------------------------------------------------------
// LangChain chat-model factory for LangGraph nodes (research.md §3 / FR-005).
// Resolves provider config at invocation time so env-driven model swaps
// (SC-003) apply without rebuilding the workflow graph.
// ---------------------------------------------------------------------------

export interface PartnerChatModels {
  llm: any;
  createStructuredLlm: (schema: any, options?: { includeRaw?: boolean }) => any;
  createToolBoundLlm: (tools: any[]) => any;
}

type TierKind = 'opencode' | 'gemini';

/**
 * Custom fetch for ChatOpenAI tiers so LangGraph/chat-model invocations emit the
 * same [LLM Telemetry] AllowanceUsageRecord as the callLLM path (FR-007: "any AI
 * request completing through OpenCode Go"). Body usage (incl. `usage.opencode`
 * allowance metrics) is read from a cloned response; streaming responses log
 * header/latency telemetry only, since usage arrives in the final SSE frame.
 */
function createOpenCodeTelemetryFetch(sessionId: string, modelName: string, userAgent: string) {
  return async (url: any, init?: any): Promise<Response> => {
    const startedAt = Date.now();
    // Enforce identity headers at the wire (FR-003): the openai client overrides
    // User-Agent with its own, so defaultHeaders alone are not sufficient.
    const headers = new Headers(init?.headers);
    headers.set('User-Agent', userAgent);
    headers.set('x-opencode-session', sessionId);
    const response = await fetch(url, { ...(init || {}), headers });
    const allowanceHeaders = extractAllowanceHeaders(response.headers);

    if (response.status === 403) {
      // Spec Edge Case 2: surface the actionable region/privacy remediation hint
      // on the ChatOpenAI path too (previously only the callLLM path logged it).
      void response
        .clone()
        .text()
        .then((body) => {
          if (/region|privacy|restrict|not allowed|unavailable/i.test(body)) {
            logger.warn(
              'OpenCode Go region/privacy restriction (403) — enable the Global region in OpenCode Console Settings > Privacy',
              { model: modelName, sessionId },
            );
          }
        })
        .catch(() => {});
    }

    const contentType = response.headers.get('content-type') || '';
    const isEventStream = contentType.includes('text/event-stream');
    const finish = (usage?: any) => {
      logTelemetry({
        provider: 'opencode',
        model: modelName,
        sessionId,
        latencyMs: Date.now() - startedAt,
        promptTokens: usage?.prompt_tokens,
        cachedTokens: usage?.prompt_tokens_details?.cached_tokens,
        completionTokens: usage?.completion_tokens,
        opencodeAllowance: usage?.opencode,
        allowanceHeaders: Object.keys(allowanceHeaders).length > 0 ? allowanceHeaders : undefined,
      });
    };
    if (response.ok && isEventStream) {
      // Streamed turns carry usage in the final SSE frame (stream_options.include_usage).
      // Consume a CLONED stream asynchronously so the caller's stream is untouched.
      const clone = response.clone();
      void (async () => {
        let usage: any;
        try {
          const reader = clone.body!.getReader();
          const decoder = new TextDecoder();
          let buffer = '';
          while (true) {
            const { done, value } = await reader.read();
            if (done) break;
            buffer += decoder.decode(value, { stream: true });
            const lines = buffer.split('\n');
            buffer = lines.pop() || '';
            for (const line of lines) {
              const trimmed = line.trim();
              if (!trimmed.startsWith('data:')) continue;
              const payload = trimmed.slice(5).trim();
              if (!payload || payload === '[DONE]') continue;
              try {
                const parsed = JSON.parse(payload);
                if (parsed?.usage) usage = parsed.usage;
              } catch {
                // ignore non-JSON SSE frames
              }
            }
          }
        } catch {
          // stream already consumed upstream — log without usage
        }
        finish(usage);
      })();
    } else if (response.ok) {
      response
        .clone()
        .json()
        .then((data: any) => finish(data?.usage))
        .catch(() => finish(undefined));
    } else {
      finish(undefined);
    }
    return response;
  };
}

function buildTierModel(
  modelName: string,
  kind: TierKind,
  cfg: LlmProviderConfig,
  sessionId: string,
  disableStreaming: boolean,
): any {
  if (kind === 'opencode') {
    return new ChatOpenAI({
      model: modelName,
      apiKey: cfg.openCodeApiKey,
      temperature: 0,
      maxRetries: 2,
      disableStreaming,
      // Ask for the final SSE usage frame so streamed turns get telemetry too.
      streamUsage: true,
      configuration: {
        baseURL: cfg.openCodeBaseUrl,
        fetch: createOpenCodeTelemetryFetch(sessionId, modelName, cfg.openCodeUserAgent),
        defaultHeaders: {
          'User-Agent': cfg.openCodeUserAgent,
          'x-opencode-session': sessionId,
        },
      },
    } as any);
  }
  return new ChatGoogleGenerativeAI({
    model: modelName,
    temperature: 0,
    maxRetries: 2,
    apiKey: process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY || (isMockEnv() ? 'mock-key' : undefined),
  });
}

export function createPartnerChatModels(options?: { sessionId?: string }): PartnerChatModels {
  const cfg = getLlmProviderConfig();
  const sessionId = getActiveSessionId(options?.sessionId);

  // Three-tier failover chain: OpenCode primary → OpenCode fallback →
  // Gemini backup primary → Gemini backup fallback (US1 scenario 3).
  const tierSpecs: Array<{ modelName: string; kind: TierKind }> =
    cfg.provider === 'opencode'
      ? [
          { modelName: cfg.primary, kind: 'opencode' },
          ...(cfg.fallback !== cfg.primary ? [{ modelName: cfg.fallback, kind: 'opencode' as const }] : []),
          { modelName: cfg.geminiBackupPrimary, kind: 'gemini' },
          ...(cfg.geminiBackupFallback !== cfg.geminiBackupPrimary
            ? [{ modelName: cfg.geminiBackupFallback, kind: 'gemini' as const }]
            : []),
        ]
      : [
          { modelName: cfg.primary, kind: 'gemini' },
          ...(cfg.fallback !== cfg.primary ? [{ modelName: cfg.fallback, kind: 'gemini' as const }] : []),
        ];

  const chainWith = (
    disableStreaming: boolean,
    wrap: (model: any, kind: TierKind) => any,
  ): any => {
    const built = tierSpecs.map((spec) =>
      wrap(buildTierModel(spec.modelName, spec.kind, cfg, sessionId, disableStreaming), spec.kind),
    );
    const [first, ...rest] = built;
    return rest.length > 0 ? first.withFallbacks({ fallbacks: rest }) : first;
  };

  const llm = chainWith(false, (m) => m);

  const createStructuredLlm = (schema: any, opts?: { includeRaw?: boolean }): any =>
    buildStructuredLlmFactory(chainWith, schema, opts);

  const createToolBoundLlm = (tools: any[]): any =>
    chainWith(false, (m) => (typeof m.bindTools === 'function' ? m.bindTools(tools) : m));

  return { llm, createStructuredLlm, createToolBoundLlm };
}

/** Extracts text content from an AIMessage-like result. */
function extractMessageText(raw: any): string {
  if (typeof raw?.content === 'string') return raw.content;
  if (Array.isArray(raw?.content)) {
    return raw.content.map((c: any) => (typeof c === 'string' ? c : (c?.text ?? ''))).join('');
  }
  return String(raw?.content ?? '');
}

/** Parses a (possibly markdown-fenced) JSON content string against a schema. */
function parseContentJson(schema: any, raw: any): any {
  return schema.parse(JSON.parse(sanitizeJsonOutput(extractMessageText(raw))));
}

function buildStructuredLlmFactory(
  chainWith: (disableStreaming: boolean, wrap: (model: any, kind: TierKind) => any) => any,
  schema: any,
  opts?: { includeRaw?: boolean },
): any {
  // Per-tier validator (PR review fix): @langchain parsers RESOLVE `undefined`
  // (no tool_calls) or `{ parsed: null }` (Zod rejection with includeRaw) instead
  // of throwing — which previously made both the content-JSON fallback and the
  // multi-tier failover unreachable. All tiers bind `includeRaw: true` internally
  // so the raw message is always available; semantic failure is re-thrown HERE,
  // and a throw is what makes `withFallbacks` advance to the next tier.
  const validateTier = (res: any) => {
    if (res?.parsed != null) return opts?.includeRaw ? res : res.parsed;
    try {
      const raw = res?.raw ?? res;
      const parsed = parseContentJson(schema, raw);
      return opts?.includeRaw ? { raw, parsed } : parsed;
    } catch (err: any) {
      throw new Error(
        `createStructuredLlm: no usable structured output (tool_calls absent and content-JSON fallback failed: ${err?.message})`,
      );
    }
  };

  const structuredChain = chainWith(true, (m, kind) => {
    const structuredOptions: any = { includeRaw: true };
    if (kind === 'opencode') {
      // method: 'functionCalling' avoids @langchain/openai@1.4.7's raw Zod v4
      // AST serialization bug in method: 'jsonSchema' (research.md §3).
      structuredOptions.method = 'functionCalling';
    }
    return m.withStructuredOutput(schema, structuredOptions).pipe(validateTier);
  });

  // Final safety net: if EVERY tier failed, try one plain completion + content parse.
  const rawChain = chainWith(false, (m: any) => m);
  return {
    invoke: async (input: any, callOptions?: any) => {
      const invokeOptions = { tags: ['synthesis_structured_output'], ...(callOptions || {}) };
      try {
        return await structuredChain.invoke(input, invokeOptions);
      } catch (err: any) {
        logger.warn('createStructuredLlm: all structured tiers failed — attempting content JSON fallback', {
          error: err?.message,
        });
        const raw = await rawChain.invoke(input, invokeOptions);
        const parsed = parseContentJson(schema, raw);
        return opts?.includeRaw ? { raw, parsed } : parsed;
      }
    },
  };
}
