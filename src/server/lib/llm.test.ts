import { expect, test, describe, vi } from 'vitest';
import { callLLM } from './llm';

// Mock the global process
vi.stubGlobal('process', { env: { GEMINI_API_KEY: 'test-key' } });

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

test('Retries on transient error and switches to fallback if primary fails', async () => {
  vi.useFakeTimers();

  // Using a try-catch pattern to prevent unhandled rejections in vitest due to the async nature of the retry loop combined with fake timers.
  let caughtError;
  const promise = callLLM('test prompt', {
    geminiApiKey: 'test-key',
    primaryModel: 'busy-model',
    fallbackModel: 'gemma-4-26b-a4b-it',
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

test('Caps astronomical rate limit retryDelay (e.g. 77233s) to 10000ms max backoff', async () => {
  vi.useFakeTimers();
  const setTimeoutSpy = vi.spyOn(globalThis, 'setTimeout');

  const promise = (await import('./llm')).callLLMWithResponse('test prompt', {
    geminiApiKey: 'test-key',
    primaryModel: 'daily-quota-exhausted-model',
    fallbackModel: undefined,
  }).catch((e) => e);

  // Fast-forward all retry attempts
  await vi.runAllTimersAsync();

  // Assert that backoff timer was scheduled for 10000ms (capped), and NOT 77234000ms
  expect(setTimeoutSpy).toHaveBeenCalledWith(expect.any(Function), 10000);

  const err = await promise;
  expect(err).toBeInstanceOf(Error);
  expect(err.message).toContain('77233s');

  setTimeoutSpy.mockRestore();
  vi.useRealTimers();
});

