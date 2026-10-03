// Node-only — relies on undici exposing Location on manual-redirect responses;
// would silently break in a browser bundle (opaque-redirect).

import dns from 'dns';
import { promisify } from 'util';
import { isMockEnv } from '../config/env';

const lookupAsync = promisify(dns.lookup);

export function isPrivateIp(ip: string): boolean {
  if (!ip) return true;
  if (ip === 'localhost' || ip === '::1' || ip === '0.0.0.0') return true;

  // Handle IPv4-mapped IPv6 addresses (e.g., ::ffff:127.0.0.1)
  let cleanIp = ip;
  if (cleanIp.startsWith('::ffff:')) {
    cleanIp = cleanIp.substring(7);
  }

  const parts = cleanIp.split('.').map((p) => parseInt(p, 10));
  if (parts.length === 4 && parts.every((p) => !isNaN(p) && p >= 0 && p <= 255)) {
    // 127.0.0.0/8 (Loopback)
    if (parts[0] === 127) return true;
    // 10.0.0.0/8 (Private)
    if (parts[0] === 10) return true;
    // 172.16.0.0/12 (Private: 172.16.0.0 - 172.31.255.255)
    if (parts[0] === 172 && parts[1] >= 16 && parts[1] <= 31) return true;
    // 192.168.0.0/16 (Private)
    if (parts[0] === 192 && parts[1] === 168) return true;
    // 169.254.0.0/16 (Link-local / Cloud Metadata IP)
    if (parts[0] === 169 && parts[1] === 254) return true;
    // 0.0.0.0/8 (Current network)
    if (parts[0] === 0) return true;
  }

  // IPv6 checks
  const lowerIp = cleanIp.toLowerCase();
  if (
    lowerIp.startsWith('fc') ||
    lowerIp.startsWith('fd') ||
    lowerIp.startsWith('fe80') ||
    lowerIp === '::'
  ) {
    return true;
  }

  return false;
}

/**
 * Validate external URL scheme and resolve IP against private ranges.
 * Note: Inherent DNS-rebinding TOCTOU window between validation and fetch re-resolution
 * is an accepted trade-off at this scale.
 */
export async function validateExternalUrl(urlStr: string): Promise<boolean> {
  if (isMockEnv()) {
    return true;
  }

  let parsed: URL;
  try {
    parsed = new URL(urlStr);
  } catch {
    return false;
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return false;
  }

  try {
    const { address } = await lookupAsync(parsed.hostname);
    if (isPrivateIp(address)) {
      return false;
    }
  } catch {
    return false;
  }

  return true;
}

/**
 * Bounded per-hop redirect resolver (max 5 hops) with SSRF checks per hop.
 */
export async function fetchWithRedirectGuard(
  initialUrl: string,
  opts: RequestInit = {},
  maxHops = 5,
): Promise<{ response: Response; finalUrl: string } | null> {
  let currentUrl = initialUrl;
  let hops = 0;

  while (hops < maxHops) {
    const isValid = await validateExternalUrl(currentUrl);
    if (!isValid) {
      return null;
    }

    const response = await fetch(currentUrl, {
      ...opts,
      redirect: 'manual',
    });

    if (response.status >= 300 && response.status < 400) {
      const location = response.headers.get('location');
      if (!location) {
        // Explicit missing-Location handling: treat as dead/inactive
        return { response, finalUrl: currentUrl };
      }

      try {
        currentUrl = new URL(location, currentUrl).toString();
      } catch {
        return { response, finalUrl: currentUrl };
      }
      hops++;
    } else {
      return { response, finalUrl: currentUrl };
    }
  }

  // Exceeded max hops
  return null;
}

export type LinkDisposition =
  | 'ALIVE'
  | 'DEAD_ENDPOINT'
  | 'CHALLENGE_PAGE'
  | 'RATE_LIMITED'
  | 'TRANSIENT'
  | 'REDIRECTED_OR_STALE';

