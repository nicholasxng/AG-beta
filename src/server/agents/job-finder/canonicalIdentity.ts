import crypto from 'crypto';
import { SeniorityLevel } from '../../../shared/types';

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

export interface ParsedLocation {
  city?: string;
  state?: string;
  country?: string;
  isRemote: boolean;
  arrangement: 'remote' | 'hybrid' | 'onsite';
}

const COUNTRY_LOOKUP: Record<string, string> = {
  us: 'US',
  usa: 'US',
  'united states': 'US',
  uk: 'UK',
  gb: 'UK',
  'great britain': 'UK',
  'united kingdom': 'UK',
  ca: 'CA',
  canada: 'CA',
  au: 'AU',
  australia: 'AU',
  de: 'DE',
  germany: 'DE',
  fr: 'FR',
  france: 'FR',
  in: 'IN',
  india: 'IN',
  sg: 'SG',
  singapore: 'SG',
  nl: 'NL',
  netherlands: 'NL',
  ie: 'IE',
  ireland: 'IE',
  jp: 'JP',
  japan: 'JP',
  ch: 'CH',
  switzerland: 'CH',
  se: 'SE',
  sweden: 'SE',
  es: 'ES',
  spain: 'ES',
  it: 'IT',
  italy: 'IT',
  br: 'BR',
  brazil: 'BR',
  il: 'IL',
  israel: 'IL',
  pl: 'PL',
  poland: 'PL',
  nz: 'NZ',
  'new zealand': 'NZ',
};

const US_STATES = new Set([
  'al', 'ak', 'az', 'ar', 'ca', 'co', 'ct', 'de', 'fl', 'ga', 'hi', 'id', 'il',
  'in', 'ia', 'ks', 'ky', 'la', 'me', 'md', 'ma', 'mi', 'mn', 'ms', 'mo', 'mt',
  'ne', 'nv', 'nh', 'nj', 'nm', 'ny', 'nc', 'nd', 'oh', 'ok', 'or', 'pa', 'ri',
  'sc', 'sd', 'tn', 'tx', 'ut', 'vt', 'va', 'wa', 'wv', 'wi', 'wy', 'dc',
]);

const CA_PROVINCES = new Set([
  'on', 'bc', 'ab', 'qc', 'mb', 'sk', 'ns', 'nb', 'nl', 'pe', 'nt', 'yt', 'nu',
]);

const KNOWN_US_CITY_STATES: Record<string, string> = {
  'san francisco': 'CA',
  'san jose': 'CA',
  'los angeles': 'CA',
  'san diego': 'CA',
  'mountain view': 'CA',
  'sunnyvale': 'CA',
  'palo alto': 'CA',
  'menlo park': 'CA',
  'cupertino': 'CA',
  'oakland': 'CA',
  'seattle': 'WA',
  'bellevue': 'WA',
  'redmond': 'WA',
  'new york': 'NY',
  'new york city': 'NY',
  'nyc': 'NY',
  'brooklyn': 'NY',
  'austin': 'TX',
  'dallas': 'TX',
  'houston': 'TX',
  'chicago': 'IL',
  'boston': 'MA',
  'cambridge': 'MA',
  'denver': 'CO',
  'boulder': 'CO',
  'atlanta': 'GA',
  'washington': 'DC',
};

/**
 * Decomposes a raw ATS location string into structured city/state/country components.
 */
