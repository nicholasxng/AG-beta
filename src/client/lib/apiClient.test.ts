import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
  uploadResumeApi,
  fetchModelsApi,
  syncLangGraphProfileApi,
  fetchChatHistoryApi,
  replaceResumeApi,
  postChatMessageApi,
  fetchTrackedJobsApi,
  resumeWorkflowStreamingApi,
  startChatStreamApi,
  resumeWorkflowJsonApi,
  startWorkflowStreamingApi,
  fetchOnboardingStateApi,
  triggerJobDiscoveryApi,
  archiveTrackedJobApi,
  initOnboardingThreadApi,
  updateTrackedJobApi,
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
        json: () => Promise.resolve({ error: 'Init failed' }),
      });
      await expect(initOnboardingThreadApi('intent-1')).rejects.toThrow('Init failed');
    });

    it('returns data if successful', async () => {
      global.fetch = vi.fn().mockResolvedValue({
        ok: true,
        json: () => Promise.resolve({ thread_id: 'thread-1' }),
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
        json: () => Promise.resolve({ error: 'Replace failed' }),
      });
      await expect(replaceResumeApi('thread-1', 'url-1', 'mime-1')).rejects.toThrow('Replace failed');
    });

    it('returns data if successful', async () => {
      global.fetch = vi.fn().mockResolvedValue({
        ok: true,
        json: () => Promise.resolve({ profile: {} }),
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
        json: () => Promise.resolve({ error: 'Sync failed' }),
      });
      await expect(syncLangGraphProfileApi('thread-1', {})).rejects.toThrow('Sync failed');
    });

    it('returns data if successful', async () => {
      global.fetch = vi.fn().mockResolvedValue({
        ok: true,
        json: () => Promise.resolve({ success: true }),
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
        json: () => Promise.resolve({ error: 'Upload failed' }),
      });
      await expect(uploadResumeApi('http://mock', 'application/pdf')).rejects.toThrow('Upload failed');
    });

    it('returns data on success', async () => {
      global.fetch = vi.fn().mockResolvedValue({
        ok: true,
        json: () => Promise.resolve({ thread_id: 'thread-1', profile: {} }),
      });
      const result = await uploadResumeApi('http://mock', 'application/pdf');
      expect(result).toEqual({ thread_id: 'thread-1', profile: {} });
    });
  });

  describe('resumeWorkflowJsonApi', () => {
    it('throws error if response has error', async () => {
      global.fetch = vi.fn().mockResolvedValue({
        ok: true,
        json: () => Promise.resolve({ error: 'Resume failed' }),
      });
      await expect(resumeWorkflowJsonApi({})).rejects.toThrow('Resume failed');
    });

    it('returns data on success', async () => {
      global.fetch = vi.fn().mockResolvedValue({
        ok: true,
        json: () => Promise.resolve({ result: 'ok' }),
      });
      const result = await resumeWorkflowJsonApi({});
      expect(result).toEqual({ result: 'ok' });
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
        json: () => Promise.resolve({ models: [] }),
      });
      const result = await fetchModelsApi();
      expect(result).toEqual({ models: [] });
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
        },
      });
      global.fetch = vi.fn().mockResolvedValue({
        ok: true,
        body: mockStream,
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
        },
      });
      global.fetch = vi.fn().mockResolvedValue({
        ok: true,
        body: mockStream,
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
        },
      });
      global.fetch = vi.fn().mockResolvedValue({
        ok: true,
        body: mockStream,
      });

      const onChunk = vi.fn();
      await expect(resumeWorkflowStreamingApi({}, onChunk)).rejects.toThrow('Stream Failed');
      expect(onChunk).toHaveBeenCalledWith('Resume');
    });

  // Tests: apiClient "fetchTrackedJobsApi" method
  describe('fetchTrackedJobsApi', () => {
    it('appends stage and includeArchived params to query string', async () => {
      global.fetch = vi.fn().mockResolvedValue({
        ok: true,
        json: () => Promise.resolve({ jobs: [], total: 0 }),
      });
      await fetchTrackedJobsApi({ stage: 'screening', includeArchived: true });
      expect(global.fetch).toHaveBeenCalledWith('/api/jobs?stage=screening&includeArchived=true', expect.any(Object));
    });

    it('throws error if response is not ok', async () => {
      global.fetch = vi.fn().mockResolvedValue({
        ok: false,
        json: () => Promise.resolve({ error: 'Failed to fetch jobs' }),
      });
      await expect(fetchTrackedJobsApi()).rejects.toThrow('Failed to fetch jobs');
    });

    it('returns data on success', async () => {
      global.fetch = vi.fn().mockResolvedValue({
        ok: true,
        json: () => Promise.resolve({ jobs: [{ id: '1' }], total: 1 }),
      });
      const result = await fetchTrackedJobsApi();
      expect(result).toEqual({ jobs: [{ id: '1' }], total: 1 });
    });
  });

  // Tests: apiClient "updateTrackedJobApi" method
  describe('updateTrackedJobApi', () => {
    it('throws error if response is not ok', async () => {
      global.fetch = vi.fn().mockResolvedValue({
        ok: false,
        json: () => Promise.resolve({ error: 'Failed to update job' }),
      });
      await expect(updateTrackedJobApi('hash1', { stage: 'offer' })).rejects.toThrow('Failed to update job');
    });

    it('returns data on success', async () => {
      global.fetch = vi.fn().mockResolvedValue({
        ok: true,
        json: () => Promise.resolve({ id: '1', stage: 'offer' }),
      });
      const result = await updateTrackedJobApi('hash1', { stage: 'offer' } as any);
      expect(result).toEqual({ id: '1', stage: 'offer' });
    });
  });

  // Tests: apiClient "archiveTrackedJobApi" method
  describe('archiveTrackedJobApi', () => {
    it('throws error if response is not ok', async () => {
      global.fetch = vi.fn().mockResolvedValue({
        ok: false,
        json: () => Promise.resolve({ error: 'Failed to archive job' }),
      });
      await expect(archiveTrackedJobApi('hash1')).rejects.toThrow('Failed to archive job');
    });

    it('returns data on success', async () => {
      global.fetch = vi.fn().mockResolvedValue({
        ok: true,
        json: () => Promise.resolve({ success: true, identityHash: 'hash1', memoryUpdated: true }),
      });
      const result = await archiveTrackedJobApi('hash1', { reasonChips: [], updateMemory: false, permanentDelete: false, note: 'ghosted' });
      expect(result).toEqual({ success: true, identityHash: 'hash1', memoryUpdated: true });
    });
  });

  // Tests: apiClient "triggerJobDiscoveryApi" method
  describe('triggerJobDiscoveryApi', () => {
    it('throws error if response is not ok', async () => {
      global.fetch = vi.fn().mockResolvedValue({
        ok: false,
        json: () => Promise.resolve({ error: 'Failed to trigger job discovery' }),
      });
      await expect(triggerJobDiscoveryApi()).rejects.toThrow('Failed to trigger job discovery');
    });

    it('returns data on success', async () => {
      global.fetch = vi.fn().mockResolvedValue({
        ok: true,
        json: () => Promise.resolve({ success: true, executionRecord: {} }),
      });
      const result = await triggerJobDiscoveryApi({ forceRun: false });
      expect(result).toEqual({ success: true, executionRecord: {} });
      expect(global.fetch).toHaveBeenCalledWith('/api/jobs/discover', expect.objectContaining({ body: JSON.stringify({ forceRun: false }) }));
    });
  });

  // Tests: apiClient "fetchChatHistoryApi" method
  describe('fetchChatHistoryApi', () => {
    it('throws error if response has error', async () => {
      global.fetch = vi.fn().mockResolvedValue({
        ok: true,
        json: () => Promise.resolve({ error: 'History failed' }),
      });
      await expect(fetchChatHistoryApi('thread-1')).rejects.toThrow('History failed');
    });

    it('returns data on success', async () => {
      global.fetch = vi.fn().mockResolvedValue({
        ok: true,
        json: () => Promise.resolve({ messages: [] }),
      });
      const result = await fetchChatHistoryApi('thread-1');
      expect(result).toEqual({ messages: [] });
    });
  });

  // Tests: apiClient "postChatMessageApi" method
  describe('postChatMessageApi', () => {
    it('throws error if threadId is missing', async () => {
      await expect(postChatMessageApi(null, 'hello')).rejects.toThrow('No threadId provided');
    });

    it('throws error if response is not ok', async () => {
      global.fetch = vi.fn().mockResolvedValue({
        ok: false,
      });
      await expect(postChatMessageApi('thread-1', 'hello')).rejects.toThrow('Failed to send message to graph');
    });

    it('returns response on success', async () => {
      const mockRes = { ok: true };
      global.fetch = vi.fn().mockResolvedValue(mockRes);
      const result = await postChatMessageApi('thread-1', 'hello', { jobId: 'job-1' } as any);
      expect(result).toBe(mockRes);
      expect(global.fetch).toHaveBeenCalledWith('/api/onboarding/message/thread-1', expect.objectContaining({
        body: JSON.stringify({ message: 'hello', jobContext: { jobId: 'job-1' } })
      }));
    });
  });

  // Tests: apiClient "startChatStreamApi" method
  describe('startChatStreamApi', () => {
    it('throws error if threadId is missing', async () => {
      await expect(startChatStreamApi(null)).rejects.toThrow('No threadId provided');
    });

    it('throws error if response is not ok', async () => {
      global.fetch = vi.fn().mockResolvedValue({
        ok: false,
        status: 500,
      });
      await expect(startChatStreamApi('thread-1')).rejects.toThrow('Stream request failed with status 500');
    });

    it('processes chunks correctly', async () => {
      const mockStream = new ReadableStream({
        start(controller) {
          controller.enqueue(new TextEncoder().encode('data: {"type":"chunk","text":"Streaming"}\n\n'));
          controller.enqueue(new TextEncoder().encode('data: {"type":"done","result":"finished"}\n\n'));
          controller.close();
        },
      });
      global.fetch = vi.fn().mockResolvedValue({
        ok: true,
        body: mockStream,
      });

      const onChunk = vi.fn();
      const result = await startChatStreamApi('thread-1', undefined, onChunk);

      expect(result).toBe('finished');
      expect(onChunk).toHaveBeenCalledWith('Streaming');
    });
  });

  // Tests: apiClient "fetchOnboardingStateApi" method
  describe('fetchOnboardingStateApi', () => {
    it('throws error if response has error', async () => {
      global.fetch = vi.fn().mockResolvedValue({
        ok: true,
        json: () => Promise.resolve({ error: 'State failed' }),
      });
      await expect(fetchOnboardingStateApi()).rejects.toThrow('State failed');
    });

    it('returns data on success', async () => {
      global.fetch = vi.fn().mockResolvedValue({
        ok: true,
        json: () => Promise.resolve({ state: 'active' }),
      });
      const result = await fetchOnboardingStateApi();
      expect(result).toEqual({ state: 'active' });
    });
  });
});

});
