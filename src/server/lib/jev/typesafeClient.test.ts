import { describe, it, expect, vi } from 'vitest';
import { createTypeSafeClient, defaultTypeSafeClient } from './typesafeClient';

describe('TypeSafeClient Factory (ADR-009)', () => {
  it('initializes with default pinned model, 1500ms timeout, and 1 retry', () => {
    const client = createTypeSafeClient({ apiKey: 'test-key' });
    expect(client.defaultModel).toBe('jev-1.13.0');
    expect(client.timeout).toBe(1500);
    expect(client.retry.maxRetries).toBe(1);
  });

  it('allows overriding model, timeout, and retries', () => {
    const client = createTypeSafeClient({
      apiKey: 'custom-key',
      defaultModel: 'jev-custom',
      timeout: 2500,
      retry: { maxRetries: 3 },
    });
    expect(client.defaultModel).toBe('jev-custom');
    expect(client.timeout).toBe(2500);
    expect(client.retry.maxRetries).toBe(3);
  });

  it('exports a defaultTypeSafeClient singleton', () => {
    expect(defaultTypeSafeClient).toBeDefined();
    expect(defaultTypeSafeClient.defaultModel).toBe('jev-1.13.0');
  });

  it('supports custom fetch injection seam for hermetic testing', async () => {
    const mockFetch = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          model: 'jev-1.13.0',
          answers: {
            ats_keyword_vulnerability: { type: 'noul', noul: 0.2 },
          },
          usage: { input_tokens: 100, output_tokens: 20 },
        }),
        {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }
      )
    );

    const client = createTypeSafeClient({
      apiKey: 'test-key',
      fetch: mockFetch,
    });

    const res = await client.systemOne({
      state: { hello: 'world' },
      questions: {
        ats_keyword_vulnerability: { type: 'noul', instructions: 'Is this vulnerable?' },
      },
    });

    expect(mockFetch).toHaveBeenCalledOnce();
    expect(res.answers?.ats_keyword_vulnerability).toEqual({
      type: 'noul',
      noul: 0.2,
    });
  });
});