export function parseLocationString(
  rawLocation?: string,
  explicitArrangement?: string
): ParsedLocation {
  if (!rawLocation || typeof rawLocation !== 'string' || !rawLocation.trim()) {
    const isRemote = explicitArrangement === 'remote';
    const arrangement = isRemote
      ? 'remote'
      : explicitArrangement === 'hybrid'
        ? 'hybrid'
        : 'onsite';
    return { isRemote, arrangement };
  }

  const raw = rawLocation.trim();
  const lower = raw.toLowerCase();
  const hasRemoteToken = /\bremote\b/i.test(lower) || explicitArrangement === 'remote';
  const hasHybridToken = /\bhybrid\b/i.test(lower) || explicitArrangement === 'hybrid';

  const arrangement: 'remote' | 'hybrid' | 'onsite' = hasRemoteToken
    ? 'remote'
    : hasHybridToken
      ? 'hybrid'
      : 'onsite';

  // Strip parenthesized annotations like "(Remote)" or "(Hybrid)"
  const cleaned = raw
    .replace(/\s*\([^)]*remote[^)]*\)/gi, '')
    .replace(/\s*\([^)]*hybrid[^)]*\)/gi, '')
    .replace(/\s*-\s*remote/gi, '')
    .replace(/\s*-\s*hybrid/gi, '')
    .trim();

  // Split on commas or slashes
  const segments = cleaned
    .split(/[,/]/)
    .map((s) => s.trim())
    .filter((s) => s.length > 0 && !/\bremote\b/i.test(s) && !/\bhybrid\b/i.test(s));

  let city: string | undefined;
  let state: string | undefined;
  let country: string | undefined;

  if (segments.length === 1) {
    const seg0Lower = segments[0].toLowerCase();
    if (COUNTRY_LOOKUP[seg0Lower]) {
      country = COUNTRY_LOOKUP[seg0Lower];
    } else {
      city = segments[0];
    }
  } else if (segments.length === 2) {
    const seg0 = segments[0];
    const seg1 = segments[1];
    const seg0Lower = seg0.toLowerCase();
    const seg1Lower = seg1.toLowerCase();

    city = seg0;

    // Handle Country, City inversion (e.g., "US, San Francisco" or "UK, London")
    if (COUNTRY_LOOKUP[seg0Lower] && !COUNTRY_LOOKUP[seg1Lower] && !US_STATES.has(seg1Lower)) {
      country = COUNTRY_LOOKUP[seg0Lower];
      city = seg1;
      state = undefined;
    } else if (COUNTRY_LOOKUP[seg1Lower] && !US_STATES.has(seg1Lower)) {
      // Check if second segment is a recognized non-US country code (like 'UK', 'DE', 'FR', 'SG', 'AU')
      country = COUNTRY_LOOKUP[seg1Lower];
    } else if (US_STATES.has(seg1Lower)) {
      state = seg1.toUpperCase();
      country = 'US';
    } else if (CA_PROVINCES.has(seg1Lower)) {
      state = seg1.toUpperCase();
      country = 'CA';
    } else if (COUNTRY_LOOKUP[seg1Lower]) {
      country = COUNTRY_LOOKUP[seg1Lower];
    } else {
      state = seg1;
    }
  } else if (segments.length >= 3) {
    const seg0Lower = segments[0].toLowerCase();
    if (COUNTRY_LOOKUP[seg0Lower]) {
      country = COUNTRY_LOOKUP[seg0Lower];
      city = segments[1];
      state = segments[2];
    } else {
      city = segments[0];
      state = segments[1];
      const seg2Lower = segments[2].toLowerCase();
      country = COUNTRY_LOOKUP[seg2Lower] || segments[2];
    }
  }

  if (city && !state && (country === 'US' || !country)) {
    const cityLower = city.toLowerCase();
    if (KNOWN_US_CITY_STATES[cityLower]) {
      state = KNOWN_US_CITY_STATES[cityLower];
      country = 'US';
    }
  }

  return {
    city,
    state,
    country,
    isRemote: arrangement === 'remote',
    arrangement,
  };
}

/**
 * Normalizes location strings or objects.
 */
export function normalizeLocation(
  location?:
    | string
    | {
        city?: string;
        state?: string;
        country?: string;
        isRemote?: boolean;
        arrangement?: 'remote' | 'hybrid' | 'onsite' | string;
      }
): string {
  if (!location) return 'unspecified';

  if (typeof location === 'object') {
    const arrangement =
      location.arrangement || (location.isRemote ? 'remote' : 'onsite');

    let country = location.country;
    if (country) {
      const cl = country.trim().toLowerCase();
      if (cl === 'usa' || cl === 'united states') country = 'US';
      else if (cl === 'united kingdom' || cl === 'gb') country = 'UK';
    }

    // For standard US city/state locations, omit redundant "US" country to ensure
    // "San Francisco, CA, USA" matches "San Francisco, CA"
    const parts: string[] = [];
    if (location.city) parts.push(location.city);
    if (location.state) parts.push(location.state);
    if (
      country &&
      (!location.city || !location.state || (country !== 'US' && country !== 'USA'))
    ) {
      parts.push(country);
    }

    let baseNorm = '';
    if (parts.length > 0) {
      baseNorm = normalizeLocation(parts.join(' '));
    }

    if (!baseNorm || baseNorm === 'unspecified') {
      if (arrangement === 'remote' || location.isRemote) return 'remote';
      if (arrangement === 'hybrid') return 'hybrid';
      return 'unspecified';
    }

    if (arrangement === 'remote' || location.isRemote) {
      return baseNorm.includes('remote') ? baseNorm : `${baseNorm} remote`;
    }
    if (arrangement === 'hybrid') {
      return baseNorm.includes('hybrid') ? baseNorm : `${baseNorm} hybrid`;
    }

    return baseNorm;
  }

  let norm = location.trim().toLowerCase();
  const hasRemote = /\bremote\b/i.test(norm);
  const hasHybrid = /\bhybrid\b/i.test(norm);

  // Canonicalize country keywords
  norm = norm
    .replace(/\busa\b/g, 'us')
    .replace(/\bunited states\b/g, 'us')
    .replace(/\bunited kingdom\b/g, 'uk');

  // Clean punctuation and collapse spaces
  norm = norm.replace(/[^\w\s]/g, ' ');
  norm = norm
    .replace(/\b(true|false)\b/gi, '')
    .replace(/^\s*us\s+/gi, '')
    .replace(/\s+/g, ' ')
    .trim();

  if (!norm) {
    return 'unspecified';
  }

  if (hasRemote) {
    const withoutRemote = norm.replace(/\bremote\b/gi, '').replace(/\s+/g, ' ').trim();
    if (!withoutRemote) {
      return 'remote';
    }
    // Drop trailing redundant 'us' when preceded by a 2-letter state code
    const cleaned = withoutRemote.replace(/\b([a-z]{2})\s+us\b/g, '$1');
    return `${cleaned} remote`;
  }

  if (hasHybrid) {
    const withoutHybrid = norm.replace(/\bhybrid\b/gi, '').replace(/\s+/g, ' ').trim();
    if (!withoutHybrid) {
      return 'hybrid';
    }
    const cleaned = withoutHybrid.replace(/\b([a-z]{2})\s+us\b/g, '$1');
    return `${cleaned} hybrid`;
  }

  // Drop trailing redundant 'us' when preceded by a 2-letter state code
  norm = norm.replace(/\b([a-z]{2})\s+us\b/g, '$1');

  return norm;
}

