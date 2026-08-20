import { describe, it, expect, vi, afterEach } from 'vitest';
import { checkLinkStatus, isLinkTrulyActive } from './link_checker';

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
      text: () => Promise.resolve('<html><body><h1>Senior Engineer Job</h1><p>Requirements...</p> bodies/html>'),
    });

    const result = await isLinkTrulyActive('https://example.com/real-job');
    expect(result.active).toBe(true);
  });

  it('should handle 405 status on HEAD request and fallback to GET', async () => {
    global.fetch = vi
      .fn()
      .mockResolvedValueOnce({ status: 405, ok: false })
      .mockResolvedValueOnce({ status: 200, ok: true });

    const result = await checkLinkStatus('https://example.com/405-fallback');
    expect(result.active).toBe(true);
    expect(result.status).toBe(200);
    expect(global.fetch).toHaveBeenCalledTimes(2);
  });

  it('should handle 403 status on HEAD request and fallback to GET', async () => {
    global.fetch = vi
      .fn()
      .mockResolvedValueOnce({ status: 403, ok: false })
      .mockResolvedValueOnce({ status: 404, ok: false });

    const result = await checkLinkStatus('https://example.com/403-fallback');
    expect(result.active).toBe(false);
    expect(result.status).toBe(404);
    expect(global.fetch).toHaveBeenCalledTimes(2);
  });

  it('should handle fetch errors gracefully in checkLinkStatus', async () => {
    const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    global.fetch = vi.fn().mockRejectedValue(new Error('Network error'));

    const result = await checkLinkStatus('https://example.com/error');
    expect(result.active).toBe(false);
    expect(result.error).toBe('Network error');
    expect(consoleSpy).toHaveBeenCalled();
    consoleSpy.mockRestore();
  });

  it('should handle fetch errors gracefully in isLinkTrulyActive', async () => {
    const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    // Mock checkLinkStatus to succeed, but the subsequent fetch in isLinkTrulyActive fails
    global.fetch = vi
      .fn()
      .mockResolvedValueOnce({ status: 200, ok: true }) // First call in checkLinkStatus
      .mockRejectedValueOnce(new Error('Network error')); // Second call in isLinkTrulyActive

    const result = await isLinkTrulyActive('https://example.com/error');
    expect(result.active).toBe(false);
    expect(result.reason).toContain('Network error');
    consoleSpy.mockRestore();
  });

  it('should detect private and cloud metadata IPs correctly', async () => {
    const { isPrivateIp } = await import('./link_checker');
    expect(isPrivateIp('127.0.0.1')).toBe(true);
    expect(isPrivateIp('169.254.169.254')).toBe(true);
    expect(isPrivateIp('10.0.0.1')).toBe(true);
    expect(isPrivateIp('192.168.1.1')).toBe(true);
    expect(isPrivateIp('172.16.0.1')).toBe(true);
    expect(isPrivateIp('localhost')).toBe(true);
    expect(isPrivateIp('8.8.8.8')).toBe(false);
    expect(isPrivateIp('142.250.190.46')).toBe(false);
  });

  it('should follow 301 -> 200 redirect chain and return active: true', async () => {
    global.fetch = vi
      .fn()
      .mockResolvedValueOnce({
        status: 301,
        ok: false,
        headers: new Headers({ location: 'https://example.com/destination' }),
      })
      .mockResolvedValueOnce({
        status: 200,
        ok: true,
        headers: new Headers(),
      });

    const result = await checkLinkStatus('https://example.com/redirect-source');
    expect(result.active).toBe(true);
    expect(result.status).toBe(200);
    expect(result.finalUrl).toBe('https://example.com/destination');
    expect(global.fetch).toHaveBeenCalledTimes(2);
  });

  it('should handle 302 redirect missing location header as inactive', async () => {
    global.fetch = vi.fn().mockResolvedValueOnce({
      status: 302,
      ok: false,
      headers: new Headers(),
    });

    const result = await checkLinkStatus('https://example.com/bad-redirect');
    expect(result.active).toBe(false);
  });

  describe('SSRF Protection in Production Environment', () => {
    it('rejects direct request to private/metadata IP in production', async () => {
      vi.stubEnv('NODE_ENV', 'production');
      vi.stubEnv('E2E_MOCK_FIRESTORE', '');

      const result = await checkLinkStatus('http://169.254.169.254/computeMetadata/v1');
      expect(result.active).toBe(false);
      expect(result.error).toContain('Invalid, restricted, or excessive redirect URL');
    });

    it('rejects direct request to localhost in production', async () => {
      vi.stubEnv('NODE_ENV', 'production');
      vi.stubEnv('E2E_MOCK_FIRESTORE', '');

      const result = await checkLinkStatus('http://127.0.0.1:8080/internal-admin');
      expect(result.active).toBe(false);
      expect(result.error).toContain('Invalid, restricted, or excessive redirect URL');
    });

    it('rejects redirect hop that targets a private IP in production', async () => {
      vi.stubEnv('NODE_ENV', 'production');
      vi.stubEnv('E2E_MOCK_FIRESTORE', '');

      global.fetch = vi.fn().mockResolvedValueOnce({
        status: 301,
        ok: false,
        headers: new Headers({ location: 'http://127.0.0.1:8080/internal-admin' }),
      });

      const result = await checkLinkStatus('https://1.1.1.1/apply');
      expect(result.active).toBe(false);
      expect(result.error).toContain('Invalid, restricted, or excessive redirect URL');
    });
  });
});
