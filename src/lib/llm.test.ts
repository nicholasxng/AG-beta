import { expect, test, describe, vi } from 'vitest';
import { callLLM } from './llm';

// Mock the global process
vi.stubGlobal('process', { env: { GEMINI_API_KEY: 'test-key' } });

// Mock @google/genai module
vi.mock('@google/genai', () => {
  class MockGoogleGenAI {
    models: any;
    constructor() {
      this.models = {
        generateContent: vi.fn().mockImplementation(async ({ model }) => {
          if (model === 'busy-model') {
            throw new Error('503 Service Unavailable');
          }
          return { text: `Success from ${model}` };
        }),
        generateContentStream: vi.fn().mockImplementation(async function* ({ model }) {
          if (model === 'busy-model') {
            throw new Error('503 Service Unavailable');
          }
          yield { text: `Stream chunk 1 from ${model}` };
          yield { text: `Stream chunk 2 from ${model}` };
        })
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
      useFallback: false
    });
    expect(result).toBe('Success from gemma-4-31b-it');
  });

  test('Fallback model is used when useFallback is true', async () => {
    const result = await callLLM('test prompt', {
      geminiApiKey: 'test-key',
      primaryModel: 'gemma-4-31b-it',
      fallbackModel: 'gemma-4-26b-a4b-it',
      useFallback: true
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
      }
    });
    
    expect(result).toContain('Stream chunk 1 from gemma-4-26b-a4b-it');
    expect(result).toContain('Stream chunk 2 from gemma-4-26b-a4b-it');
    expect(chunks.length).toBe(2);
    expect(chunks[0]).toBe('Stream chunk 1 from gemma-4-26b-a4b-it');
  });
});
