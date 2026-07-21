import { describe, it, expect, vi, afterEach } from 'vitest';
import { checkLinkStatus, isLinkTrulyActive } from './link_checker';

// Tests: Link Checker utility edge cases, fallbacks, and error paths
describe('Link Checker', () => {
  afterEach(() => {
    vi.restoreAllMocks();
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

  it('should confirm active link with real content', async () => {
    global.fetch = vi.fn().mockResolvedValue({
      status: 200,
      ok: true,
      text: () => Promise.resolve('<html><body><h1>Senior Engineer Job</h1><p>Requirements...</p></body></html>'),
    });

    const result = await isLinkTrulyActive('https://example.com/real-job');
    expect(result.active).toBe(true);
  });

  it('should fallback to GET if HEAD returns 405 or 403, and return true if ok', async () => {
    global.fetch = vi.fn()
      .mockResolvedValueOnce({ status: 405, ok: false })
      .mockResolvedValueOnce({ status: 200, ok: true });

    const result = await checkLinkStatus('https://example.com/405-fallback');
    expect(global.fetch).toHaveBeenCalledTimes(2);
    expect(result.active).toBe(true);
    expect(result.status).toBe(200);
  });

  it('should fallback to GET if HEAD returns 403, and return false if GET is not ok', async () => {
    global.fetch = vi.fn()
      .mockResolvedValueOnce({ status: 403, ok: false })
      .mockResolvedValueOnce({ status: 500, ok: false });

    const result = await checkLinkStatus('https://example.com/403-fallback-fail');
    expect(global.fetch).toHaveBeenCalledTimes(2);
    expect(result.active).toBe(false);
    expect(result.status).toBe(500);
  });

  it('should return error gracefully when checkLinkStatus fetch throws', async () => {
    const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    global.fetch = vi.fn().mockRejectedValue(new Error('Network error'));

    const result = await checkLinkStatus('https://example.com/error');
    expect(result.active).toBe(false);
    expect(result.error).toBe('Network error');
    expect(consoleSpy).toHaveBeenCalled();
    consoleSpy.mockRestore();
  });

  it('should return error gracefully when isLinkTrulyActive fetch throws during content check', async () => {
    global.fetch = vi.fn()
      .mockResolvedValueOnce({ status: 200, ok: true }) // first checkLinkStatus passes
      .mockRejectedValueOnce(new Error('Network error during text fetch')); // second fetch for text fails

    const result = await isLinkTrulyActive('https://example.com/content-error');
    expect(result.active).toBe(false);
    expect(result.reason).toContain('Network error during text fetch');
  });

  it('should handle empty url gracefully', async () => {
    const result = await checkLinkStatus('');
    expect(result.active).toBe(false);
    expect(result.error).toBe('Empty URL');
  });

  it('should pass failure from checkLinkStatus in isLinkTrulyActive', async () => {
    global.fetch = vi.fn().mockResolvedValue({
      status: 404,
      ok: false,
    });

    const result = await isLinkTrulyActive('https://example.com/dead-link-2');
    expect(result.active).toBe(false);
    expect(result.reason).toBe('Page not found (404)');
  });

  it('should return appropriate reason when checkLinkStatus returns non-404 failure in isLinkTrulyActive', async () => {
    global.fetch = vi.fn().mockResolvedValue({
      status: 500,
      ok: false,
    });

    const result = await isLinkTrulyActive('https://example.com/dead-link-500');
    expect(result.active).toBe(false);
    expect(result.reason).toBe('Connection error: 500');
  });
});
