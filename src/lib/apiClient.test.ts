
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
  fetchModelsApi,
  fetchJobsApi,
  readGoogleDocApi,
  createGoogleDocApi,
  resumeWorkflowJsonApi,
  uploadResumeApi,
  syncLangGraphProfileApi,
  startWorkflowStreamingApi,
  resumeWorkflowStreamingApi,
  initOnboardingThreadApi,
  replaceResumeApi,
  fetchChatHistoryApi,
  postChatMessageApi,
  startChatStreamApi
} from './apiClient';

describe('apiClient', () => {
  let originalFetch: typeof fetch;
  beforeEach(() => {
    vi.clearAllMocks();
    originalFetch = global.fetch;
  });

  afterEach(() => {
    global.fetch = originalFetch;
  });

  // Tests: apiClient "initOnboardingThreadApi" method
  describe('initOnboardingThreadApi', () => {
    it('throws error if response has error', async () => {
      global.fetch = vi.fn().mockResolvedValue({
        ok: true,
        json: () => Promise.resolve({ error: 'Init failed' })
      });
      await expect(initOnboardingThreadApi('intent-1')).rejects.toThrow('Init failed');
    });

    it('returns data if successful', async () => {
      global.fetch = vi.fn().mockResolvedValue({
        ok: true,
        json: () => Promise.resolve({ thread_id: 'thread-1' })
      });
      const result = await initOnboardingThreadApi('intent-1');
      expect(result).toEqual({ thread_id: 'thread-1' });
      expect(global.fetch).toHaveBeenCalledWith('/api/onboarding/init', expect.any(Object));
    });
  });

  // Tests: apiClient "replaceResumeApi" method
  describe('replaceResumeApi', () => {
    it('throws error if response has error', async () => {
      global.fetch = vi.fn().mockResolvedValue({
        ok: true,
        json: () => Promise.resolve({ error: 'Replace failed' })
      });
      await expect(replaceResumeApi('thread-1', 'url-1', 'mime-1')).rejects.toThrow('Replace failed');
    });

    it('returns data if successful', async () => {
      global.fetch = vi.fn().mockResolvedValue({
        ok: true,
        json: () => Promise.resolve({ profile: {} })
      });
      const result = await replaceResumeApi('thread-1', 'url-1', 'mime-1');
      expect(result).toEqual({ profile: {} });
      expect(global.fetch).toHaveBeenCalledWith('/api/onboarding/replace-resume', expect.any(Object));
    });
  });

  describe('syncLangGraphProfileApi', () => {
    it('throws error if response is not ok (has error)', async () => {
      global.fetch = vi.fn().mockResolvedValue({
        ok: true,
        json: () => Promise.resolve({ error: 'Sync failed' })
      });
      await expect(syncLangGraphProfileApi('thread-1', {})).rejects.toThrow('Sync failed');
    });

    it('returns data if successful', async () => {
      global.fetch = vi.fn().mockResolvedValue({
        ok: true,
        json: () => Promise.resolve({ success: true })
      });
      const result = await syncLangGraphProfileApi('thread-1', {});
      expect(result).toEqual({ success: true });
      expect(global.fetch).toHaveBeenCalledWith('/api/onboarding/profile-sync/thread-1', expect.any(Object));
    });
  });

  describe('uploadResumeApi', () => {
    it('throws error if response has error', async () => {
      global.fetch = vi.fn().mockResolvedValue({
        ok: true,
        json: () => Promise.resolve({ error: 'Upload failed' })
      });
      await expect(uploadResumeApi('http://mock', 'application/pdf')).rejects.toThrow('Upload failed');
    });

    it('returns data on success', async () => {
      global.fetch = vi.fn().mockResolvedValue({
        ok: true,
        json: () => Promise.resolve({ thread_id: 'thread-1', profile: {} })
      });
      const result = await uploadResumeApi('http://mock', 'application/pdf');
      expect(result).toEqual({ thread_id: 'thread-1', profile: {} });
    });
  });

  describe('resumeWorkflowJsonApi', () => {
    it('throws error if response has error', async () => {
      global.fetch = vi.fn().mockResolvedValue({
        ok: true,
        json: () => Promise.resolve({ error: 'Resume failed' })
      });
      await expect(resumeWorkflowJsonApi({})).rejects.toThrow('Resume failed');
    });

    it('returns data on success', async () => {
      global.fetch = vi.fn().mockResolvedValue({
        ok: true,
        json: () => Promise.resolve({ result: 'ok' })
      });
      const result = await resumeWorkflowJsonApi({});
      expect(result).toEqual({ result: 'ok' });
    });
  });

  describe('readGoogleDocApi', () => {
    it('throws error if response has error', async () => {
      global.fetch = vi.fn().mockResolvedValue({
        ok: true,
        json: () => Promise.resolve({ error: 'Read failed' })
      });
      await expect(readGoogleDocApi('doc-1', 'token')).rejects.toThrow('Read failed');
    });

    it('returns data on success', async () => {
      global.fetch = vi.fn().mockResolvedValue({
        ok: true,
        json: () => Promise.resolve({ text: 'doc content' })
      });
      const result = await readGoogleDocApi('doc-1', 'token');
      expect(result).toEqual({ text: 'doc content' });
    });
  });

  describe('createGoogleDocApi', () => {
    it('throws error if response has error', async () => {
      global.fetch = vi.fn().mockResolvedValue({
        ok: true,
        json: () => Promise.resolve({ error: 'Create failed' })
      });
      await expect(createGoogleDocApi('title', 'content', 'token')).rejects.toThrow('Create failed');
    });

    it('returns data on success', async () => {
      global.fetch = vi.fn().mockResolvedValue({
        ok: true,
        json: () => Promise.resolve({ documentId: 'doc-1' })
      });
      const result = await createGoogleDocApi('title', 'content', 'token');
      expect(result).toEqual({ documentId: 'doc-1' });
    });
  });

  describe('fetchJobsApi', () => {
    it('throws error if response has error', async () => {
      global.fetch = vi.fn().mockResolvedValue({
        ok: true,
        json: () => Promise.resolve({ error: 'Fetch failed' })
      });
      await expect(fetchJobsApi('sheet-1', 'token')).rejects.toThrow('Fetch failed');
    });

    it('returns data on success', async () => {
      global.fetch = vi.fn().mockResolvedValue({
        ok: true,
        json: () => Promise.resolve({ jobs: [] })
      });
      const result = await fetchJobsApi('sheet-1', 'token');
      expect(result).toEqual({ jobs: [] });
    });
  });

  describe('fetchModelsApi', () => {
    it('throws error if response is not ok', async () => {
      global.fetch = vi.fn().mockResolvedValue({
        ok: false,
      });
      await expect(fetchModelsApi()).rejects.toThrow('Failed to fetch models');
    });

    it('returns data on success', async () => {
      global.fetch = vi.fn().mockResolvedValue({
        ok: true,
        json: () => Promise.resolve({ models: [] })
      });
      const result = await fetchModelsApi();
      expect(result).toEqual({ models: [] });
    });
  });

  // Tests: apiClient "fetchChatHistoryApi" method
  describe('fetchChatHistoryApi', () => {
    it('throws error if response has error', async () => {
      global.fetch = vi.fn().mockResolvedValue({
        ok: true,
        json: () => Promise.resolve({ error: 'Fetch history failed' })
      });
      await expect(fetchChatHistoryApi('thread-1')).rejects.toThrow('Fetch history failed');
    });

    it('returns data on success', async () => {
      global.fetch = vi.fn().mockResolvedValue({
        ok: true,
        json: () => Promise.resolve({ messages: [] })
      });
      const result = await fetchChatHistoryApi('thread-1');
      expect(result).toEqual({ messages: [] });
      expect(global.fetch).toHaveBeenCalledWith('/api/onboarding/history/thread-1');
    });
  });

  // Tests: apiClient "postChatMessageApi" method
  describe('postChatMessageApi', () => {
    it('throws error if threadId is null', async () => {
      await expect(postChatMessageApi(null, 'message')).rejects.toThrow('No threadId provided');
    });

    it('throws error if response is not ok', async () => {
      global.fetch = vi.fn().mockResolvedValue({
        ok: false,
      });
      await expect(postChatMessageApi('thread-1', 'message')).rejects.toThrow('Failed to send message to graph');
    });

    it('returns response object on success', async () => {
      const mockResponse = { ok: true, json: () => Promise.resolve({}) };
      global.fetch = vi.fn().mockResolvedValue(mockResponse);
      const result = await postChatMessageApi('thread-1', 'message');
      expect(result).toBe(mockResponse);
      expect(global.fetch).toHaveBeenCalledWith('/api/onboarding/message/thread-1', expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({ message: 'message' })
      }));
    });
  });

  // Tests: apiClient "startChatStreamApi" method
  describe('startChatStreamApi', () => {
    it('throws error if threadId is null', () => {
      expect(() => startChatStreamApi(null, vi.fn(), vi.fn())).toThrow('No threadId provided');
    });

    it('initializes EventSource and attaches handlers', () => {
      class MockEventSource {
        url: string;
        onmessage: any;
        onerror: any;
        constructor(url: string) {
          this.url = url;
        }
      }
      vi.stubGlobal('EventSource', MockEventSource);

      const onMessage = vi.fn();
      const onError = vi.fn();
      const eventSource: any = startChatStreamApi('thread-1', onMessage, onError);

      expect(eventSource.url).toBe('/api/onboarding/stream/thread-1');
      expect(eventSource.onmessage).toBe(onMessage);
      expect(eventSource.onerror).toBe(onError);

      vi.unstubAllGlobals();
    });
  });

  describe('SSE stream functions', () => {
    it('handles fragmented JSON across chunks', async () => {
      const mockStream = new ReadableStream({
        start(controller) {
          controller.enqueue(new TextEncoder().encode('data: {"type":"chunk","te'));
          controller.enqueue(new TextEncoder().encode('xt":"Hel'));
          controller.enqueue(new TextEncoder().encode('lo"}\n\n'));
          controller.enqueue(new TextEncoder().encode('data: {"type":"done","result":"ok"}\n\n'));
          controller.close();
        }
      });
      global.fetch = vi.fn().mockResolvedValue({
        ok: true,
        body: mockStream
      });

      const onChunk = vi.fn();
      const controller = new AbortController();
      const result = await startWorkflowStreamingApi({}, controller.signal, onChunk);

      expect(result).toBe('ok');
      expect(onChunk).toHaveBeenCalledWith('Hello');
    });

    it('startWorkflowStreamingApi processes chunks correctly', async () => {
      const mockStream = new ReadableStream({
        start(controller) {
          controller.enqueue(new TextEncoder().encode('data: {"type":"chunk","text":"Hello"}\n\n'));
          controller.enqueue(new TextEncoder().encode('data: {"type":"done","result":"ok"}\n\n'));
          controller.close();
        }
      });
      global.fetch = vi.fn().mockResolvedValue({
        ok: true,
        body: mockStream
      });

      const onChunk = vi.fn();
      const controller = new AbortController();
      const result = await startWorkflowStreamingApi({}, controller.signal, onChunk);
      
      expect(result).toBe('ok');
      expect(onChunk).toHaveBeenCalledWith('Hello');
    });

    it('resumeWorkflowStreamingApi processes chunks and errors correctly', async () => {
      const mockStream = new ReadableStream({
        start(controller) {
          controller.enqueue(new TextEncoder().encode('data: {"type":"chunk","text":"Resume"}\n\n'));
          controller.enqueue(new TextEncoder().encode('data: {"type":"error","error":"Stream Failed"}\n\n'));
          controller.close();
        }
      });
      global.fetch = vi.fn().mockResolvedValue({
        ok: true,
        body: mockStream
      });

      const onChunk = vi.fn();
      await expect(resumeWorkflowStreamingApi({}, onChunk)).rejects.toThrow('Stream Failed');
      expect(onChunk).toHaveBeenCalledWith('Resume');
    });
  });

});