export interface DetailedLinkStatus {
  active: boolean;
  disposition: LinkDisposition;
  status?: number;
  error?: string;
  finalUrl?: string;
  isChallengePage?: boolean;
}

/**
 * Detects whether a 403/503 response is a bot/Cloudflare challenge page rather than a dead link.
 */
export function detectChallengePage(
  status: number,
  headers?: any,
  bodyText = ''
): boolean {
  if (status !== 403 && status !== 503) {
    return false;
  }

  if (headers) {
    let server = '';
    let hasCfRay = false;
    let hasCfMitigated = false;

    if (typeof headers.get === 'function') {
      server = headers.get('server')?.toLowerCase() || '';
      hasCfRay = headers.has('cf-ray') || headers.has('CF-Ray') || !!headers.get('cf-ray');
      hasCfMitigated = headers.has('cf-mitigated') || !!headers.get('cf-mitigated');
    } else if (typeof headers === 'object') {
      server = String(headers['server'] || headers['Server'] || '').toLowerCase();
      hasCfRay = 'cf-ray' in headers || 'CF-Ray' in headers || 'cf_ray' in headers;
      hasCfMitigated = 'cf-mitigated' in headers;
    }

    if (server.includes('cloudflare') || hasCfRay || hasCfMitigated) {
      return true;
    }
  }

  const lowerText = (bodyText || '').toLowerCase();
  const challengeIndicators = [
    'just a moment...',
    'attention required!',
    'cloudflare',
    'security check',
    'verify you are human',
    'hcaptcha',
    'turnstile',
    'ddos protection',
  ];

  return challengeIndicators.some((indicator) => lowerText.includes(indicator));
}

/**
 * Known third-party job aggregators, scraping boards, and search indexing portals
 * that must be rejected outright in favor of authentic employer application URLs.
 */
export const KNOWN_JOB_AGGREGATOR_DOMAINS: readonly string[] = [
  'ziprecruiter.com',
  'indeed.com',
  'theladders.com',
  'simplyhired.com',
  'monster.com',
  'glassdoor.com',
  'remoterocketship.com',
  'talent.com',
  'jobsearch.com',
  'jobrapido.com',
  'jooble.org',
  'nexxt.com',
  'careerbuilder.com',
  'snagajob.com',
  'dice.com',
  'adzuna.com',
  'salary.com',
  'comparably.com',
  'levels.fyi',
  'lensa.com',
  'geebo.com',
  'linkup.com',
  'handshake.com',
  'builtin.com',
  'workable.com/jobs',
];

/**
 * Determines whether a given URL points to a third-party aggregator or scraping site.
 */
export function isJobAggregatorUrl(urlStr: string): boolean {
  if (!urlStr) return false;
  try {
    const parsed = new URL(urlStr);
    const host = parsed.hostname.toLowerCase();
    return KNOWN_JOB_AGGREGATOR_DOMAINS.some(
      (domain) => host === domain || host.endsWith('.' + domain)
    );
  } catch {
    return false;
  }
}

/**
 * Determines whether a URL is a generic careers landing page, search portal, or root board
 * rather than an authentic, deep requisition application link for a specific role.
 */
