import dns from 'dns';
import { describe, it, expect, vi, afterEach } from 'vitest';
import {
  checkLinkStatus,
  isLinkTrulyActive,
  checkLinkDisposition,
  detectChallengePage,
  isJobAggregatorUrl,
  isGenericCareersLandingPage,
  retryTransientLinkCheck,
  shouldDiscardListingForLinkStatus,
} from './link_checker';

describe('Link Checker', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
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

  describe('Extended Link Checker Taxonomy & Challenge Detection (T014 / T015 / AGY-142)', () => {
    it('returns ALIVE for reachable 200 URLs', async () => {
      global.fetch = vi.fn().mockResolvedValue({
        status: 200,
        ok: true,
        headers: new Headers(),
      });

      const res = await checkLinkDisposition('https://boards.greenhouse.io/acme/jobs/101');
      expect(res.active).toBe(true);
      expect(res.disposition).toBe('ALIVE');
      expect(res.status).toBe(200);
    });

    it('returns DEAD_ENDPOINT for 404 and 410 responses', async () => {
      global.fetch = vi.fn().mockResolvedValue({
        status: 404,
        ok: false,
        headers: new Headers(),
      });

      const res = await checkLinkDisposition('https://example.com/job-404');
      expect(res.active).toBe(false);
      expect(res.disposition).toBe('DEAD_ENDPOINT');
      expect(res.status).toBe(404);
    });

    it('returns RATE_LIMITED for 429 responses', async () => {
      global.fetch = vi.fn().mockResolvedValue({
        status: 429,
        ok: false,
        headers: new Headers(),
      });

      const res = await checkLinkDisposition('https://example.com/job-429');
      expect(res.active).toBe(false);
      expect(res.disposition).toBe('RATE_LIMITED');
      expect(res.status).toBe(429);
    });

    it('returns TRANSIENT for 500/502/504 errors', async () => {
      global.fetch = vi.fn().mockResolvedValue({
        status: 502,
        ok: false,
        headers: new Headers(),
      });

      const res = await checkLinkDisposition('https://example.com/job-502');
      expect(res.active).toBe(false);
      expect(res.disposition).toBe('TRANSIENT');
      expect(res.status).toBe(502);
    });

    it('returns CHALLENGE_PAGE (active: true) when Cloudflare headers or challenge title is detected on 403', async () => {
      const cfHeaders = new Headers({
        'server': 'cloudflare',
        'cf-ray': '8123456789abcdef-SJC',
      });

      global.fetch = vi.fn().mockResolvedValue({
        status: 403,
        ok: false,
        headers: cfHeaders,
        text: () => Promise.resolve('<html><head><title>Just a moment...</title></head><body>Verify you are human</body></html>'),
      });

      const res = await checkLinkDisposition('https://protected.company.com/apply/123');
      expect(res.active).toBe(true);
      expect(res.disposition).toBe('CHALLENGE_PAGE');
      expect(res.isChallengePage).toBe(true);
      expect(res.status).toBe(403);
    });

    it('detects challenge page heuristics accurately', () => {
      expect(detectChallengePage(403, new Headers({ 'server': 'cloudflare' }))).toBe(true);
      expect(detectChallengePage(403, new Headers({ 'cf-ray': 'abc' }))).toBe(true);
      expect(detectChallengePage(503, new Headers(), 'Attention Required! Cloudflare security check')).toBe(true);
      expect(detectChallengePage(404, new Headers({ 'server': 'cloudflare' }))).toBe(false);
      expect(detectChallengePage(403, new Headers(), 'Regular forbidden error')).toBe(false);
    });

    it('returns REDIRECTED_OR_STALE when URL redirects to generic /careers endpoint', async () => {
      global.fetch = vi.fn()
        .mockResolvedValueOnce({
          status: 301,
          ok: false,
          headers: new Headers({ location: 'https://example.com/careers' }),
        })
        .mockResolvedValueOnce({
          status: 200,
          ok: true,
          headers: new Headers(),
          text: () => Promise.resolve('<html><body><h1>Careers at Example</h1></body></html>'),
        });

      const res = await checkLinkDisposition('https://example.com/jobs/old-listing-999');
      expect(res.active).toBe(false);
      expect(res.disposition).toBe('REDIRECTED_OR_STALE');
      expect(res.finalUrl).toBe('https://example.com/careers');
    });

    describe('Drift Pin 7: Stale Search-Grounded Link Pin (T056 / AGY-156)', () => {
      it('discards stale redirects to generic job boards and dead 410 endpoints with bounded timeouts', async () => {
        // Test 410 Gone
        global.fetch = vi.fn().mockResolvedValue({
          status: 410,
          ok: false,
          headers: new Headers(),
        });

        const res410 = await checkLinkDisposition('https://example.com/jobs/expired-410');
        expect(res410.active).toBe(false);
        expect(res410.disposition).toBe('DEAD_ENDPOINT');
        expect(res410.status).toBe(410);

        // Test stale root redirect
        global.fetch = vi.fn()
          .mockResolvedValueOnce({
            status: 302,
            ok: false,
            headers: new Headers({ location: 'https://example.com/jobs' }),
          })
          .mockResolvedValueOnce({
            status: 200,
            ok: true,
            headers: new Headers(),
            text: () => Promise.resolve('<html><body><h1>All Open Roles</h1></body></html>'),
          });

        const resStale = await checkLinkDisposition('https://example.com/jobs/position-123');
        expect(resStale.active).toBe(false);
        expect(resStale.disposition).toBe('REDIRECTED_OR_STALE');
      });
    });

    describe('Aggregator Domain & Generic Careers Homepage Rejection (Peer Review Regression)', () => {
      it('identifies known third-party job aggregators and scraping sites accurately', () => {
        expect(isJobAggregatorUrl('https://www.ziprecruiter.com/jobs/netflix-inc-f1222222/tpm-123')).toBe(true);
        expect(isJobAggregatorUrl('https://indeed.com/viewjob?jk=abcdef')).toBe(true);
        expect(isJobAggregatorUrl('https://www.theladders.com/job/senior-tpm')).toBe(true);
        expect(isJobAggregatorUrl('https://jobs.glassdoor.com/partner/jobListing.htm')).toBe(true);
        expect(isJobAggregatorUrl('https://remoterocketship.com/jobs/123')).toBe(true);
        expect(isJobAggregatorUrl('https://talent.com/view?id=123')).toBe(true);
        expect(isJobAggregatorUrl('https://openai.com/careers/senior-tpm-security')).toBe(false);
        expect(isJobAggregatorUrl('https://jobs.ashbyhq.com/openai/123')).toBe(false);
        expect(isJobAggregatorUrl('https://boards.greenhouse.io/datadog/jobs/456')).toBe(false);
      });

      it('identifies generic careers landing pages and portals without specific requisitions', () => {
        // Generic homepages / roots on dedicated career subdomains
        expect(isGenericCareersLandingPage('https://jobs.netflix.com/')).toBe(true);
        expect(isGenericCareersLandingPage('https://jobs.netflix.com')).toBe(true);
        expect(isGenericCareersLandingPage('https://jobs.netflix.com/search')).toBe(true);
        expect(isGenericCareersLandingPage('https://careers.google.com/')).toBe(true);
        expect(isGenericCareersLandingPage('https://careers.google.com/jobs')).toBe(true);
        expect(isGenericCareersLandingPage('https://jobs.apple.com/en-us/search')).toBe(true);
        expect(isGenericCareersLandingPage('https://boards.greenhouse.io/openai')).toBe(true);

        // Generic career paths on corporate domains
        expect(isGenericCareersLandingPage('https://openai.com/careers/')).toBe(true);
        expect(isGenericCareersLandingPage('https://openai.com/careers')).toBe(true);
        expect(isGenericCareersLandingPage('https://example.com/jobs/')).toBe(true);
        expect(isGenericCareersLandingPage('https://example.com/join-us')).toBe(true);
        expect(isGenericCareersLandingPage('https://google.com/about/careers')).toBe(true);

        // Genuine deep job requisition URLs
        expect(isGenericCareersLandingPage('https://openai.com/careers/senior-technical-program-manager-security')).toBe(false);
        expect(isGenericCareersLandingPage('https://jobs.netflix.com/jobs/3281903')).toBe(false);
        expect(isGenericCareersLandingPage('https://boards.greenhouse.io/openai/jobs/12345')).toBe(false);
        expect(isGenericCareersLandingPage('https://jobs.ashbyhq.com/openai/3a05c5d7-fdd9-4e0e-823a-2ae08b59958b')).toBe(false);
      });

      it('rejects ZipRecruiter and other aggregators outright via checkLinkDisposition', async () => {
        const res = await checkLinkDisposition('https://www.ziprecruiter.com/jobs/netflix-inc-f1222222/technical-program-manager-13d22222');
        expect(res.active).toBe(false);
        expect(res.disposition).toBe('REDIRECTED_OR_STALE');
        expect(res.error).toContain('Third-party job aggregator');
      });

      it('rejects generic careers homepages directly via checkLinkDisposition without needing network fetch', async () => {
        const resNetflix = await checkLinkDisposition('https://jobs.netflix.com/');
        expect(resNetflix.active).toBe(false);
        expect(resNetflix.disposition).toBe('REDIRECTED_OR_STALE');
        expect(resNetflix.error).toContain('Generic careers landing page');

        const resOpenAI = await checkLinkDisposition('https://openai.com/careers/');
        expect(resOpenAI.active).toBe(false);
        expect(resOpenAI.disposition).toBe('REDIRECTED_OR_STALE');
        expect(resOpenAI.error).toContain('Generic careers landing page');
      });

      it('rejects URLs that resolve/redirect into third-party aggregators or generic homepages', async () => {
        // Redirecting to an aggregator
        global.fetch = vi.fn()
          .mockResolvedValueOnce({
            status: 302,
            ok: false,
            headers: new Headers({ location: 'https://www.ziprecruiter.com/jobs/123' }),
          })
          .mockResolvedValueOnce({
            status: 200,
            ok: true,
            headers: new Headers(),
          });

        const resAggRedirect = await checkLinkDisposition('https://example.com/apply-now');
        expect(resAggRedirect.active).toBe(false);
        expect(resAggRedirect.disposition).toBe('REDIRECTED_OR_STALE');
        expect(resAggRedirect.error).toContain('aggregator');
      });
    });

    describe('Phase 3 US1 Link Health Verification (<3000ms Timeout, 404/410 & Soft-404 Redirects - T011 / AGY-249)', () => {
      it('enforces <3000ms per-link timeout via AbortSignal and returns TRANSIENT when fetch hangs', async () => {
        vi.stubEnv('LINK_CHECKER_TIMEOUT_MS', '40');

        global.fetch = vi.fn().mockImplementation((_url: string, init?: RequestInit) => {
          return new Promise((resolve, reject) => {
            if (!init?.signal) {
              // If implementation fails to attach an AbortSignal, resolve 200 so the test fails immediately
              resolve({ status: 200, ok: true, headers: new Headers() });
              return;
            }
            if (init.signal.aborted) {
              reject(init.signal.reason || new DOMException('The operation was aborted', 'TimeoutError'));
              return;
            }
            init.signal.addEventListener('abort', () => {
              reject(init.signal!.reason || new DOMException('The operation was aborted', 'TimeoutError'));
            });
          });
        });

        const res = await checkLinkDisposition('https://slow-ats.example.com/jobs/999');
        expect(res.active).toBe(false);
        expect(res.disposition).toBe('TRANSIENT');
        expect(res.error).toMatch(/timed out/i);
      });

      it('enforces <3000ms per-link timeout across DNS resolution when dns.lookup hangs in production mode', async () => {
        vi.stubEnv('NODE_ENV', 'production');
        vi.stubEnv('E2E_MOCK_FIRESTORE', '');
        vi.stubEnv('LINK_CHECKER_TIMEOUT_MS', '40');

        vi.spyOn(dns, 'lookup').mockImplementation(((_hostname: string, _callback: any) => {
          // Simulate a stalled DNS resolver that never invokes the callback
        }) as any);

        const start = Date.now();
        const res = await checkLinkDisposition('https://stalled-dns.example.com/jobs/123');
        const elapsed = Date.now() - start;

        expect(elapsed).toBeLessThan(1000);
        expect(res.active).toBe(false);
        expect(res.disposition).toBe('TRANSIENT');
        expect(res.error).toMatch(/timed out/i);
      });

      it('rejects locale-prefixed generic root careers redirects (soft-404) and Cloudflare-protected generic career redirects', async () => {
        expect(isGenericCareersLandingPage('https://acme.com/en-us/careers')).toBe(true);
        expect(isGenericCareersLandingPage('https://acme.com/en/jobs/')).toBe(true);
        expect(isGenericCareersLandingPage('https://acme.com/careers/home')).toBe(true);

        // Soft-404 redirect from deep job URL to locale-prefixed root careers page
        global.fetch = vi
          .fn()
          .mockResolvedValueOnce({
            status: 302,
            ok: false,
            headers: new Headers({ location: 'https://acme.com/en-us/careers' }),
          })
          .mockResolvedValueOnce({
            status: 200,
            ok: true,
            headers: new Headers(),
            text: () => Promise.resolve('<html><body><h1>Explore Careers at Acme</h1></body></html>'),
          });

        const soft404Res = await checkLinkDisposition('https://acme.com/en-us/careers/jobs/12345');
        expect(soft404Res.active).toBe(false);
        expect(soft404Res.disposition).toBe('REDIRECTED_OR_STALE');
        expect(soft404Res.finalUrl).toBe('https://acme.com/en-us/careers');

        // Soft-404 redirect to /careers that happens to sit behind a 403 Cloudflare challenge
        const cfHeaders = new Headers({
          server: 'cloudflare',
          'cf-ray': '8123456789abcdef-SJC',
        });
        global.fetch = vi
          .fn()
          .mockResolvedValueOnce({
            status: 301,
            ok: false,
            headers: new Headers({ location: 'https://acme.com/careers' }),
          })
          .mockResolvedValueOnce({
            status: 403,
            ok: false,
            headers: cfHeaders,
          })
          .mockResolvedValueOnce({
            status: 403,
            ok: false,
            headers: cfHeaders,
            text: () => Promise.resolve('<html><head><title>Just a moment...</title></head></html>'),
          });

        const cfRedirectRes = await checkLinkDisposition('https://acme.com/jobs/expired-requisition-777');
        expect(cfRedirectRes.active).toBe(false);
        expect(cfRedirectRes.disposition).toBe('REDIRECTED_OR_STALE');
      });
    });
  });
});


