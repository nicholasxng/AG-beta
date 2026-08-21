// Node-only — relies on undici exposing Location on manual-redirect responses;
// would silently break in a browser bundle (opaque-redirect).

import dns from 'dns';
import { promisify } from 'util';
import { isMockEnv } from '../config/env.ts';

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

/**
 * Utility to check the status of job application links with redirect support.
 */
export async function checkLinkStatus(
  url: string,
): Promise<{ active: boolean; status?: number; error?: string; finalUrl?: string }> {
  if (!url) return { active: false, error: 'Empty URL' };

  try {
    const headResult = await fetchWithRedirectGuard(url, {
      method: 'HEAD',
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/91.0.4472.124 Safari/537.36',
      },
    });

    if (!headResult) {
      return { active: false, error: 'Invalid, restricted, or excessive redirect URL' };
    }

    const { response, finalUrl } = headResult;

    if (response.status === 404) {
      return { active: false, status: 404, finalUrl };
    }

    // Some sites return 405 or 403 for HEAD, try GET fallback from final resolved URL
    if (response.status === 405 || response.status === 403) {
      const getResult = await fetchWithRedirectGuard(finalUrl, {
        method: 'GET',
        headers: {
          'User-Agent':
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/91.0.4472.124 Safari/537.36',
        },
      });

      if (!getResult) {
        return { active: false, error: 'Invalid or restricted redirect on GET fallback' };
      }

      return {
        active: getResult.response.ok,
        status: getResult.response.status,
        finalUrl: getResult.finalUrl,
      };
    }

    return { active: response.ok, status: response.status, finalUrl };
  } catch (error: any) {
    console.error(`Link check failed for ${url}:`, error.message);
    return { active: false, error: error.message };
  }
}

/**
 * Heuristic check to see if page content suggests a 404 even if status is 200.
 */
export async function isLinkTrulyActive(
  url: string,
): Promise<{ active: boolean; reason?: string }> {
  const statusCheck = await checkLinkStatus(url);
  if (!statusCheck.active)
    return {
      active: false,
      reason:
        statusCheck.status === 404
          ? 'Page not found (404)'
          : `Connection error: ${statusCheck.error || statusCheck.status}`,
    };

  const targetUrl = statusCheck.finalUrl || url;

  try {
    const result = await fetchWithRedirectGuard(targetUrl, {
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/91.0.4472.124 Safari/537.36',
      },
    });

    if (!result || !result.response.ok) {
      return { active: false, reason: 'Failed to verify content after redirects' };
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
    ];

    for (const keyword of deadKeywords) {
      if (lowerText.includes(keyword)) {
        return { active: false, reason: `Link is active but content says: "${keyword}"` };
      }
    }

    return { active: true };
  } catch (e: any) {
    return { active: false, reason: `Failed to verify content: ${e.message}` };
  }
}
