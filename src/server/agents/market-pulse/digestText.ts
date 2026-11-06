import crypto from 'crypto';
import type { ExaSearchResult } from '../../lib/search/types';

export const MAX_DIGEST_CHAT_TURNS = 16;
export const MAX_TURN_CHARS = 400;

export interface RawDigestChatMessage {
  id?: string;
  sender: 'user' | 'coach';
  text: string;
  timestamp?: string;
  jobContext?: unknown;
  articleContext?: unknown;
}

export interface SanitizedDigestTurn {
  turnIndex: number;
  sender: 'user' | 'coach';
  text: string;
}

export interface CandidateArticleSource {
  title: string;
  url: string;
  canonicalUrl: string;
  source: string;
  publishedDate: string | null;
  excerpt: string;
}

const UNTRUSTED_DELIMITER_TAGS_REGEX =
  /<\s*\/?\s*(?:UNTRUSTED_EXTERNAL_WEB_CONTENT|untrusted_external_content|ACTIVE_ARTICLE_CONTEXT|ACTIVE_JOB_CONTEXT|SANITIZED_CHAT_TURNS|GROUNDING_RULES|DIGEST_BRIEF)(?:\s+[^>]*)?>/gi;

const TRACKING_QUERY_PARAMS = new Set([
  'fbclid',
  'gclid',
  'mc_cid',
  'mc_eid',
  'ref',
  'ref_src',
  'ito',
  'cmpid',
  'ocid',
  'smid',
  's',
  'mkt_tok',
  'igshid',
]);

const EXCLUDED_DOMAIN_PATTERNS = [
  /^https?:\/\/(?:[^/]+\.)?linkedin\.com\/(?:in|pub|jobs)\//i,
  /^https?:\/\/(?:[^/]+\.)?(?:twitter|x)\.com\//i,
  /^https?:\/\/(?:[^/]+\.)?facebook\.com\//i,
  /^https?:\/\/(?:[^/]+\.)?instagram\.com\//i,
  /^https?:\/\/(?:[^/]+\.)?boards\.greenhouse\.io\b/i,
  /^https?:\/\/(?:[^/]+\.)?job-boards\.greenhouse\.io\b/i,
  /^https?:\/\/(?:[^/]+\.)?jobs\.lever\.co\b/i,
  /^https?:\/\/(?:[^/]+\.)?jobs\.ashbyhq\.com\b/i,
  /^https?:\/\/(?:[^/]+\.)?myworkdayjobs\.com\b/i,
  /^https?:\/\/(?:[^/]+\.)?apply\.workable\.com\b/i,
  /^https?:\/\/(?:[^/]+\.)?jobs\.smartrecruiters\.com\b/i,
];


/**
 * Strips opening and closing untrusted XML delimiter tags case-insensitively
 * so external web content or persisted fields cannot break out of prompt fences.
 */