export function isGenericCareersLandingPage(urlStr: string): boolean {
  if (!urlStr) return true;
  try {
    const parsed = new URL(urlStr);
    const host = parsed.hostname.toLowerCase();
    const pathname = parsed.pathname.toLowerCase().replace(/\/+$/, '');
    const segments = pathname.split('/').filter(Boolean);

    // 1. Dedicated careers or job portal subdomains / hosts
    const isCareersHost =
      host.startsWith('jobs.') ||
      host.startsWith('careers.') ||
      host.startsWith('careers-') ||
      host.includes('job-boards.') ||
      host.includes('boards.greenhouse.io') ||
      host.includes('jobs.ashbyhq.com') ||
      host.includes('jobs.lever.co') ||
      host.includes('myworkdayjobs.com') ||
      host.includes('smartrecruiters.com') ||
      host.includes('icims.com');

    if (isCareersHost) {
      // Empty pathname or root on careers subdomain (e.g., jobs.netflix.com/)
      if (segments.length === 0) return true;

      // Single generic section on careers host (e.g., jobs.netflix.com/search, careers.google.com/jobs)
      if (
        segments.length === 1 &&
        ['en', 'en-us', 'jobs', 'careers', 'search', 'openings', 'positions', 'find', 'all-jobs'].includes(segments[0])
      ) {
        return true;
      }

      // Locale + generic section (e.g., jobs.apple.com/en-us/search)
      if (
        segments.length === 2 &&
        ['en', 'en-us'].includes(segments[0]) &&
        ['jobs', 'careers', 'search', 'openings', 'positions', 'find', 'all-jobs'].includes(segments[1])
      ) {
        return true;
      }

      // For standard ATS boards like boards.greenhouse.io/company, 1 segment is just the board, not a job
      if (
        (host.includes('greenhouse.io') || host.includes('ashbyhq.com') || host.includes('lever.co')) &&
        segments.length <= 1
      ) {
        return true;
      }
    }

    // 2. Generic exact paths on standard corporate domains (e.g., openai.com/careers)
    const genericExactPaths = [
      '',
      '/careers',
      '/jobs',
      '/join-us',
      '/working-at',
      '/work-with-us',
      '/work-at',
      '/openings',
      '/positions',
      '/careers/all',
      '/careers/search',
      '/careers/jobs',
      '/careers/open-roles',
      '/careers/open-positions',
      '/careers/opportunities',
      '/jobs/search',
      '/jobs/all',
      '/about/careers',
      '/about/jobs',
      '/company/careers',
      '/company/jobs',
    ];

    if (genericExactPaths.includes(pathname)) {
      return true;
    }

    // 3. Trailing generic path markers
    if (
      pathname.endsWith('/careers') ||
      pathname.endsWith('/jobs') ||
      pathname.endsWith('/join-us') ||
      pathname.endsWith('/working-at') ||
      pathname.endsWith('/careers/search') ||
      pathname.endsWith('/jobs/search')
    ) {
      return true;
    }

    return false;
  } catch {
    return true;
  }
}

/**
 * Checks the status and disposition of a job link against the closed taxonomy.
 */
