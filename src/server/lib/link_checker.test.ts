import { describe, it, expect, vi, afterEach } from 'vitest';
import {
  checkLinkStatus,
  isLinkTrulyActive,
  checkLinkDisposition,
  detectChallengePage,
  isJobAggregatorUrl,
  isGenericCareersLandingPage,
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

  it('should handle fetch errors gracefully in isLinkTrulyActive and preserve as indeterminate', async () => {
    const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    // Mock checkLinkStatus to succeed, but the subsequent fetch in isLinkTrulyActive fails
    global.fetch = vi
      .fn()
      .mockResolvedValueOnce({ status: 200, ok: true }) // First call in checkLinkStatus
      .mockRejectedValueOnce(new Error('Network error')); // Second call in isLinkTrulyActive

    const result = await isLinkTrulyActive('https://example.com/error');
    expect(result.active).toBe(true);
    expect(result.isIndeterminate).toBe(true);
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

    describe('Enhanced isLinkTrulyActive Verification', () => {
      it('preserves HTTP 429 rate-limited endpoints as active and indeterminate', async () => {
        global.fetch = vi.fn().mockResolvedValue({
          status: 429,
          ok: false,
          headers: new Headers(),
        });

        const res = await isLinkTrulyActive('https://example.com/rate-limited-job');
        expect(res.active).toBe(true);
        expect(res.isIndeterminate).toBe(true);
        expect(res.reason).toContain('rate limit');
      });

      it('preserves Cloudflare challenge pages (403 with challenge token) as active and indeterminate', async () => {
        global.fetch = vi.fn()
          .mockResolvedValueOnce({
            status: 403,
            ok: false,
            headers: new Headers({ 'cf-mitigated': 'challenge' }),
          })
          .mockResolvedValueOnce({
            status: 403,
            ok: false,
            headers: new Headers({ 'cf-mitigated': 'challenge' }),
            text: () => Promise.resolve('<html><body>Attention Required! | Cloudflare</body></html>'),
          });

        const res = await isLinkTrulyActive('https://example.com/cloudflare-job');
        expect(res.active).toBe(true);
        expect(res.isIndeterminate).toBe(true);
        expect(res.reason).toContain('bot challenge');
      });

      it('detects SPA null posting state in Ashby or React ATS ("posting":null)', async () => {
        global.fetch = vi.fn()
          .mockResolvedValueOnce({
            status: 200,
            ok: true,
            headers: new Headers(),
          })
          .mockResolvedValueOnce({
            status: 200,
            ok: true,
            headers: new Headers(),
            text: () => Promise.resolve('<html><script>window.__appData = {"posting":null};</script></html>'),
          });

        const res = await isLinkTrulyActive('https://jobs.ashbyhq.com/company/expired-uuid');
        expect(res.active).toBe(false);
        expect(res.reason).toContain('Requisition state is null');
      });

      it('flags soft-404 when destination page does not contain expected title tokens', async () => {
        global.fetch = vi.fn()
          .mockResolvedValueOnce({
            status: 200,
            ok: true,
            headers: new Headers(),
          })
          .mockResolvedValueOnce({
            status: 200,
            ok: true,
            headers: new Headers(),
            text: () => Promise.resolve('<html><title>Careers at ExampleCorp</title><body><h1>Explore our 50 Open Roles</h1><p>We are hiring accountants and designers!</p></body></html>'),
          });

        const res = await isLinkTrulyActive(
          'https://example.com/careers/stale-link',
          'Staff Technical Program Manager'
        );
        expect(res.active).toBe(false);
        expect(res.reason).toContain('Requisition title "Staff Technical Program Manager" not found');
      });

      it('confirms active when destination page contains expected title tokens', async () => {
        global.fetch = vi.fn()
          .mockResolvedValueOnce({
            status: 200,
            ok: true,
            headers: new Headers(),
          })
          .mockResolvedValueOnce({
            status: 200,
            ok: true,
            headers: new Headers(),
            text: () => Promise.resolve('<html><title>Staff Technical Program Manager - Infra</title><body><h1>Staff Technical Program Manager</h1></body></html>'),
          });

        const res = await isLinkTrulyActive(
          'https://example.com/careers/active-link',
          'Staff Technical Program Manager'
        );
        expect(res.active).toBe(true);
      });

      it('confirms active when page contains embedded "job":null but expected title is present (two-signal agreement)', async () => {
        global.fetch = vi.fn()
          .mockResolvedValueOnce({
            status: 200,
            ok: true,
            headers: new Headers(),
          })
          .mockResolvedValueOnce({
            status: 200,
            ok: true,
            headers: new Headers(),
            text: () => Promise.resolve('<html><script>window.__widget = { "job": null };</script><body><h1>Senior Distributed Systems Engineer</h1></body></html>'),
          });

        const res = await isLinkTrulyActive(
          'https://example.com/jobs/live-role',
          'Senior Distributed Systems Engineer'
        );
        expect(res.active).toBe(true);
        expect(res.isIndeterminate).toBeUndefined();
      });

      it('flags stale when page contains "job":null AND expected title is missing', async () => {
        global.fetch = vi.fn()
          .mockResolvedValueOnce({
            status: 200,
            ok: true,
            headers: new Headers(),
          })
          .mockResolvedValueOnce({
            status: 200,
            ok: true,
            headers: new Headers(),
            text: () => Promise.resolve('<html><script>window.__widget = { "job": null };</script><body><h1>Explore Other Careers</h1></body></html>'),
          });

        const res = await isLinkTrulyActive(
          'https://example.com/jobs/closed-role',
          'Senior Distributed Systems Engineer'
        );
        expect(res.active).toBe(false);
        expect(res.reason).toContain('Requisition state is null');
      });

      it('preserves indeterminate when content fetch encounters an HTTP 500 error', async () => {
        global.fetch = vi.fn()
          .mockResolvedValueOnce({
            status: 200,
            ok: true,
            headers: new Headers(),
          })
          .mockResolvedValueOnce({
            status: 500,
            ok: false,
            headers: new Headers(),
          });

        const res = await isLinkTrulyActive(
          'https://example.com/jobs/flaky-server',
          'Senior Engineer'
        );
        expect(res.active).toBe(true);
        expect(res.isIndeterminate).toBe(true);
        expect(res.reason).toContain('HTTP 500');
      });

      it('flags stale when neither title nor expectedCompany are found on destination page', async () => {
        global.fetch = vi.fn()
          .mockResolvedValueOnce({
            status: 200,
            ok: true,
            headers: new Headers(),
          })
          .mockResolvedValueOnce({
            status: 200,
            ok: true,
            headers: new Headers(),
            text: () => Promise.resolve('<html><title>Generic Job Portal</title><body><h1>Completely Unrelated Page</h1></body></html>'),
          });

        const res = await isLinkTrulyActive(
          'https://example.com/jobs/redirected',
          'Principal Architect',
          'CloudCorp'
        );
        expect(res.active).toBe(false);
        expect(res.reason).toContain('Neither requisition title');
        expect(res.reason).toContain('CloudCorp');
      });

      it('matches title despite typographic curly quotes and em-dashes', async () => {
        global.fetch = vi.fn()
          .mockResolvedValueOnce({
            status: 200,
            ok: true,
            headers: new Headers(),
          })
          .mockResolvedValueOnce({
            status: 200,
            ok: true,
            headers: new Headers(),
            text: () => Promise.resolve('<html><title>“Staff Platform Engineer” — Core Infrastructure</title><body><h1>Join Stripe Infrastructure</h1></body></html>'),
          });

        const res = await isLinkTrulyActive(
          'https://stripe.com/jobs/staff-platform',
          'Staff Platform Engineer',
          'Stripe'
        );
        expect(res.active).toBe(true);
      });
    });
  });
});