export function sanitizeUntrustedWebText(raw: string): string {
  if (!raw) return '';
  return raw
    .replace(UNTRUSTED_DELIMITER_TAGS_REGEX, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Sanitizes recent candidate chat messages for digest interest inference and curation.
 * Excludes synthetic 1-click jobContext and articleContext starter turns so only real
 * user or coach conversation turns influence interest inference and turn-index grounding.
 */
export function sanitizeChatTranscriptForDigest(
  rawMessages: RawDigestChatMessage[] | undefined | null
): SanitizedDigestTurn[] {
  if (!Array.isArray(rawMessages) || rawMessages.length === 0) {
    return [];
  }

  const filtered = rawMessages.filter((msg) => {
    if (!msg || typeof msg.text !== 'string') return false;
    if (msg.jobContext != null || msg.articleContext != null) return false;
    const cleaned = sanitizeUntrustedWebText(msg.text);
    return cleaned.length > 0;
  });

  const recent = filtered.slice(-MAX_DIGEST_CHAT_TURNS);
  return recent.map((msg, idx) => ({
    turnIndex: idx + 1,
    sender: msg.sender === 'coach' ? 'coach' : 'user',
    text: sanitizeUntrustedWebText(msg.text).slice(0, MAX_TURN_CHARS),
  }));
}

/**
 * Normalizes an article URL for within-edition and 7-day rolling deduplication.
 * Returns null if the URL is malformed or does not use http/https.
 */
export function canonicalizeArticleUrl(rawUrl: string): string | null {
  if (!rawUrl || typeof rawUrl !== 'string') return null;
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return null;
    }

    parsed.hostname = parsed.hostname.toLowerCase().replace(/^www\./, '');
    parsed.hash = '';

    const keysToDelete: string[] = [];
    parsed.searchParams.forEach((_value, key) => {
      const lowerKey = key.toLowerCase();
      if (lowerKey.startsWith('utm_') || TRACKING_QUERY_PARAMS.has(lowerKey)) {
        keysToDelete.push(key);
      }
    });
    for (const k of keysToDelete) {
      parsed.searchParams.delete(k);
    }
    parsed.searchParams.sort();

    if (parsed.pathname.length > 1) {
      parsed.pathname = parsed.pathname.replace(/\/+$/, '');
    }

    const formatted = parsed.toString();
    // Strip trailing slash on bare root if pathname is '/' and no query string
    if (parsed.pathname === '/' && !parsed.search) {
      return formatted.replace(/\/$/, '');
    }
    return formatted;
  } catch {
    return null;
  }
}

function isExcludedSourceUrl(url: string): boolean {
  return EXCLUDED_DOMAIN_PATTERNS.some((pattern) => pattern.test(url));
}

function normalizePublishedDate(rawDate?: string): string | null {
  if (!rawDate || typeof rawDate !== 'string') return null;
  const parsed = new Date(rawDate);
  if (Number.isNaN(parsed.getTime())) return null;
  return parsed.toISOString();
}

/**
 * Filters out non-editorial URLs, short snippets (<80 chars), and duplicates
 * against both the current batch and the 7-day rolling canonical URL set.
 */
export function filterAndDedupeSources(
  sources: ExaSearchResult[],
  seenCanonicalUrls: ReadonlySet<string> = new Set()
): CandidateArticleSource[] {
  if (!Array.isArray(sources) || sources.length === 0) return [];

  const batchSeen = new Set<string>();
  const accepted: CandidateArticleSource[] = [];

  for (const item of sources) {
    if (!item || typeof item.url !== 'string') continue;
    const canonicalUrl = canonicalizeArticleUrl(item.url);
    if (!canonicalUrl) continue;
    if (isExcludedSourceUrl(canonicalUrl)) continue;
    if (seenCanonicalUrls.has(canonicalUrl) || batchSeen.has(canonicalUrl)) continue;

    const cleanTitle = sanitizeUntrustedWebText(item.title || '');
    const cleanText = sanitizeUntrustedWebText(item.text || '');
    if (cleanTitle.length < 5 || cleanText.length < 80) continue;

    let domain: string;
    try {
      domain = new URL(canonicalUrl).hostname.toLowerCase().replace(/^www\./, '');
    } catch {
      continue;
    }

    batchSeen.add(canonicalUrl);
    accepted.push({
      title: cleanTitle.slice(0, 220),
      url: canonicalUrl,
      canonicalUrl,
      source: domain,
      publishedDate: normalizePublishedDate(item.publishedDate),
      excerpt: cleanText.slice(0, 280),
    });
  }

  return accepted;
}

/** Deterministic, collision-resistant article id derived from the edition and canonical URL. */
export function buildDeterministicArticleId(editionId: string, canonicalUrl: string): string {
  const cleanEdition = editionId.replace(/[^a-zA-Z0-9]/g, '').slice(-8) || 'ed000000';
  const urlHash8 = crypto.createHash('sha256').update(canonicalUrl).digest('hex').slice(0, 8);
  return `art-${cleanEdition}-${urlHash8}`;
}