export async function checkLinkDisposition(
  url: string,
  options?: {
    expectedTitle?: string;
    expectedCompany?: string;
  }
): Promise<DetailedLinkStatus> {
  if (!url) {
    return { active: false, disposition: 'DEAD_ENDPOINT', error: 'Empty URL' };
  }

  // Pre-fetch guard 1: Reject known third-party job aggregators / scrapers immediately
  if (isJobAggregatorUrl(url)) {
    return {
      active: false,
      disposition: 'REDIRECTED_OR_STALE',
      error: `Third-party job aggregator URL rejected: ${url}`,
      finalUrl: url,
    };
  }

  // Pre-fetch guard 2: Reject generic careers landing pages without a specific job requisition
  if (isGenericCareersLandingPage(url)) {
    return {
      active: false,
      disposition: 'REDIRECTED_OR_STALE',
      error: `Generic careers landing page URL rejected (no specific requisition): ${url}`,
      finalUrl: url,
    };
  }

  try {
    const headResult = await fetchWithRedirectGuard(url, {
      method: 'HEAD',
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/91.0.4472.124 Safari/537.36',
      },
    });

    if (!headResult) {
      return {
        active: false,
        disposition: 'DEAD_ENDPOINT',
        error: 'Invalid, restricted, or excessive redirect URL',
      };
    }

    let { response, finalUrl } = headResult;

    // Handle 405/403/503 fallback to GET
    if (response.status === 405 || response.status === 403 || response.status === 503) {
      const getResult = await fetchWithRedirectGuard(finalUrl, {
        method: 'GET',
        headers: {
          'User-Agent':
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/91.0.4472.124 Safari/537.36',
        },
      });

      if (getResult) {
        response = getResult.response;
        finalUrl = getResult.finalUrl;
      }
    }

    const status = response.status;

    if (status === 404 || status === 410) {
      return { active: false, disposition: 'DEAD_ENDPOINT', status, finalUrl };
    }

    if (status === 429) {
      return { active: false, disposition: 'RATE_LIMITED', status, finalUrl };
    }

    if (status >= 500 && status !== 503) {
      return { active: false, disposition: 'TRANSIENT', status, finalUrl };
    }

    // Check challenge page on 403 / 503
    if (status === 403 || status === 503) {
      let body = '';
      try {
        if (typeof response.text === 'function') {
          body = await response.text();
        }
      } catch {
        // ignore text read failure
      }
      if (detectChallengePage(status, response.headers, body)) {
        return {
          active: true,
          disposition: 'CHALLENGE_PAGE',
          status,
          finalUrl,
          isChallengePage: true,
        };
      }
      return { active: false, disposition: 'DEAD_ENDPOINT', status, finalUrl };
    }

    if (response.ok) {
      // Post-fetch guard 1: Reject if final redirect target resolved to an aggregator
      if (isJobAggregatorUrl(finalUrl)) {
        return {
          active: false,
          disposition: 'REDIRECTED_OR_STALE',
          status,
          finalUrl,
          error: `Redirected to third-party job aggregator domain: ${finalUrl}`,
        };
      }

      // Post-fetch guard 2: Reject if final redirect target resolved to a generic careers landing page
      if (isGenericCareersLandingPage(finalUrl)) {
        return {
          active: false,
          disposition: 'REDIRECTED_OR_STALE',
          status,
          finalUrl,
          error: `Resolved or redirected to generic careers landing page: ${finalUrl}`,
        };
      }

      return { active: true, disposition: 'ALIVE', status, finalUrl };
    }

    return { active: false, disposition: 'DEAD_ENDPOINT', status, finalUrl };
  } catch (error: any) {
    console.error(`Link check failed for ${url}:`, error.message);
    return {
      active: false,
      disposition: 'DEAD_ENDPOINT',
      error: error.message,
    };
  }
}

/**
 * Utility to check the status of job application links with redirect support.
 */
export async function checkLinkStatus(
  url: string,
): Promise<{ active: boolean; status?: number; error?: string; finalUrl?: string }> {
  if (!url) return { active: false, error: 'Empty URL' };

  const detailed = await checkLinkDisposition(url);
  return {
    active: detailed.active,
    status: detailed.status,
    error: detailed.error,
    finalUrl: detailed.finalUrl,
  };
}

/**
 * Heuristic check to see if page content suggests a 404 even if status is 200.
 * Preserves rate limits (429) and challenge pages (403/503) as indeterminate active.
 * Checks for SPA null posting states and destination title presence.
 */
