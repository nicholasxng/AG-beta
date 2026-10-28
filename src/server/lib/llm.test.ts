import { expect, test, describe, vi, beforeEach, afterEach } from 'vitest';
import { z } from 'zod';
import { callLLM, withLlmSession, getActiveSessionId, sanitizeJsonOutput } from './llm';
import logger from './logger';

// Structured telemetry + config notices go through the winston logger (FR-007)
vi.mock('./logger', () => ({
  default: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() },
}));

// Mock the global process (LLM_PROVIDER=gemini keeps legacy Gemini routing for these tests)
vi.stubGlobal('process', { env: { NODE_ENV: 'test', LLM_PROVIDER: 'gemini' } });

let toolCallAttempt = 0;
let lastGenerateConfig: any = null;

// Mock @google/genai module
vi.mock('@google/genai', () => {
  class MockGoogleGenAI {
    models: any;
    constructor() {
      this.models = {
        generateContent: vi.fn().mockImplementation(async ({ model, config }) => {
          lastGenerateConfig = config;
          if (model === 'busy-model') {
            throw new Error('500 Internal Server Error');
          }
          if (model === 'unavailable-503-model') {
            throw new Error('503 UNAVAILABLE: The model is overloaded. Please try again later.');
          }
          if (model === 'rate-limited-model') {
            throw new Error('429 RESOURCE_EXHAUSTED retryDelay: 60s');
          }
          if (model === 'daily-quota-exhausted-model') {
            throw new Error('429 RESOURCE_EXHAUSTED retryDelay: 77233s');
          }
          if (model === 'short-rate-limited-model') {
            throw new Error('429 RESOURCE_EXHAUSTED retryDelay: 5s');
          }
          if (model === 'malformed-tool-model') {
            toolCallAttempt++;
            if (toolCallAttempt === 1) {
              // Return empty text with MALFORMED_FUNCTION_CALL
              return { text: '', candidates: [{ finishReason: 'MALFORMED_FUNCTION_CALL' }] };
            }
            return { text: 'Recovered after retry from Google Search tool' };
          }
          return { text: `Success from ${model}` };
        }),
        generateContentStream: vi.fn().mockImplementation(async function* ({ model }) {
          if (model === 'busy-model') {
            throw new Error('503 Service Unavailable');
          }
          yield { text: `Stream chunk 1 from ${model}` };
          yield { text: `Stream chunk 2 from ${model}` };
        }),
      };
    }
  }
  return { GoogleGenAI: MockGoogleGenAI };
});

describe('LLM Fallback Logic', () => {
  test('Primary model is used by default', async () => {
    const result = await callLLM('test prompt', {
      geminiApiKey: 'test-key',
      primaryModel: 'gemma-4-31b-it',
      fallbackModel: 'gemma-4-26b-a4b-it',
      useFallback: false,
    });
    expect(result).toBe('Success from gemma-4-31b-it');
  });

  test('Fallback model is used when useFallback is true', async () => {
    const result = await callLLM('test prompt', {
      geminiApiKey: 'test-key',
      primaryModel: 'gemma-4-31b-it',
      fallbackModel: 'gemma-4-26b-a4b-it',
      useFallback: true,
    });
    expect(result).toBe('Success from gemma-4-26b-a4b-it');
  });

  test('Stream works with fallback model', async () => {
    const chunks: string[] = [];
    const result = await callLLM('test prompt', {
      geminiApiKey: 'test-key',
      primaryModel: 'gemma-4-31b-it',
      fallbackModel: 'gemma-4-26b-a4b-it',
      useFallback: true,
      onChunk: (chunk) => {
        chunks.push(chunk);
      },
    });

    expect(result).toContain('Stream chunk 1 from gemma-4-26b-a4b-it');
    expect(result).toContain('Stream chunk 2 from gemma-4-26b-a4b-it');
    expect(chunks.length).toBe(2);
    expect(chunks[0]).toBe('Stream chunk 1 from gemma-4-26b-a4b-it');
  });
});