describe('Transient link handling', () => {
  it('retries a transient result once and returns the recovered status', async () => {
    const checker = vi
      .fn()
      .mockResolvedValueOnce({ active: false, disposition: 'TRANSIENT' })
      .mockResolvedValueOnce({ active: true, disposition: 'ALIVE' });

    const result = await retryTransientLinkCheck(checker, 'https://example.com/job/1', 0);

    expect(checker).toHaveBeenCalledTimes(2);
    expect(result.disposition).toBe('ALIVE');
    expect(result.active).toBe(true);
  });

  it('does not retry a non-transient result', async () => {
    const checker = vi.fn().mockResolvedValueOnce({ active: false, disposition: 'DEAD_ENDPOINT' });

    await retryTransientLinkCheck(checker, 'https://example.com/job/2', 0);

    expect(checker).toHaveBeenCalledTimes(1);
  });

  it('keeps transient listings but discards dead and stale ones', () => {
    expect(shouldDiscardListingForLinkStatus({ active: false, disposition: 'TRANSIENT' })).toBe(false);
    expect(shouldDiscardListingForLinkStatus({ active: false, disposition: 'DEAD_ENDPOINT' })).toBe(true);
    expect(shouldDiscardListingForLinkStatus({ active: false, disposition: 'REDIRECTED_OR_STALE' })).toBe(true);
    expect(shouldDiscardListingForLinkStatus({ active: true, disposition: 'ALIVE' })).toBe(false);
  });
});