export async function isLinkTrulyActive(
  url: string,
  expectedTitle?: string,
  expectedCompany?: string
): Promise<{ active: boolean; reason?: string; isIndeterminate?: boolean }> {
  const detailed = await checkLinkDisposition(url);

  // Preserve rate-limited or challenge-guarded endpoints as active/indeterminate to prevent false closures
  if (
    detailed.disposition === 'RATE_LIMITED' ||
    detailed.disposition === 'CHALLENGE_PAGE' ||
    detailed.disposition === 'TRANSIENT'
  ) {
    return {
      active: true,
      isIndeterminate: true,
      reason: 'Temporary verification hurdle (rate limit or bot challenge). Preserved as active.',
    };
  }

  if (!detailed.active) {
    return {
      active: false,
      reason:
        detailed.error ||
        (detailed.status === 404
          ? 'Page not found (404)'
          : `Connection error: ${detailed.error || detailed.status}`),
    };
  }

  const targetUrl = detailed.finalUrl || url;

  try {
    const result = await fetchWithRedirectGuard(targetUrl, {
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/91.0.4472.124 Safari/537.36',
      },
    });

    if (!result) {
      return {
        active: true,
        isIndeterminate: true,
        reason: 'Temporary verification hurdle: redirect or connection dropped during content check. Preserved as active.',
      };
    }

    if (!result.response.ok) {
      const status = result.response.status;
      if (status === 404 || status === 410) {
        return { active: false, reason: `Page not found (${status})` };
      }
      return {
        active: true,
        isIndeterminate: true,
        reason: `Temporary verification hurdle: HTTP ${status} during content read. Preserved as active.`,
      };
    }

    const text = await result.response.text();
    const lowerText = text.toLowerCase();

    const deadKeywords = [
      'page not found',
      'job no longer active',
      'this job is no longer available',
      '404 error',
      'no longer active',
      'position has been filled',
      'no longer accepting applications',
      'this posting has expired',
      'this job has expired',
      'this opening has been closed',
    ];

    for (const keyword of deadKeywords) {
      if (lowerText.includes(keyword)) {
        return { active: false, reason: `Link is active but content says: "${keyword}"` };
      }
    }

    // Evaluate expected title presence (used for soft-404 and two-signal SPA verification)
    let isTitlePresent = false;
    const hasExpectedTitle = Boolean(expectedTitle && expectedTitle.trim().length > 0);

    if (hasExpectedTitle) {
      const normalizePunctuation = (str: string) =>
        str
          .toLowerCase()
          .replace(/[“’”"«»']/g, ' ')
          .replace(/[—–]/g, ' ')
          .replace(/&amp;/g, '&')
          .replace(/&nbsp;/g, ' ')
          .trim();

      const cleanExpected = normalizePunctuation(expectedTitle!);
      const cleanBody = normalizePunctuation(lowerText);

      if (cleanBody.includes(cleanExpected)) {
        isTitlePresent = true;
      } else {
        const tokens = cleanExpected
          .split(/[\s\-_/,]+/)
          .map((t) => t.trim())
          .filter((t) => t.length > 2);
        const foundTokens = tokens.filter((t) => cleanBody.includes(t));
        if (tokens.length > 0 && foundTokens.length > 0) {
          isTitlePresent = true;
        }
      }
    }

    // SPA Null Posting state checks (Ashby, Workday, custom React/Vue portals)
    const spaNullTokens = [
      '"posting":null',
      '"posting": null',
      'posting: null',
      '"job":null',
      '"job": null',
      'job: null',
      'window.__appdata = { posting: null }',
    ];

    const hasSpaNullToken = spaNullTokens.some((token) => lowerText.includes(token));

    if (hasSpaNullToken) {
      // Two-signal agreement rule:
      // If expectedTitle was provided and is present on the page, the null token is an unrelated
      // inline script or widget state — keep active!
      // If expectedTitle is absent or was not provided, null-token signifies requisition is closed.
      if (hasExpectedTitle && isTitlePresent) {
        // Active: Title matched in rendered body despite embedded null-state snippet
      } else {
        return { active: false, reason: 'Requisition state is null (posting closed or filled)' };
      }
    }

    // Soft-404 check: if expected title was provided and completely absent
    if (hasExpectedTitle && !isTitlePresent) {
      if (expectedCompany && expectedCompany.trim().length > 0) {
        const compLower = expectedCompany.toLowerCase().trim();
        const hasCompany = lowerText.includes(compLower);
        if (!hasCompany) {
          return {
            active: false,
            reason: `Neither requisition title "${expectedTitle}" nor company "${expectedCompany}" found on destination page`,
          };
        }
      }
      return {
        active: false,
        reason: `Requisition title "${expectedTitle}" not found on destination page`,
      };
    }

    return { active: true };
  } catch (e: any) {
    return {
      active: true,
      isIndeterminate: true,
      reason: `Temporary verification hurdle reading content (${e.message}). Preserved as active.`,
    };
  }
}