test('Transient error on primary fails over to fallback immediately (US1 scenario 3 / SC-004)', async () => {
  const result = await callLLM('test prompt', {
    geminiApiKey: 'test-key',
    primaryModel: 'busy-model',
    fallbackModel: 'gemma-4-26b-a4b-it',
    useFallback: false,
  });

  // Spec-mandated behavior: transient failures fail over to the next tier
  // instead of surfacing an error (previously the primary was retried blindly).
  expect(result).toBe('Success from gemma-4-26b-a4b-it');
});

test('Transient error with no fallback configured retries then surfaces the original error', async () => {
  vi.useFakeTimers();

  // Using a try-catch pattern to prevent unhandled rejections in vitest due to the async nature of the retry loop combined with fake timers.
  let caughtError;
  const promise = callLLM('test prompt', {
    geminiApiKey: 'test-key',
    primaryModel: 'busy-model',
    fallbackModel: undefined,
    useFallback: false,
  }).catch((e) => (caughtError = e));

  // Fast-forward through the retries
  for (let i = 0; i < 6; i++) {
    await vi.runAllTimersAsync();
  }
  await promise;

  expect(caughtError).toBeDefined();
  expect((caughtError as any).message).toBe('500 Internal Server Error');
  vi.useRealTimers();
});

test('Passes tools configuration to generateContent', async () => {
  const result = await callLLM('test prompt', {
    geminiApiKey: 'test-key',
    primaryModel: 'gemma-4-31b-it',
    tools: [{ googleSearch: {} }],
  });
  expect(result).toBe('Success from gemma-4-31b-it');
});

test('Retries when tool execution returns empty text or MALFORMED_FUNCTION_CALL', async () => {
  const result = await callLLM('test prompt with tool', {
    geminiApiKey: 'test-key',
    primaryModel: 'malformed-tool-model',
    tools: [{ googleSearch: {} }],
  });

  expect(result).toBe('Recovered after retry from Google Search tool');
});

test('callLLMWithResponse returns structured response with finishReason and text', async () => {
  const result = await (await import('./llm')).callLLMWithResponse('test prompt', {
    geminiApiKey: 'test-key',
    primaryModel: 'gemini-3.8-flash',
  });

  expect(result.text).toBe('Success from gemini-3.8-flash');
  expect(result.rawResponse).toBeDefined();
});

test('Applies thinkingBudget: 0 to gemini-3.7-flash and gemini-3.8-flash models', async () => {
  lastGenerateConfig = null;
  await (await import('./llm')).callLLMWithResponse('test prompt', {
    geminiApiKey: 'test-key',
    primaryModel: 'gemini-3.7-flash',
    thinkingBudget: 0,
  });

  expect(lastGenerateConfig).toBeDefined();
  expect(lastGenerateConfig.thinkingConfig).toEqual({ thinkingBudget: 0 });
});

test('Translates thinkingLevel MINIMAL to thinkingBudget: 0 for gemini-3.7-flash', async () => {
  lastGenerateConfig = null;
  await (await import('./llm')).callLLMWithResponse('test prompt', {
    geminiApiKey: 'test-key',
    primaryModel: 'gemini-3.7-flash',
    thinkingLevel: 'MINIMAL',
  });

  expect(lastGenerateConfig).toBeDefined();
  expect(lastGenerateConfig.thinkingConfig).toEqual({ thinkingBudget: 0 });
});

test('Fast failover switches immediately to fallbackModel with reset backoff on 429 rate limit', async () => {
  vi.useFakeTimers();

  const promise = (await import('./llm')).callLLMWithResponse('test prompt', {
    geminiApiKey: 'test-key',
    primaryModel: 'rate-limited-model',
    fallbackModel: 'gemini-3.8-flash',
    useFallback: false,
  });

  // Advance time by 250ms (well below 60s primary backoff, but enough for 200ms reset backoff)
  await vi.advanceTimersByTimeAsync(300);

  const result = await promise;
  expect(result.text).toBe('Success from gemini-3.8-flash');

  vi.useRealTimers();
});

