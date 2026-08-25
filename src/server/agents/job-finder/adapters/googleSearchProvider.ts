import { callLLM, callLLMWithResponse, LLMResponseResult } from '../../../lib/llm.js';
import { normalizeTitle, parseLocationString } from '../canonicalIdentity.js';
import { assertNoPIIOrThrow } from '../piiAssertion.js';
import { CandidateContextSnapshot, ListingCandidate } from '../types.js';
import logger from '../../../lib/logger.js';

export interface GroundingChunk {
  web?: {
    uri: string;
    title: string;
  };
}

/**
 * Extracts company name from an application or careers URL when not explicitly stated in prose.
 */
export function extractCompanyFromUrl(url: string): string {
  try {
    const parsed = new URL(url);
    const host = parsed.hostname.toLowerCase();
    const pathname = parsed.pathname;

    // Greenhouse: boards.greenhouse.io/{company}/jobs/... or job-boards.greenhouse.io/{company}/jobs/...
    if (host.includes('greenhouse.io')) {
      const match = pathname.match(/^\/(?:v1\/boards\/)?([^/]+)/);
      if (match && match[1]) {
        return capitalizeSlug(match[1]);
      }
    }

    // Lever: jobs.lever.co/{company}/...
    if (host.includes('lever.co')) {
      const match = pathname.match(/^\/([^/]+)/);
      if (match && match[1]) {
        return capitalizeSlug(match[1]);
      }
    }

    // Ashby: jobs.ashbyhq.com/{company}/...
    if (host.includes('ashbyhq.com')) {
      const match = pathname.match(/^\/([^/]+)/);
      if (match && match[1]) {
        return capitalizeSlug(match[1]);
      }
    }

    // Direct employer career domains: careers.google.com -> Google, jobs.apple.com -> Apple, stripe.com -> Stripe
    const parts = host.split('.');
    if (parts.length >= 2) {
      // Find candidate name from host (excluding generic prefixes like careers, jobs, www)
      const meaningfulParts = parts.filter(
        (p) => !['careers', 'jobs', 'www', 'apply', 'boards', 'com', 'org', 'io', 'ai', 'co', 'net', 'app'].includes(p)
      );
      if (meaningfulParts.length > 0) {
        return capitalizeSlug(meaningfulParts[0]);
      }
    }
  } catch {
    // Ignore URL parse errors
  }

  return 'Direct Employer';
}

function capitalizeSlug(slug: string): string {
  return slug
    .replace(/[^a-zA-Z0-9]/g, ' ')
    .split(' ')
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ');
}

/**
 * Extracts candidate listings from structured Google Search grounding chunks.
 */
export function extractCandidatesFromGroundingChunks(
  chunks: GroundingChunk[],
  fallbackLocation: string,
  retrievedAt: string
): ListingCandidate[] {
  const candidates: ListingCandidate[] = [];
  const seenUrls = new Set<string>();

  for (const chunk of chunks) {
    if (chunk.web?.uri && !seenUrls.has(chunk.web.uri)) {
      const url = chunk.web.uri;
      seenUrls.add(url);
      const chunkTitle = chunk.web.title || '';
      const parts = chunkTitle.split(/[-|–:]/).map((s) => s.trim());
      let title = chunkTitle;
      let company = extractCompanyFromUrl(url);

      if (parts.length >= 2) {
        if (
          parts[0].length < 25 &&
          !parts[0].toLowerCase().includes('engineer') &&
          !parts[0].toLowerCase().includes('manager') &&
          !parts[0].toLowerCase().includes('tpm') &&
          !parts[0].toLowerCase().includes('program')
        ) {
          company = parts[0];
          title = parts.slice(1).join(' - ');
        } else {
          title = parts[0];
          company = parts[1].replace(/Careers|Jobs|Hiring/gi, '').trim() || company;
        }
      }

      const { normalizedTitle, level } = normalizeTitle(title);
      const location = parseLocationString(fallbackLocation);

      candidates.push({
        company,
        title,
        normalizedTitle,
        level,
        url,
        canonicalUrl: url,
        location,
        descriptionText: chunkTitle,
        publishedAt: null,
        retrievedAt,
        source: {
          type: 'SEARCH_GROUNDED',
          sourcePlatform: 'google_search_grounding',
        },
      });
    }
  }

  return candidates;
}

