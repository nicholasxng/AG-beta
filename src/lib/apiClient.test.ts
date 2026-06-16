import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { fetchModelsApi, startWorkflowStreamingApi, resumeWorkflowStreamingApi } from './apiClient';

describe('apiClient', () => {
  beforeEach(() => {
    vi.stubGlobal('fetch', vi.fn());
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('fetchModelsApi returns data on success', async () => {
    const mockData = { models: ['a', 'b'] };
    vi.mocked(fetch).mockResolvedValueOnce({
      ok: true,
      json: async () => mockData
    } as any);

    const data = await fetchModelsApi();
    expect(data).toEqual(mockData);
    expect(fetch).toHaveBeenCalledWith('/api/models');
  });

  it('fetchModelsApi throws on failure', async () => {
    vi.mocked(fetch).mockResolvedValueOnce({
      ok: false,
    } as any);

    await expect(fetchModelsApi()).rejects.toThrow('Failed to fetch models');
  });

  describe('readSSEStream', () => {
    function createMockReader(chunks: string[]) {
      let index = 0;
      return {
        read: vi.fn().mockImplementation(() => {
          if (index >= chunks.length) {
            return Promise.resolve({ done: true, value: undefined });
          }
          const text = chunks[index++];
          return Promise.resolve({ done: false, value: new TextEncoder().encode(text) });
        })
      };
    }

    it('parses SSE chunks correctly', async () => {
      const mockReader = createMockReader([
        'data: {"type":"chunk","text":"Hello"}\n\ndata: {"type":"chunk","text":" World"}\n\n',
        'data: {"type":"done","result":{"success":true}}\n\n'
      ]);

      vi.mocked(fetch).mockResolvedValueOnce({
        body: { getReader: () => mockReader }
      } as any);

      const onChunk = vi.fn();
      const abortController = new AbortController();
      
      const result = await startWorkflowStreamingApi({ background: 'test' }, abortController.signal, onChunk);

      expect(onChunk).toHaveBeenCalledTimes(2);
      expect(onChunk).toHaveBeenNthCalledWith(1, 'Hello');
      expect(onChunk).toHaveBeenNthCalledWith(2, ' World');
      expect(result).toEqual({ success: true });
    });

    it('handles fragmented JSON across chunks', async () => {
      // Sometimes SSE streams fragment the JSON string
      const mockReader = createMockReader([
        'data: {"type":"chu',
        'nk","text":"Partial"}\n\n',
        'data: {"type":"done","result":"ok"}\n\n'
      ]);

      vi.mocked(fetch).mockResolvedValueOnce({
        body: { getReader: () => mockReader }
      } as any);

      const onChunk = vi.fn();
      const abortController = new AbortController();
      
      const result = await startWorkflowStreamingApi({}, abortController.signal, onChunk);

      expect(onChunk).toHaveBeenCalledTimes(1);
      expect(onChunk).toHaveBeenCalledWith('Partial');
      expect(result).toEqual("ok");
    });

    it('throws on server error event', async () => {
      const mockReader = createMockReader([
        'data: {"type":"error","error":"Server crashed"}\n\n'
      ]);

      vi.mocked(fetch).mockResolvedValueOnce({
        body: { getReader: () => mockReader }
      } as any);

      const onChunk = vi.fn();
      const abortController = new AbortController();
      
      await expect(startWorkflowStreamingApi({}, abortController.signal, onChunk))
        .rejects.toThrow('Server crashed');
    });
  });
});
