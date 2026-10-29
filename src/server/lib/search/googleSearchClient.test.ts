import { describe, it, expect, vi, afterEach } from 'vitest';
import { searchWithGoogleGrounding } from './googleSearchClient';

describe('googleSearchClient', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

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
        geminiApiKey: expect.any(String),
        primaryModel: expect.any(String),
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

  it('uses the dedicated grounding key and honors the model override', async () => {
    vi.stubEnv('GEMINI_GROUNDING_API_KEY', 'grounding-key');
    vi.stubEnv('GEMINI_GROUNDING_MODEL', 'grounding-model');
    const mockCaller = vi.fn().mockResolvedValue({ text: 'ok' });

    await searchWithGoogleGrounding('q', { model: 'override-model' }, mockCaller);

    expect(mockCaller).toHaveBeenCalledWith(
      'q',
      expect.objectContaining({
        geminiApiKey: 'grounding-key',
        primaryModel: 'override-model',
      })
    );
  });

  it('does not borrow a retired completion key when the grounding key is absent', async () => {
    vi.stubEnv('GEMINI_GROUNDING_API_KEY', '');
    vi.stubEnv('GEMINI_API_KEY', 'stale-completion-key');
    vi.stubEnv('GOOGLE_API_KEY', 'stale-google-key');
    const mockCaller = vi.fn().mockResolvedValue({ text: 'ok' });

    await searchWithGoogleGrounding('q', {}, mockCaller);

    expect(mockCaller).toHaveBeenCalledWith(
      'q',
      expect.objectContaining({ geminiApiKey: 'mock-grounding-key' })
    );
  });

  it('fails loudly when the grounding key is missing outside test mode', async () => {
    vi.stubEnv('NODE_ENV', 'production');
    vi.stubEnv('GEMINI_GROUNDING_API_KEY', '');
    const mockCaller = vi.fn();

    await expect(searchWithGoogleGrounding('q', {}, mockCaller)).rejects.toThrow(
      /GEMINI_GROUNDING_API_KEY/
    );
    expect(mockCaller).not.toHaveBeenCalled();
  });
});