/**
 * Extracts candidate job listings from Gemini's grounded markdown prose and URLs.
 */
export function parseGroundedMarkdownResponse(
  responseText: string,
  fallbackLocation: string,
  retrievedAt: string
): ListingCandidate[] {
  if (!responseText || typeof responseText !== 'string') {
    return [];
  }

  const candidates: ListingCandidate[] = [];
  const seenUrls = new Set<string>();

  // 1. Try JSON parsing first (in case mock fixture or JSON-wrapped response is provided)
  try {
    const parsed = JSON.parse(responseText);
    if (parsed.candidates && Array.isArray(parsed.candidates)) {
      for (const c of parsed.candidates) {
        const text = c.content?.parts?.[0]?.text || '';
        const chunks: GroundingChunk[] = c.groundingMetadata?.groundingChunks || [];
        const chunkCandidates = extractCandidatesFromGroundingChunks(chunks, fallbackLocation, retrievedAt);
        for (const cand of chunkCandidates) {
          if (!seenUrls.has(cand.url)) {
            seenUrls.add(cand.url);
            candidates.push({ ...cand, descriptionText: text || cand.descriptionText });
          }
        }
      }
      if (candidates.length > 0) {
        return candidates;
      }
    }
  } catch {
    // Response is natural text/markdown (expected in real Gemini google_search tool)
  }

  // 2. Parse Markdown Link Pattern: [Job Title](https://...)
  const markdownLinkRegex = /\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g;
  let mdMatch: RegExpExecArray | null;

  while ((mdMatch = markdownLinkRegex.exec(responseText)) !== null) {
    const linkText = mdMatch[1].trim();
    const url = mdMatch[2].trim();

    if (!seenUrls.has(url)) {
      seenUrls.add(url);
      const parts = linkText.split(/[-|–:]/).map((s) => s.trim());
      let company = 'Direct Employer';
      let title = linkText;

      if (parts.length >= 2) {
        if (
          parts[0].length < 25 &&
          !parts[0].toLowerCase().includes('engineer') &&
          !parts[0].toLowerCase().includes('manager') &&
          !parts[0].toLowerCase().includes('tpm') &&
          !parts[0].toLowerCase().includes('program')
        ) {
          company = parts[0];
          title = parts.slice(1).join(' - ');
        } else {
          title = parts[0];
          company = parts[1].replace(/Careers|Jobs/gi, '').trim() || extractCompanyFromUrl(url);
        }
      } else {
        company = extractCompanyFromUrl(url);
      }

      const { normalizedTitle, level } = normalizeTitle(title);
      const location = parseLocationString(fallbackLocation);

      candidates.push({
        company,
        title,
        normalizedTitle,
        level,
        url,
        canonicalUrl: url,
        location,
        descriptionText: linkText,
        publishedAt: null,
        retrievedAt,
        source: {
          type: 'SEARCH_GROUNDED',
          sourcePlatform: 'google_search_grounding',
        },
      });
    }
  }

  // 3. Parse Numbered / Bulleted Blocks with Plain URLs:
  const lines = responseText.split('\n');
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    const urlMatch = line.match(/(https?:\/\/[^\s)]+)/);

    if (urlMatch) {
      const url = urlMatch[1].replace(/[.,;]$/, '');
      if (!seenUrls.has(url)) {
        seenUrls.add(url);
        let headerLine = line.replace(url, '').replace(/^[-*0-9.)\s]+/, '').trim();
        if (!headerLine && i > 0) {
          headerLine = lines[i - 1].replace(/^[-*0-9.)\s]+/, '').trim();
        }

        let company = extractCompanyFromUrl(url);
        let title = headerLine || 'Software Engineer';

        if (headerLine) {
          const parts = headerLine.split(/[-|–:]/).map((s) => s.trim());
          if (parts.length >= 2) {
            if (
              parts[0].length < 25 &&
              !parts[0].toLowerCase().includes('engineer') &&
              !parts[0].toLowerCase().includes('manager') &&
              !parts[0].toLowerCase().includes('tpm') &&
              !parts[0].toLowerCase().includes('program')
            ) {
              company = parts[0];
              title = parts.slice(1).join(' - ');
            } else {
              title = parts[0];
              company = parts[1].replace(/Careers|Jobs/gi, '').trim() || extractCompanyFromUrl(url);
            }
          }
        }

        const { normalizedTitle, level } = normalizeTitle(title);
        const location = parseLocationString(fallbackLocation);

        candidates.push({
          company,
          title,
          normalizedTitle,
          level,
          url,
          canonicalUrl: url,
          location,
          descriptionText: headerLine || responseText.substring(0, 200),
          publishedAt: null,
          retrievedAt,
          source: {
            type: 'SEARCH_GROUNDED',
            sourcePlatform: 'google_search_grounding',
          },
        });
      }
    }
  }

  return candidates;
}

