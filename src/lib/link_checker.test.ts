
import { describe, it, expect, vi } from 'vitest';
import { checkLinkStatus, isLinkTrulyActive } from './link_checker';

// Tests: README "Clarifying Questions" and "Why You Fit" relying on active external jobs
describe('Link Checker', () => {

  it('should return error for empty url', async () => {
    const result = await checkLinkStatus('');
    expect(result.active).toBe(false);
    expect(result.error).toBe('Empty URL');
  });

  it('should handle 404 status in isLinkTrulyActive', async () => {
    global.fetch = vi.fn().mockResolvedValue({
      status: 404,
      ok: false,
    });

    const result = await isLinkTrulyActive('https://example.com/404-check');
    expect(result.active).toBe(false);
    expect(result.reason).toContain('Page not found (404)');
  });

  it('should handle non-404 error status in isLinkTrulyActive', async () => {
    global.fetch = vi.fn().mockResolvedValue({
      status: 500,
      ok: false,
    });

    const result = await isLinkTrulyActive('https://example.com/500-check');
    expect(result.active).toBe(false);
    expect(result.reason).toContain('Connection error: 500');
  });

  it('should identify a 404 status correctly', async () => {
    // Mocking fetch for 404
    global.fetch = vi.fn().mockResolvedValue({
      status: 404,
      ok: false,
    });

    const result = await checkLinkStatus('https://example.com/dead-link');
    expect(result.active).toBe(false);
    expect(result.status).toBe(404);
  });

  it('should identify a 200 status correctly', async () => {
    global.fetch = vi.fn().mockResolvedValue({
      status: 200,
      ok: true,
    });

    const result = await checkLinkStatus('https://example.com/live-link');
    expect(result.active).toBe(true);
    expect(result.status).toBe(200);
  });

  it('should detect "Page not found" text even if status is 200', async () => {
    global.fetch = vi.fn().mockResolvedValue({
      status: 200,
      ok: true,
      text: () => Promise.resolve('<html><body><h1>Page Not Found</h1></body></html>'),
    });

    const result = await isLinkTrulyActive('https://example.com/soft-404');
    expect(result.active).toBe(false);
    expect(result.reason?.toLowerCase()).toContain('page not found');
  });


  it('should handle 405 status by falling back to GET method and return success', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce({ status: 405, ok: false }) // HEAD fails
      .mockResolvedValueOnce({ status: 200, ok: true }); // GET succeeds

    global.fetch = fetchMock;

    const result = await checkLinkStatus('https://example.com/fallback-200');
    expect(result.active).toBe(true);
    expect(result.status).toBe(200);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(fetchMock.mock.calls[0][1].method).toBe('HEAD');
    expect(fetchMock.mock.calls[1][1].method).toBe('GET');
  });

  it('should handle 405 status by falling back to GET method and return failure', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce({ status: 405, ok: false }) // HEAD fails
      .mockResolvedValueOnce({ status: 500, ok: false }); // GET fails

    global.fetch = fetchMock;

    const result = await checkLinkStatus('https://example.com/fallback-500');
    expect(result.active).toBe(false);
    expect(result.status).toBe(500);
  });

  it('should return error if fetch throws in checkLinkStatus', async () => {
    global.fetch = vi.fn().mockRejectedValue(new Error('Network error'));
    const result = await checkLinkStatus('https://example.com/error');
    expect(result.active).toBe(false);
    expect(result.error).toBe('Network error');
  });

  it('should return error if fetch throws in isLinkTrulyActive', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce({ status: 200, ok: true }) // First checkLinkStatus call
      .mockRejectedValueOnce(new Error('Network error 2')); // Second call in isLinkTrulyActive

    global.fetch = fetchMock;

    const result = await isLinkTrulyActive('https://example.com/error-truly-active');
    expect(result.active).toBe(false);
    expect(result.reason).toContain('Failed to verify content');
  });

  it('should handle 403 status by falling back to GET method and return success', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce({ status: 403, ok: false }) // HEAD fails
      .mockResolvedValueOnce({ status: 200, ok: true }); // GET succeeds

    global.fetch = fetchMock;

    const result = await checkLinkStatus('https://example.com/fallback-403');
    expect(result.active).toBe(true);
    expect(result.status).toBe(200);
  });

  it('should confirm active link with real content', async () => {
    global.fetch = vi.fn().mockResolvedValue({
      status: 200,
      ok: true,
      text: () => Promise.resolve('<html><body><h1>Senior Engineer Job</h1><p>Requirements...</p> bodies/html>'),
    });

    const result = await isLinkTrulyActive('https://example.com/real-job');
    expect(result.active).toBe(true);
  });
});
