import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
  uploadResumeApi,
  fetchModelsApi,
  syncLangGraphProfileApi,
  fetchChatHistoryApi,
  replaceResumeApi,
  postChatMessageApi,
  fetchTrackedJobsApi,
  startChatStreamApi,
  fetchOnboardingStateApi,
  triggerJobDiscoveryApi,
  archiveTrackedJobApi,
  initOnboardingThreadApi,
  updateTrackedJobApi,
  toggleJobPunchlistApi,
  resimulateTrackedJobApi,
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
      await expect(replaceResumeApi('thread-1', { resumeId: 'rid-12345', fileName: 'resume.pdf', resumeStorageUrl: 'url-1', mimeType: 'application/pdf' })).rejects.toThrow('Replace failed');
    });

    it('returns data if successful', async () => {
      global.fetch = vi.fn().mockResolvedValue({
        ok: true,
        json: () => Promise.resolve({ profile: {} }),
      });
      const result = await replaceResumeApi('thread-1', { resumeId: 'rid-12345', fileName: 'resume.pdf', resumeStorageUrl: 'url-1', mimeType: 'application/pdf' });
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
      await expect(uploadResumeApi({ resumeId: 'rid-12345', fileName: 'resume.pdf', resumeStorageUrl: 'http://mock', mimeType: 'application/pdf' })).rejects.toThrow('Upload failed');
    });

    it('returns data on success', async () => {
      global.fetch = vi.fn().mockResolvedValue({
        ok: true,
        json: () => Promise.resolve({ thread_id: 'thread-1', profile: {} }),
      });
      const result = await uploadResumeApi({ resumeId: 'rid-12345', fileName: 'resume.pdf', resumeStorageUrl: 'http://mock', mimeType: 'application/pdf' });
      expect(result).toEqual({ thread_id: 'thread-1', profile: {} });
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

  describe('Phase 7 US5: fetchTrackedJobsApi query params (T034 / AGY-272)', () => {
    it('passes includeMismatches and verdict parameters in URL query string', async () => {
      global.fetch = vi.fn().mockResolvedValue({
        ok: true,
        json: () => Promise.resolve({ jobs: [], total: 0 }),
      });

      await fetchTrackedJobsApi({
        includeMismatches: false,
        verdict: 'direct_match',
      });

      expect(global.fetch).toHaveBeenCalledWith(
        '/api/jobs?includeMismatches=false&verdict=direct_match',
        expect.any(Object),
      );
    });

    it('omits verdict when set to all', async () => {
      global.fetch = vi.fn().mockResolvedValue({
        ok: true,
        json: () => Promise.resolve({ jobs: [], total: 0 }),
      });

      await fetchTrackedJobsApi({
        includeMismatches: true,
        verdict: 'all',
      });

      expect(global.fetch).toHaveBeenCalledWith(
        '/api/jobs?includeMismatches=true',
        expect.any(Object),
      );
    });
  });

  describe('Phase 7 US5: toggleJobPunchlistApi (T034 / AGY-272)', () => {
    it('throws error when response fails', async () => {
      global.fetch = vi.fn().mockResolvedValue({
        ok: false,
        json: () => Promise.resolve({ error: 'Cannot toggle mismatch' }),
      });

      await expect(toggleJobPunchlistApi('job-1', 'punch-1', true)).rejects.toThrow(
        'Cannot toggle mismatch',
      );
    });

    it('sends PATCH request and returns updated simulationProgress', async () => {
      const mockResponse = {
        identityHash: 'job-1',
        simulationProgress: {
          completedPunchlistIds: ['punch-1'],
          updatedAt: '2026-10-18T10:00:00.000Z',
        },
      };

      global.fetch = vi.fn().mockResolvedValue({
        ok: true,
        json: () => Promise.resolve(mockResponse),
      });

      const result = await toggleJobPunchlistApi('job-1', 'punch-1', true);
      expect(result).toEqual(mockResponse);
      expect(global.fetch).toHaveBeenCalledWith(
        '/api/jobs/job-1/punchlist',
        expect.objectContaining({
          method: 'PATCH',
          body: JSON.stringify({ punchlistId: 'punch-1', completed: true }),
        }),
      );
    });
  });

  describe('Phase 7 US5: resimulateTrackedJobApi (T034 / AGY-272)', () => {
    it('throws error when response fails', async () => {
      global.fetch = vi.fn().mockResolvedValue({
        ok: false,
        json: () => Promise.resolve({ error: 'Job not found' }),
      });

      await expect(resimulateTrackedJobApi('job-missing')).rejects.toThrow('Job not found');
    });

    it('sends POST request and returns updated simulation', async () => {
      const mockResponse = {
        identityHash: 'job-1',
        simulation: {
          jobId: 'job-1',
          verdict: 'direct_match',
          substantiveScore: 90,
        },
        simulationProgress: {
          completedPunchlistIds: [],
          updatedAt: '2026-10-18T10:00:00.000Z',
        },
      };

      global.fetch = vi.fn().mockResolvedValue({
        ok: true,
        json: () => Promise.resolve(mockResponse),
      });

      const result = await resimulateTrackedJobApi('job-1');
      expect(result).toEqual(mockResponse);
      expect(global.fetch).toHaveBeenCalledWith(
        '/api/jobs/job-1/resimulate',
        expect.objectContaining({
          method: 'POST',
        }),
      );
    });
  });
});
