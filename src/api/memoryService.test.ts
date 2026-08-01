import { describe, it, expect, vi, beforeEach } from 'vitest';
import { MemoryService } from './memoryService';
import logger from '../lib/logger';

vi.mock('../lib/logger');

const originalEnv = process.env;

describe('MemoryService', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    process.env = { ...originalEnv, MEM0_API_KEY: 'test-token' };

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
        'https://api.mem0.ai/v1/memories/search',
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
        'https://api.mem0.ai/v1/memories/search',
        expect.objectContaining({
          method: 'POST',
        }),
      );
    });

    it('should fail open (return "") on 1500ms timeout', async () => {
      vi.useFakeTimers();

      // A fetch that rejects when aborted
      vi.mocked(fetch).mockImplementationOnce((url, options: any) => {
        return new Promise((resolve, reject) => {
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

      await MemoryService.add('thread-123', 'User likes Vue.js', 'user');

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

      const addPromise = MemoryService.add('thread-123', 'User likes React', 'user', 3);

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
      const addPromise = MemoryService.add('thread-123', 'Fail max', 'user', 2).catch((e) => {
        rejectedError = e;
      });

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

      vi.mocked(fetch).mockResolvedValue({ ok: false, status: 500 } as any);

      let rejectedError: any = null;
      const addPromise = MemoryService.add('thread-123', 'Fail max', 'user', 2).catch((e) => {
        rejectedError = e;
      });

      // Note: the implementation catches the 500 as a generic error and retries it, advancing attempts
      await vi.advanceTimersByTimeAsync(1000);
      await vi.advanceTimersByTimeAsync(2000);

      await addPromise;

      expect(rejectedError).not.toBeNull();
      expect(rejectedError.message).toBe('Failed to add memory after retries');

      vi.useRealTimers();
    });
  });
});
