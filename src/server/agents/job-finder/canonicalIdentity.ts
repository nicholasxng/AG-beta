import crypto from 'crypto';
import { SeniorityLevel } from '../../../shared/types.js';

/**
 * Normalizes company names by lowercasing, stripping punctuation and removing corporate legal entity suffixes.
 */
export function normalizeCompany(company: string): string {
  if (!company) return 'unknown';

  let norm = company.trim().toLowerCase();

  // Strip corporate entity suffixes
  norm = norm.replace(/,\s*(inc\.?|llc\.?|ltd\.?|corp\.?|corporation|co\.?|pbc\.?|gmbh|plc)$/i, '');
  norm = norm.replace(/\b(inc\.?|llc\.?|ltd\.?|corp\.?|corporation|pbc\.?|gmbh|plc)$/i, '');

  // Strip punctuation except alphanumeric and space
  norm = norm.replace(/[^\w\s]/g, ' ');

  // Collapse multiple spaces
  norm = norm.replace(/\s+/g, ' ').trim();

  return norm || 'unknown';
}

/**
 * Normalizes title string, expands common abbreviations, and extracts canonical seniority level.
 */
export function normalizeTitle(title: string): { normalizedTitle: string; level: SeniorityLevel } {
  if (!title) {
    return { normalizedTitle: 'unknown', level: 'unspecified' };
  }

  let norm = title.trim().toLowerCase();

  // Expand common industry abbreviations at word boundaries
  const expansions: Array<[RegExp, string]> = [
    [/\bsr\.?\b/g, 'senior'],
    [/\bjr\.?\b/g, 'junior'],
    [/\bswe\b/g, 'software engineer'],
    [/\bsde\b/g, 'software development engineer'],
    [/\beng\b/g, 'engineer'],
    [/\bdev\b/g, 'developer'],
    [/\bmgr\b/g, 'manager'],
    [/\bdir\b/g, 'director'],
    [/\bvp\b/g, 'vice president'],
    [/\bprin\.?\b/g, 'principal'],
    [/\barch\.?\b/g, 'architect'],
    [/\bqa\b/g, 'quality assurance'],
    [/\bml\b/g, 'machine learning'],
    [/\bai\b/g, 'artificial intelligence'],
    [/\bfs\b/g, 'full stack'],
    [/\bbe\b/g, 'backend'],
    [/\bfe\b/g, 'frontend'],
  ];

  for (const [regex, replacement] of expansions) {
    norm = norm.replace(regex, replacement);
  }

  // Extract seniority level based on ratified table (data-model.md §2.1 & research.md A6)
  let level: SeniorityLevel = 'unspecified';

  if (/\b(principal|distinguished|fellow)\b/i.test(norm)) {
    level = 'principal';
  } else if (/\bstaff\b/i.test(norm)) {
    level = 'staff';
  } else if (/\b(lead|tech lead|team lead)\b/i.test(norm)) {
    level = 'lead';
  } else if (/\b(senior|iv|level [4-6]|l[4-6])\b/i.test(norm)) {
    level = 'senior';
  } else if (/\b(mid|intermediate|ii|iii|level [2-3]|l[2-3])\b/i.test(norm)) {
    level = 'mid';
  } else if (/\b(junior|entry|i|associate|intern|internship|level 1|l1)\b/i.test(norm)) {
    level = 'junior';
  }

  // Clean punctuation and collapse spaces
  norm = norm.replace(/[^\w\s]/g, ' ');
  norm = norm.replace(/\s+/g, ' ').trim();

  return {
    normalizedTitle: norm || 'unknown',
    level,
  };
}

/**
 * Normalizes location strings or objects.
 */
export function normalizeLocation(
  location?: string | { city?: string; state?: string; country?: string; isRemote?: boolean; arrangement?: string }
): string {
  if (!location) return 'unspecified';

  if (typeof location === 'object') {
    if (location.isRemote || location.arrangement === 'remote') {
      return 'remote';
    }
    const parts = [location.city, location.state, location.country].filter(Boolean);
    if (parts.length === 0) {
      return location.isRemote ? 'remote' : 'unspecified';
    }
    return normalizeLocation(parts.join(' '));
  }

  let norm = location.trim().toLowerCase();
  if (/\bremote\b/i.test(norm)) {
    return 'remote';
  }

  norm = norm.replace(/[^\w\s]/g, ' ');
  norm = norm.replace(/\s+/g, ' ').trim();

  return norm || 'unspecified';
}

/**
 * Normalizes requisition IDs or URLs by removing query parameters, hash fragments, and trailing slashes.
 */
export function normalizeReqOrUrl(reqId?: string, url?: string): string {
  if (reqId && reqId.trim()) {
    return reqId.trim().toLowerCase();
  }

  if (url && url.trim()) {
    try {
      const parsed = new URL(url.trim());
      // Strip hash and trailing slash from pathname
      const cleanPath = parsed.pathname.replace(/\/+$/, '');
      return `${parsed.origin}${cleanPath}`.toLowerCase();
    } catch {
      // Fallback for malformed URLs
      return url
        .split('?')[0]
        .split('#')[0]
        .replace(/\/+$/, '')
        .trim()
        .toLowerCase();
    }
  }

  return 'unknown';
}

export interface CanonicalIdentityInput {
  company: string;
  title: string;
  location?: any;
  reqId?: string;
  url?: string;
  level?: SeniorityLevel;
}

/**
 * Computes the deterministic SHA-256 canonical identity hash for a job posting.
 * Under A6 / FR-015, this is calculated purely from:
 *   company + normalizedTitle + level + location + reqId/url
 * Note: candidateId is intentionally omitted so identity is universal.
 */
export function computeCanonicalIdentityHash(input: CanonicalIdentityInput): string {
  const company = normalizeCompany(input.company);
  const { normalizedTitle, level: extractedLevel } = normalizeTitle(input.title);
  const level = input.level && input.level !== 'unspecified' ? input.level : extractedLevel;
  const location = normalizeLocation(input.location);
  const reqOrUrl = normalizeReqOrUrl(input.reqId, input.url);

  const tuple = `${company}:${normalizedTitle}:${level}:${location}:${reqOrUrl}`;
  return crypto.createHash('sha256').update(tuple).digest('hex');
}