test('Fast failover switches immediately to fallbackModel with reset backoff on 503 UNAVAILABLE', async () => {
  vi.useFakeTimers();

  const promise = (await import('./llm')).callLLMWithResponse('test prompt', {
    geminiApiKey: 'test-key',
    primaryModel: 'unavailable-503-model',
    fallbackModel: 'gemini-3.7-flash',
    useFallback: false,
  });

  // Advance time by 300ms (well below standard exponential backoff, enough for 200ms reset backoff)
  await vi.advanceTimersByTimeAsync(300);

  const result = await promise;
  expect(result.text).toBe('Success from gemini-3.7-flash');

  vi.useRealTimers();
});

test('Quota fast-fail: throws immediately on astronomical retryDelay (>15s) when no fallback model is available', async () => {
  vi.useFakeTimers();
  const setTimeoutSpy = vi.spyOn(globalThis, 'setTimeout');

  const promise = (await import('./llm')).callLLMWithResponse('test prompt', {
    geminiApiKey: 'test-key',
    primaryModel: 'daily-quota-exhausted-model',
    fallbackModel: undefined,
  }).catch((e) => e);

  // Fast-forward any timers if scheduled
  await vi.runAllTimersAsync();

  const err = await promise;
  expect(err).toBeInstanceOf(Error);
  expect(err.message).toContain('Completion runtime quota exhausted');
  expect(err.message).toContain('77233s');

  // Verify it failed fast without retrying with 10000ms backoff sleep
  expect(setTimeoutSpy).not.toHaveBeenCalledWith(expect.any(Function), 10000);

  setTimeoutSpy.mockRestore();
  vi.useRealTimers();
});

test('Quota fast-failover: switches immediately to fallbackModel on astronomical retryDelay (>15s) when fallback is available', async () => {
  vi.useFakeTimers();

  const promise = (await import('./llm')).callLLMWithResponse('test prompt', {
    geminiApiKey: 'test-key',
    primaryModel: 'daily-quota-exhausted-model',
    fallbackModel: 'gemini-3.7-flash',
    useFallback: false,
  });

  // Advance time by 300ms (enough for 200ms reset backoff)
  await vi.advanceTimersByTimeAsync(300);

  const result = await promise;
  expect(result.text).toBe('Success from gemini-3.7-flash');

  vi.useRealTimers();
});

test('Standard rate limit (retryDelay <= 15s) uses backoff buffer up to 10s cap when no fallback configured', async () => {
  vi.useFakeTimers();
  const setTimeoutSpy = vi.spyOn(globalThis, 'setTimeout');

  const promise = (await import('./llm')).callLLMWithResponse('test prompt', {
    geminiApiKey: 'test-key',
    primaryModel: 'short-rate-limited-model',
    fallbackModel: undefined,
  }).catch((e) => e);

  // Fast-forward all retry attempts
  await vi.runAllTimersAsync();

  // 5s delay -> (5 + 1) * 1000 = 6000ms
  expect(setTimeoutSpy).toHaveBeenCalledWith(expect.any(Function), 6000);

  const err = await promise;
  expect(err).toBeInstanceOf(Error);
  expect(err.message).toContain('5s');

  setTimeoutSpy.mockRestore();
  vi.useRealTimers();
});

// ---------------------------------------------------------------------------
// OpenCode Go provider routing (FR-001 / FR-003 / FR-005 / FR-006 / FR-007)
// ---------------------------------------------------------------------------

const jsonResponse = (body: any, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json',
      'x-ratelimit-remaining-requests': '42',
      'x-opencode-allowance': '80%',
    },
  });

const openAiText = (content: string, usage?: any) => ({
  choices: [{ message: { content }, finish_reason: 'STOP' }],
  ...(usage ? { usage } : {}),
});

const sseResponse = (frames: string[]) =>
  new Response(
    new ReadableStream({
      start(controller) {
        const encoder = new TextEncoder();
        for (const frame of frames) controller.enqueue(encoder.encode(frame));
        controller.close();
      },
    }),
    { status: 200, headers: { 'Content-Type': 'text/event-stream' } },
  );