const TRACKING_QUERY_PARAMS = new Set([
  'ref',
  'referer',
  'referrer',
  'source',
  'src',
  'gh_src',
  'lever-source',
  'lever-origin',
  'fbclid',
  'gclid',
  'msclkid',
  'mc_cid',
  'mc_eid',
  '_ga',
  '_gl',
  'campaign',
  'channel',
  'trk',
  'trackingid',
  'tracking_id',
]);

const REQUISITION_QUERY_PARAM_KEYS = new Set([
  'id',
  'jobid',
  'job_id',
  'gh_jid',
  'ashby_jid',
  'reqid',
  'req_id',
  'requisitionid',
  'requisition_id',
  'jid',
  'postingid',
  'posting_id',
  'positionid',
  'position_id',
  'openingid',
  'roleid',
  'vacancyid',
  'token',
]);

function isTrackingQueryParam(key: string): boolean {
  const lower = key.toLowerCase();
  return lower.startsWith('utm_') || TRACKING_QUERY_PARAMS.has(lower);
}

/**
 * Extracts an explicit requisition identifier from either `reqId` or requisition-identifying
 * query parameters on `url` (e.g., `?id=111`, `?gh_jid=222`, `?jobId=333`).
 */
export function extractExplicitReqId(reqId?: string, url?: string): string | null {
  if (reqId && reqId.trim()) {
    return reqId.trim().toLowerCase();
  }
  if (!url || !url.trim()) return null;
  try {
    const parsed = new URL(url.trim());
    const pairs: string[] = [];
    for (const [k, v] of parsed.searchParams.entries()) {
      const lowerKey = k.toLowerCase();
      if (REQUISITION_QUERY_PARAM_KEYS.has(lowerKey) && v.trim()) {
        pairs.push(`${lowerKey}=${v.trim().toLowerCase()}`);
      }
    }
    if (pairs.length > 0) {
      pairs.sort();
      return pairs.join('&');
    }
  } catch {
    // ignore malformed URL
  }
  return null;
}

/**
 * Normalizes requisition IDs or URLs by stripping tracking/marketing query parameters,
 * hash fragments, and trailing slashes while preserving requisition-identifying query parameters
 * (such as `?id=111`, `?gh_jid=222`, `?jobId=333`) sorted deterministically.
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
      const keptParams: Array<[string, string]> = [];
      for (const [key, value] of parsed.searchParams.entries()) {
        if (!isTrackingQueryParam(key) && value.trim() !== '') {
          keptParams.push([key.toLowerCase(), value.trim().toLowerCase()]);
        }
      }
      keptParams.sort((a, b) => (a[0] === b[0] ? a[1].localeCompare(b[1]) : a[0].localeCompare(b[0])));
      const querySuffix =
        keptParams.length > 0
          ? `?${keptParams.map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`).join('&')}`
          : '';
      return `${parsed.origin}${cleanPath}${querySuffix}`.toLowerCase();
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
