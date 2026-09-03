import { describe, it, expect, vi } from 'vitest';
import { searchWithGoogleGrounding } from './googleSearchClient';

describe('googleSearchClient', () => {
  it('extracts text and structured grounding chunks from LLMResponseResult', async () => {
    const mockCaller = vi.fn().mockResolvedValue({
      text: 'Found 2 positions at Stripe and Netflix.',
      groundingMetadata: {
        groundingChunks: [
          { web: { uri: 'https://stripe.com/jobs/1', title: 'Stripe Engineer' } },
          { web: { uri: 'https://jobs.netflix.com/jobs/2', title: 'Netflix Engineer' } },
        ],
      },
    });

    const result = await searchWithGoogleGrounding('find engineer jobs', {}, mockCaller);

    expect(result.text).toBe('Found 2 positions at Stripe and Netflix.');
    expect(result.chunks).toHaveLength(2);
    expect(result.chunks[0].web?.uri).toBe('https://stripe.com/jobs/1');
    expect(result.rawResponse).toBeDefined();

    expect(mockCaller).toHaveBeenCalledWith(
      'find engineer jobs',
      expect.objectContaining({
        tools: [{ googleSearch: {} }],
        temperature: 0,
      })
    );
  });

  it('handles raw string response format gracefully', async () => {
    const mockCaller = vi.fn().mockResolvedValue('Plain markdown response without structured metadata');

    const result = await searchWithGoogleGrounding('query', {}, mockCaller);

    expect(result.text).toBe('Plain markdown response without structured metadata');
    expect(result.chunks).toEqual([]);
    expect(result.rawResponse).toBeUndefined();
  });

  it('passes custom model, temperature, and systemInstruction options', async () => {
    const mockCaller = vi.fn().mockResolvedValue({ text: 'ok' });

    await searchWithGoogleGrounding(
      'prompt',
      {
        model: 'gemini-1.5-pro',
        temperature: 0.5,
        systemInstruction: 'You are a research analyst',
      },
      mockCaller
    );

    expect(mockCaller).toHaveBeenCalledWith(
      'You are a research analyst\n\nprompt',
      expect.objectContaining({
        primaryModel: 'gemini-1.5-pro',
        temperature: 0.5,
        tools: [{ googleSearch: {} }],
      })
    );
  });

  it('re-throws error when LLM caller fails', async () => {
    const mockCaller = vi.fn().mockRejectedValue(new Error('LLM connection error'));

    await expect(
      searchWithGoogleGrounding('failing query', {}, mockCaller)
    ).rejects.toThrow('LLM connection error');
  });
});