/**
 * Discovers live employer postings via Google Search Grounding across open company websites.
 */
export async function executeSearchGroundingDiscovery(
  targetRoleTitles: string[],
  locations: string[],
  llmCaller: (prompt: string | any[], config: any) => Promise<string | LLMResponseResult> = callLLMWithResponse,
  context?: CandidateContextSnapshot
): Promise<ListingCandidate[]> {
  let roles = targetRoleTitles.filter(Boolean);
  if (roles.length === 0 && context?.resume?.role) {
    roles = [context.resume.role];
  }
  if (roles.length === 0 && context?.searchBrief?.targetJobs?.exampleRoleTitles?.length) {
    roles = context.searchBrief.targetJobs.exampleRoleTitles.map((r: any) => r.text || r).filter(Boolean);
  }
  if (roles.length === 0) {
    roles = ['Software Engineer'];
  }
  roles = roles.slice(0, 2);

  const loc = locations.length > 0 ? locations[0] : 'Remote';

  // Target companies from search brief wouldLike / similarTo if available
  const rawCompanies = [
    ...(context?.searchBrief?.targetCompanies?.wouldLike || []),
    ...(context?.searchBrief?.targetCompanies?.similarTo || []),
  ];
  const targetCompanies = rawCompanies.map((c: any) => c.text || c).filter(Boolean).slice(0, 3);

  // Build an open-web query targeting employer career sites and target companies
  const companyQueryPart = targetCompanies.length > 0 ? `("${targetCompanies.join('" OR "')}" OR careers OR jobs)` : `(careers OR jobs OR "apply now" OR hiring)`;
  const searchQuery = `("${roles.join('" OR "')}") ${companyQueryPart} ("${loc}")`;

  const prompt = `Search for active, direct employer job openings matching:
Query: ${searchQuery}

Return the live job listings found with verified application URLs, company names, titles, and location.`;

  if (context) {
    assertNoPIIOrThrow(prompt, context);
  }

  try {
    const rawResult = await llmCaller(prompt, {
      geminiApiKey: process.env.GEMINI_GROUNDING_API_KEY || process.env.GEMINI_API_KEY || 'mock-api-key',
      primaryModel: process.env.GEMINI_GROUNDING_MODEL || process.env.GEMINI_PRIMARY_MODEL || 'gemini-2.5-flash',
      temperature: 0,
      tools: [{ googleSearch: {} }],
    });

    const retrievedAt = new Date().toISOString();
    const candidates: ListingCandidate[] = [];
    const seenUrls = new Set<string>();

    let responseText = '';
    let groundingChunks: GroundingChunk[] = [];

    if (typeof rawResult === 'string') {
      responseText = rawResult;
    } else if (rawResult && typeof rawResult === 'object') {
      responseText = rawResult.text || '';
      groundingChunks = rawResult.groundingMetadata?.groundingChunks || [];
    }

    // Path 1: Extract from structured grounding chunks if present
    if (groundingChunks.length > 0) {
      const chunkCandidates = extractCandidatesFromGroundingChunks(groundingChunks, loc, retrievedAt);
      for (const cand of chunkCandidates) {
        if (!seenUrls.has(cand.url)) {
          seenUrls.add(cand.url);
          candidates.push(cand);
        }
      }
    }

    // Path 2: Extract from markdown prose & plain URLs
    if (responseText) {
      const proseCandidates = parseGroundedMarkdownResponse(responseText, loc, retrievedAt);
      for (const cand of proseCandidates) {
        if (!seenUrls.has(cand.url)) {
          seenUrls.add(cand.url);
          candidates.push(cand);
        }
      }
    }

    return candidates;
  } catch (err: any) {
    logger.warn('[GoogleSearchProvider] Discovery query error', {
      error: err.message,
    });
    return [];
  }
}
