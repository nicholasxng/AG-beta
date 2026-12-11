import { describe, it, expect, vi, beforeEach } from 'vitest';
import { MemoryService } from './memoryService';
import logger from '../lib/logger';

vi.mock('../lib/logger');

const originalEnv = process.env;

describe('MemoryService', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    process.env = { ...originalEnv, MEM0_ATLAS_API_KEY: 'test-token' };

    // Mock global fetch
    global.fetch = vi.fn();
  });

  describe('search()', () => {
    it('should return context on successful search', async () => {
      vi.mocked(fetch).mockResolvedValueOnce({
        ok: true,
        json: async () => [{ memory: 'User prefers dark mode' }],
      } as any);

      const result = await MemoryService.search('thread-123', 'dark mode');
      expect(result).toBe('User prefers dark mode');

      expect(fetch).toHaveBeenCalledWith(
        'https://api.mem0.ai/v1/memories/search/',
        expect.objectContaining({
          method: 'POST',
          headers: expect.objectContaining({
            Authorization: 'Token test-token',
          }),
        }),
      );
    });

    it('should return empty string on empty array response', async () => {
      vi.mocked(fetch).mockResolvedValueOnce({
        ok: true,
        json: async () => [],
      } as any);

      const result = await MemoryService.search('thread-123', 'dark mode');
      expect(result).toBe('');

      expect(fetch).toHaveBeenCalledWith(
        'https://api.mem0.ai/v1/memories/search/',
        expect.objectContaining({
          method: 'POST',
        }),
      );
    });

    it('should fail open (return "") on 1500ms timeout', async () => {
      vi.useFakeTimers();

      // A fetch that rejects when aborted
      vi.mocked(fetch).mockImplementationOnce((_url, options: any) => {
        return new Promise((_resolve, reject) => {
          if (options?.signal) {
            options.signal.addEventListener('abort', () => {
              reject({ name: 'AbortError' });
            });
          }
        });
      });

      const searchPromise = MemoryService.search('thread-123', 'dark mode');

      // Fast forward past 1500ms
      await vi.advanceTimersByTimeAsync(1600);

      const result = await searchPromise;
      expect(result).toBe('');

      // Verify logger was called
      expect(logger.warn).toHaveBeenCalledWith(
        expect.stringContaining('[MemoryService] Search timed out'),
        expect.any(Object),
      );

      vi.useRealTimers();
    });

    it('should fail open on API error', async () => {
      vi.mocked(fetch).mockResolvedValueOnce({
        ok: false,
        status: 500,
      } as any);

      const result = await MemoryService.search('thread-123', 'dark mode');
      expect(result).toBe('');
      expect(logger.error).toHaveBeenCalled();
    });
  });

  describe('add()', () => {
    it('should add memory successfully', async () => {
      vi.mocked(fetch).mockResolvedValueOnce({
        ok: true,
        json: async () => ({ success: true }),
      } as any);

      await MemoryService.add('thread-123', [{ role: 'user', content: 'User likes Vue.js' }]);

      expect(fetch).toHaveBeenCalledWith(
        'https://api.mem0.ai/v1/memories/',
        expect.objectContaining({
          method: 'POST',
          body: expect.stringContaining('User likes Vue.js'),
        }),
      );
    });

    it('should retry on HTTP 429 with exponential backoff', async () => {
      vi.useFakeTimers();

      // Fail twice with 429, succeed on third try
      vi.mocked(fetch)
        .mockResolvedValueOnce({ ok: false, status: 429 } as any)
        .mockResolvedValueOnce({ ok: false, status: 429 } as any)
        .mockResolvedValueOnce({ ok: true, json: async () => ({ success: true }) } as any);

      const addPromise = MemoryService.add('thread-123', [{ role: 'user', content: 'User likes React' }], undefined, 3);

      // advance timers for the delays (e.g. 1000ms, 2000ms)
      await vi.advanceTimersByTimeAsync(1000); // after 1st retry
      await vi.advanceTimersByTimeAsync(2000); // after 2nd retry

      await addPromise;

      expect(fetch).toHaveBeenCalledTimes(3);
      expect(logger.warn).toHaveBeenCalledWith(expect.stringContaining('Rate limited (429)'), expect.any(Object));

      vi.useRealTimers();
    });

    it('should throw after max retries', async () => {
      vi.useFakeTimers();

      vi.mocked(fetch).mockResolvedValue({ ok: false, status: 429 } as any);

      let rejectedError: any = null;
      const addPromise = MemoryService.add('thread-123', [{ role: 'user', content: 'Fail max' }], undefined, 2).catch(
        (e) => {
          rejectedError = e;
        },
      );

      await vi.advanceTimersByTimeAsync(1000);
      await vi.advanceTimersByTimeAsync(2000);

      await addPromise;

      expect(rejectedError).not.toBeNull();
      expect(rejectedError.message).toBe('Failed to add memory after retries');
      expect(fetch).toHaveBeenCalledTimes(2);

      vi.useRealTimers();
    });

    it('should fail open on 500 Internal Server Error', async () => {
      vi.useFakeTimers();

      vi.mocked(fetch).mockResolvedValue({ ok: false, status: 500, text: async () => 'Internal Server Error' } as any);

      let rejectedError: any = null;
      const addPromise = MemoryService.add('thread-123', [{ role: 'user', content: 'Fail max' }], undefined, 2).catch(
        (e) => {
          rejectedError = e;
        },
      );

      await addPromise;

      expect(rejectedError).toBeNull();
      expect(fetch).toHaveBeenCalledTimes(1);

      vi.useRealTimers();
    });
  });

  describe('getCareerMemories', () => {
    it('returns empty array if MEM0_ATLAS_API_KEY is not set', async () => {
      delete process.env.MEM0_ATLAS_API_KEY;
      const memories = await MemoryService.getCareerMemories('user-123');
      expect(memories).toEqual([]);
      expect(fetch).not.toHaveBeenCalled();
    });

    it('returns structured career memories when Mem0 search succeeds', async () => {
      process.env.MEM0_ATLAS_API_KEY = 'test-token';
      vi.mocked(fetch).mockResolvedValueOnce({
        ok: true,
        json: async () => [
          {
            id: 'mem-1',
            memory: 'Prefers remote work in distributed teams',
            metadata: { category: 'WorkStyle', sentiment: 'positive' },
            score: 0.92,
          },
          {
            id: 'mem-2',
            memory: 'Refuses to work at gambling or crypto firms',
            category: 'Dealbreaker',
            sentiment: 'negative',
            confidence: 0.88,
          },
        ],
      } as any);

      const memories = await MemoryService.getCareerMemories('user-123');
      expect(memories).toHaveLength(2);
      expect(memories[0]).toEqual({
        id: 'mem-1',
        memory: 'Prefers remote work in distributed teams',
        category: 'WorkStyle',
        sentiment: 'positive',
        confidence: 0.92,
      });
      expect(memories[1]).toEqual({
        id: 'mem-2',
        memory: 'Refuses to work at gambling or crypto firms',
        category: 'Dealbreaker',
        sentiment: 'negative',
        confidence: 0.88,
      });

      expect(fetch).toHaveBeenCalledWith(
        'https://api.mem0.ai/v1/memories/search/',
        expect.objectContaining({
          method: 'POST',
          headers: expect.objectContaining({
            Authorization: 'Token test-token',
          }),
          body: JSON.stringify({
            query: 'career goals work preferences dealbreakers culture tech stack',
            user_id: 'user-123',
            top_k: 10,
          }),
        }),
      );
    });

    it('fails open and returns empty array on HTTP error or timeout', async () => {
      process.env.MEM0_ATLAS_API_KEY = 'test-token';
      vi.mocked(fetch).mockResolvedValueOnce({
        ok: false,
        status: 503,
      } as any);

      const memories = await MemoryService.getCareerMemories('user-123');
      expect(memories).toEqual([]);
    });
  });

  // Tests: README "Mem0 SaaS (long-term semantic memory)" — fail-open resilience & retry bounds
  describe('fail-open guards and error paths', () => {
    it('fails open without network calls when MEM0_ATLAS_API_KEY is missing in search() and add()', async () => {
      delete process.env.MEM0_ATLAS_API_KEY;
      await expect(MemoryService.search('thread-no-key', 'remote')).resolves.toBe('');
      await expect(MemoryService.add('thread-no-key', [{ role: 'user', content: 'hi' }])).resolves.toBeUndefined();
      expect(fetch).not.toHaveBeenCalled();
    });
    it('fails open on search() and getCareerMemories() network errors and empty payloads', async () => {
      const emptyRes = { ok: true, json: async () => [] } as unknown as Response;
      vi.mocked(fetch).mockRejectedValueOnce(new Error('ECONNRESET')).mockRejectedValueOnce(new Error('Socket err')).mockResolvedValueOnce(emptyRes);
      await expect(MemoryService.search('t-net', 'salary')).resolves.toBe('');
      await expect(MemoryService.getCareerMemories('u-net')).resolves.toEqual([]);
      await expect(MemoryService.getCareerMemories('u-net')).resolves.toEqual([]);
      expect(logger.error).toHaveBeenCalledWith(expect.stringContaining('Search encountered an error'), { threadId: 't-net', error: 'ECONNRESET' });
      expect(logger.error).toHaveBeenCalledWith(expect.stringContaining('Career memories search encountered an error'), { userId: 'u-net', error: 'Socket err' });
    });
    it('times out getCareerMemories() after 1500ms (AbortError) and returns []', async () => {
      vi.useFakeTimers();
      try {
        vi.mocked(fetch).mockImplementationOnce((_u, o?: RequestInit) =>
          new Promise((_r, rej) => o?.signal?.addEventListener('abort', () => rej({ name: 'AbortError' }))));
        const promise = MemoryService.getCareerMemories('user-timeout');
        await vi.advanceTimersByTimeAsync(1600);
        await expect(promise).resolves.toEqual([]);
        expect(logger.warn).toHaveBeenCalledWith(expect.stringContaining('Career memories search timed out'), { userId: 'user-timeout' });
      } finally { vi.useRealTimers(); }
    });
    it('retries add() network rejections with exponential backoff before throwing', async () => {
      vi.useFakeTimers();
      try {
        vi.mocked(fetch).mockRejectedValue(new Error('ETIMEDOUT'));
        const errP = MemoryService.add('t-retry', [{ role: 'user', content: 'retry' }], undefined, 2).catch((e) => e);
        await vi.advanceTimersByTimeAsync(1000);
        await expect(errP).resolves.toMatchObject({ message: 'Failed to add memory after retries' });
        expect(fetch).toHaveBeenCalledTimes(2);
      } finally { vi.useRealTimers(); }
    });
    it('maps coach role, metadata, customInstructions, and error-body fallback on add()', async () => {
      const badRes = { ok: false, status: 502, text: async () => { throw new Error('closed'); } } as unknown as Response;
      vi.mocked(fetch).mockResolvedValueOnce(badRes);
      await expect(MemoryService.add('t-meta', [{ role: 'coach', content: 'Prefer remote X91' }], { metadata: { src: 'chat' }, customInstructions: 'concise' })).resolves.toBeUndefined();
      expect(JSON.parse(String(vi.mocked(fetch).mock.calls[0]?.[1]?.body))).toEqual({
        messages: [{ role: 'assistant', content: 'Prefer remote X91' }], user_id: 't-meta', infer: true, metadata: { src: 'chat' }, custom_instructions: 'concise',
      });
      expect(logger.error).toHaveBeenCalledWith('[MemoryService] Memory add failed with status 502', { threadId: 't-meta', responseBody: 'No body' });
    });
  });
});