describe('OpenCode Go provider routing', () => {
  const geminiEnv = { NODE_ENV: 'test', LLM_PROVIDER: 'gemini' };
  const opencodeEnv = {
    NODE_ENV: 'test',
    LLM_PROVIDER: 'opencode',
    OPENCODE_API_KEY: 'oc-test-key',
    OPENCODE_PRIMARY_MODEL: 'oc-primary',
    OPENCODE_FALLBACK_MODEL: 'oc-fallback',
    OPENCODE_BASE_URL: 'https://opencode.test/inference/go/openai/v1',
    OPENCODE_USER_AGENT: 'atlas-agent/1.2.0',
  };

  let fetchMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    vi.stubGlobal('process', { env: { ...opencodeEnv } });
    vi.mocked(logger.info).mockClear();
    vi.mocked(logger.warn).mockClear();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.stubGlobal('process', { env: { ...geminiEnv } });
  });

  test('routes standard text calls to OpenCode Go with session & client headers (FR-001/FR-003)', async () => {
    fetchMock.mockResolvedValue(jsonResponse(openAiText('Hello from oc-primary')));

    const result = await callLLM('test prompt', {});

    expect(result).toBe('Hello from oc-primary');
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('https://opencode.test/inference/go/openai/v1/chat/completions');
    expect(init.headers['Authorization']).toBe('Bearer oc-test-key');
    expect(init.headers['User-Agent']).toBe('atlas-agent/1.2.0');
    expect(init.headers['x-opencode-session']).toBe('ses_atlas_default');
    const body = JSON.parse(init.body);
    expect(body.model).toBe('oc-primary');
    expect(body.messages.at(-1)).toEqual({ role: 'user', content: 'test prompt' });
  });

  test('session continuity: withLlmSession context flows into x-opencode-session (SC-005)', async () => {
    fetchMock.mockResolvedValue(jsonResponse(openAiText('ok')));

    await withLlmSession('thread-123', async () => callLLM('test prompt', {}));

    const init = fetchMock.mock.calls[0][1];
    expect(init.headers['x-opencode-session']).toBe('ses_thread-123');
    expect(getActiveSessionId()).toBe('ses_atlas_default');
  });

  test('structured JSON output sets response_format, caps tokens, embeds schema, and strips fences (FR-006)', async () => {
    fetchMock.mockResolvedValue(jsonResponse(openAiText('```json\n{"a": 1}\n```')));

    const result = await callLLM('test prompt', {
      responseMimeType: 'application/json',
      responseSchema: { type: 'object', properties: { a: { type: 'number' } } },
    });

    expect(result).toBe('{"a": 1}');
    const body = JSON.parse(fetchMock.mock.calls[0][1].body);
    expect(body.response_format).toEqual({ type: 'json_object' });
    expect(body.max_tokens).toBe(4096);
    expect(body.messages[0].role).toBe('system');
    expect(body.messages[0].content).toContain('JSON Schema');
  });

  test('streaming dispatches onChunk callbacks from SSE frames (FR-006)', async () => {
    fetchMock.mockResolvedValue(
      sseResponse([
        'data: {"choices":[{"delta":{"content":"Hel"}}]}\n\n',
        'data: {"choices":[{"delta":{"content":"lo"}}]}\n\n',
        'data: [DONE]\n\n',
      ]),
    );

    const chunks: string[] = [];
    const result = await callLLM('test prompt', { onChunk: (c) => chunks.push(c) });

    expect(chunks).toEqual(['Hel', 'lo']);
    expect(result).toBe('Hello');
    const body = JSON.parse(fetchMock.mock.calls[0][1].body);
    expect(body.stream).toBe(true);
  });

  test('forces Gemini for googleSearch grounding tools even with OpenCode configured (FR-005)', async () => {
    const result = await callLLM('test prompt', { tools: [{ googleSearch: {} }] });

    expect(result).toBe('Success from gemini-3.8-flash');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  test('ignores a stale legacy Gemini key and never attempts a Gemini completion', async () => {
    vi.stubGlobal('process', {
      env: { ...opencodeEnv, GEMINI_API_KEY: 'stale-key', GOOGLE_API_KEY: 'stale-key' },
    });
    fetchMock.mockResolvedValue(jsonResponse(openAiText('ok')));

    const result = await callLLM('test prompt', {});

    expect(result).toBe('ok');
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(String(fetchMock.mock.calls[0][0])).toContain('opencode.test');
  });

  test('fails over from OpenCode primary to fallback within 200ms on 503 (SC-004)', async () => {
    vi.useFakeTimers();
    fetchMock
      .mockResolvedValueOnce(jsonResponse({ error: 'overloaded' }, 503))
      .mockResolvedValueOnce(jsonResponse(openAiText('Success from oc-fallback')));

    const promise = callLLM('test prompt', {});
    await vi.advanceTimersByTimeAsync(300);
    const result = await promise;

    expect(result).toBe('Success from oc-fallback');
    const models = fetchMock.mock.calls.map((c: any) => JSON.parse(c[1].body).model);
    expect(models).toEqual(['oc-primary', 'oc-fallback']);
    vi.useRealTimers();
  });

  test('surfaces an error when both OpenCode tiers fail (FR-002 / SC-003)', async () => {
    vi.useFakeTimers();
    fetchMock.mockResolvedValue(jsonResponse({ error: 'down' }, 503));

    let caught: any;
    const promise = callLLM('test prompt', {}).catch((e) => (caught = e));
    for (let i = 0; i < 8; i++) {
      await vi.runAllTimersAsync();
    }
    await promise;

    expect(caught).toBeInstanceOf(Error);
    expect(caught.message).toContain('OpenCode Go request failed');
    expect(fetchMock).toHaveBeenCalledTimes(5);
    const models = fetchMock.mock.calls.map((c: any) => JSON.parse(c[1].body).model);
    expect(models).toEqual(['oc-primary', 'oc-fallback', 'oc-fallback', 'oc-fallback', 'oc-fallback']);
    expect(fetchMock.mock.calls.every((c: any) => String(c[0]).includes('opencode.test'))).toBe(true);
    vi.useRealTimers();
  });

  test('logs AllowanceUsageRecord telemetry without secret keys (FR-007)', async () => {
    fetchMock.mockResolvedValue(
      jsonResponse(
        openAiText('hi', {
          prompt_tokens: 10,
          completion_tokens: 2,
          prompt_tokens_details: { cached_tokens: 8 },
          opencode: { billing_source: 'go', list_cost: 0.001, allowance: 0.0005, tokens: { input: 10, output: 2 } },
        }),
      ),
    );

    await callLLM('test prompt', {});

    expect(logger.info).toHaveBeenCalledWith(
      '[LLM Telemetry]',
      expect.objectContaining({
        provider: 'opencode',
        model: 'oc-primary',
        sessionId: 'ses_atlas_default',
        promptTokens: 10,
        cachedTokens: 8,
        completionTokens: 2,
        opencodeAllowance: expect.objectContaining({ billing_source: 'go', allowance: 0.0005 }),
        allowanceHeaders: expect.objectContaining({ 'x-opencode-allowance': '80%' }),
      }),
    );
    const record = (logger.info as any).mock.calls.at(-1)[1];
    expect(JSON.stringify(record)).not.toContain('oc-test-key');
  });

  test('LangChain ChatOpenAI tiers emit [LLM Telemetry] with allowance metrics (FR-007)', async () => {
    fetchMock.mockResolvedValue(
      jsonResponse({
        id: 'chatcmpl-1',
        object: 'chat.completion',
        created: 0,
        model: 'oc-primary',
        choices: [
          { index: 0, message: { role: 'assistant', content: 'hello from tier' }, finish_reason: 'stop' },
        ],
        usage: {
          prompt_tokens: 12,
          completion_tokens: 4,
          prompt_tokens_details: { cached_tokens: 9 },
          opencode: { billing_source: 'go', list_cost: 0.002, allowance: 0.001 },
        },
      }),
    );

    const { createPartnerChatModels } = await import('./llm');
    const models = createPartnerChatModels();
    const result: any = await models.llm.invoke('test prompt');

    expect(String(result?.content ?? result)).toContain('hello from tier');
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0];
    expect(String(url)).toContain('/chat/completions');
    const sentHeaders = new Headers(init.headers);
    expect(sentHeaders.get('x-opencode-session')).toBe('ses_atlas_default');
    expect(sentHeaders.get('User-Agent')).toBe('atlas-agent/1.2.0');

    // Telemetry resolves via cloned-response parsing after the call returns
    await new Promise((r) => setTimeout(r, 10));
    expect(logger.info).toHaveBeenCalledWith(
      '[LLM Telemetry]',
      expect.objectContaining({
        provider: 'opencode',
        model: 'oc-primary',
        opencodeAllowance: expect.objectContaining({ billing_source: 'go', allowance: 0.001 }),
      }),
    );
  });

  test('sanitizeJsonOutput strips markdown fences and passes plain JSON through', () => {
    expect(sanitizeJsonOutput('```json\n{"a": 1}\n```')).toBe('{"a": 1}');
    expect(sanitizeJsonOutput('```\n{"a": 1}\n```')).toBe('{"a": 1}');
    expect(sanitizeJsonOutput('{"a": 1}')).toBe('{"a": 1}');
  });

  test('content-JSON responses parse via the per-tier fallback (PR review blocker fix)', async () => {
    const contentJsonResponse = () =>
      jsonResponse({
        id: 'c1',
        object: 'chat.completion',
        created: 0,
        model: 'oc-primary',
        choices: [
          {
            index: 0,
            message: { role: 'assistant', content: '{"name":"John Doe","experience":"10y","skills":["TS"]}' },
            finish_reason: 'stop',
          },
        ],
        usage: { prompt_tokens: 1, completion_tokens: 1 },
      });
    // Fresh Response per call — a consumed body is unusable to the client
    fetchMock.mockImplementation(async () => contentJsonResponse());

    const { createPartnerChatModels } = await import('./llm');
    const schema = z.object({
      name: z.string().default(''),
      experience: z.string().default(''),
      skills: z.array(z.string()).default([]),
    });
    const models = createPartnerChatModels();

    const a: any = await models.createStructuredLlm(schema).invoke('test');
    expect(a).toEqual({ name: 'John Doe', experience: '10y', skills: ['TS'] });

    const b: any = await models.createStructuredLlm(schema, { includeRaw: true }).invoke('test');
    expect(b.parsed).toEqual({ name: 'John Doe', experience: '10y', skills: ['TS'] });
    expect(b.raw).toBeDefined();

    // Per-tier parsing: one fetch per invoke (the old rawChain path cost a second call)
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  test('semantic structured failure advances to the next tier (PR review blocker fix)', async () => {
    fetchMock.mockImplementation(async (_url: any, init: any) => {
      const body = JSON.parse(init.body);
      if (body.model === 'oc-primary') {
        // Structured failure: no tool_calls and unparseable content
        return jsonResponse({
          id: 'x',
          object: 'chat.completion',
          created: 0,
          model: 'm',
          choices: [
            { index: 0, message: { role: 'assistant', content: 'NOT JSON AT ALL' }, finish_reason: 'stop' },
          ],
          usage: { prompt_tokens: 1, completion_tokens: 1 },
        });
      }
      // Next tier answers with a proper tool call using the bound tool name
      const name = body.tools?.[0]?.function?.name ?? 'extract';
      return jsonResponse({
        id: 'y',
        object: 'chat.completion',
        created: 0,
        model: 'm',
        choices: [
          {
            index: 0,
            message: {
              role: 'assistant',
              content: '',
              tool_calls: [{ id: 'call_1', type: 'function', function: { name, arguments: '{"name":"Tier Two"}' } }],
            },
            finish_reason: 'tool_calls',
          },
        ],
        usage: { prompt_tokens: 1, completion_tokens: 1 },
      });
    });

    const { createPartnerChatModels } = await import('./llm');
    const models = createPartnerChatModels();
    const result: any = await models.createStructuredLlm(z.object({ name: z.string() })).invoke('test');

    expect(result).toEqual({ name: 'Tier Two' });
    const tiersHit = fetchMock.mock.calls.map((c: any) => JSON.parse(c[1].body).model);
    expect(tiersHit).toEqual(['oc-primary', 'oc-fallback']);
  });

  test('streamed ChatOpenAI turns capture usage from the final SSE frame (PR review fix 2)', async () => {
    const frame = (payload: object) =>
      `data: ${JSON.stringify({ id: 'c', object: 'chat.completion.chunk', created: 0, model: 'm', ...payload })}\n\n`;
    fetchMock.mockResolvedValue(
      sseResponse([
        frame({ choices: [{ index: 0, delta: { content: 'Hi' } }] }),
        frame({
          choices: [{ index: 0, delta: {} }],
          usage: {
            prompt_tokens: 40,
            completion_tokens: 5,
            prompt_tokens_details: { cached_tokens: 30 },
            opencode: { billing_source: 'go', allowance: 0.001 },
          },
        }),
        'data: [DONE]\n\n',
      ]),
    );

    const { createPartnerChatModels } = await import('./llm');
    const models = createPartnerChatModels();
    for await (const _ of await models.llm.stream('test')) {
      // consume the stream
    }
    await new Promise((r) => setTimeout(r, 20));

    expect(logger.info).toHaveBeenCalledWith(
      '[LLM Telemetry]',
      expect.objectContaining({
        provider: 'opencode',
        promptTokens: 40,
        cachedTokens: 30,
        completionTokens: 5,
        opencodeAllowance: expect.objectContaining({ billing_source: 'go' }),
      }),
    );
  });

  test('403 region restriction on the ChatOpenAI path logs the actionable hint (PR review fix 3)', async () => {
    fetchMock.mockImplementation(async (_url: any, init: any) => {
      const body = JSON.parse(init.body);
      if (body.model === 'oc-primary') {
        return new Response(JSON.stringify({ error: 'model not available in workspace region' }), {
          status: 403,
          statusText: 'Forbidden',
          headers: { 'content-type': 'application/json' },
        });
      }
      return jsonResponse({
        id: 'z',
        object: 'chat.completion',
        created: 0,
        model: 'm',
        choices: [
          { index: 0, message: { role: 'assistant', content: '{"name":"Recovered"}' }, finish_reason: 'stop' },
        ],
        usage: { prompt_tokens: 1, completion_tokens: 1 },
      });
    });

    const { createPartnerChatModels } = await import('./llm');
    const models = createPartnerChatModels();
    const result: any = await models.createStructuredLlm(z.object({ name: z.string().default('') })).invoke('test');

    expect(result).toEqual({ name: 'Recovered' });
    await new Promise((r) => setTimeout(r, 10));
    expect(logger.warn).toHaveBeenCalledWith(
      expect.stringContaining('Settings > Privacy'),
      expect.objectContaining({ model: 'oc-primary' }),
    );
  });

  test('request timeout aborts the in-flight fetch before failing over (PR review follow-up)', async () => {
    vi.useFakeTimers();
    const signals: any[] = [];
    fetchMock.mockImplementation(
      (_url: any, init: any) =>
        new Promise((resolve, reject) => {
          signals.push(init.signal);
          const body = JSON.parse(init.body);
          init.signal?.addEventListener('abort', () => reject(new Error('The operation was aborted')));
          if (body.model === 'oc-fallback') {
            resolve(jsonResponse(openAiText('Success from oc-fallback')));
          }
          // oc-primary hangs until the timeout aborts it
        }),
    );

    const promise = callLLM('test prompt', {});
    await vi.advanceTimersByTimeAsync(160_000);
    const result = await promise;

    // Timed-out request is aborted (cannot complete/bill in the background),
    // then the chain fails over to the next tier — and no timers are leaked.
    expect(result).toBe('Success from oc-fallback');
    expect(signals[0]?.aborted).toBe(true);
    expect(vi.getTimerCount()).toBe(0);

    vi.useRealTimers();
  });

  test('regional privacy restriction fails over with an actionable hint (Edge Case 2)', async () => {
    vi.useFakeTimers();
    const consoleSpy = vi.spyOn(console, 'log').mockImplementation(() => {});
    fetchMock
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ error: 'model not available in workspace region' }), {
          status: 403,
          statusText: 'Forbidden',
        }),
      )
      .mockResolvedValueOnce(jsonResponse(openAiText('Success from oc-fallback')));

    const promise = callLLM('test prompt', {});
    await vi.advanceTimersByTimeAsync(300);
    const result = await promise;

    // Failover to the fallback model, with an actionable privacy-settings hint
    expect(result).toBe('Success from oc-fallback');
    expect(consoleSpy.mock.calls.flat().join(' ')).toContain('Settings > Privacy');

    consoleSpy.mockRestore();
    vi.useRealTimers();
  });
});

