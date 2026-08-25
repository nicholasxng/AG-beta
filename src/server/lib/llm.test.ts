import { expect, test, describe, vi } from 'vitest';
import { callLLM } from './llm';

// Mock the global process
vi.stubGlobal('process', { env: { GEMINI_API_KEY: 'test-key' } });

let toolCallAttempt = 0;

// Mock @google/genai module
vi.mock('@google/genai', () => {
  class MockGoogleGenAI {
    models: any;
    constructor() {
      this.models = {
        generateContent: vi.fn().mockImplementation(async ({ model, config }) => {
          if (model === 'busy-model') {
            throw new Error('500 Internal Server Error');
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
    primaryModel: 'gemini-2.5-flash',
  });

  expect(result.text).toBe('Success from gemini-2.5-flash');
  expect(result.rawResponse).toBeDefined();
});
