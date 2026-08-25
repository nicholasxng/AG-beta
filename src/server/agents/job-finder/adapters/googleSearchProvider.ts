import { callLLM, callLLMWithResponse } from '../../../lib/llm.js';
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
 * Extracts company name from an ATS application URL when not explicitly stated in prose.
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

    // Direct domain: jobs.stripe.com -> Stripe, careers.airbnb.com -> Airbnb
    const parts = host.split('.');
    if (parts.length >= 2) {
      const mainDomain = parts[parts.length - 2];
      if (!['greenhouse', 'lever', 'ashbyhq', 'workday', 'icims'].includes(mainDomain)) {
        return capitalizeSlug(mainDomain);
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

        for (const chunk of chunks) {
          if (chunk.web?.uri && !seenUrls.has(chunk.web.uri)) {
            const url = chunk.web.uri;
            seenUrls.add(url);
            const chunkTitle = chunk.web.title || '';
            const parts = chunkTitle.split(/[-|–]/).map((s) => s.trim());
            const title = parts[0] || 'Software Engineer';
            const company = parts[1]?.replace(/Careers|Jobs/gi, '').trim() || extractCompanyFromUrl(url);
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
              descriptionText: text || responseText,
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
        // e.g. "Datadog – Senior TPM" or "Senior TPM - Datadog"
        if (parts[0].length < 25 && !parts[0].toLowerCase().includes('engineer') && !parts[0].toLowerCase().includes('manager')) {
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
  // e.g. "1. Datadog – Senior Technical Program Manager, Infrastructure\n   https://boards.greenhouse.io/datadog/jobs/5760824"
  const lines = responseText.split('\n');
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    // Look for URL in current line or next line
    const urlMatch = line.match(/(https?:\/\/[^\s)]+)/);

    if (urlMatch) {
      const url = urlMatch[1].replace(/[.,;]$/, '');
      if (!seenUrls.has(url)) {
        seenUrls.add(url);
        // Look at previous line for context if current line is just a URL
        let headerLine = line.replace(url, '').replace(/^[-*0-9.)\s]+/, '').trim();
        if (!headerLine && i > 0) {
          headerLine = lines[i - 1].replace(/^[-*0-9.)\s]+/, '').trim();
        }

        let company = extractCompanyFromUrl(url);
        let title = headerLine || 'Software Engineer';

        if (headerLine) {
          const parts = headerLine.split(/[-|–:]/).map((s) => s.trim());
          if (parts.length >= 2) {
            if (parts[0].length < 25 && !parts[0].toLowerCase().includes('engineer') && !parts[0].toLowerCase().includes('manager')) {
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
 * Discovers live employer postings via Google Search Grounding.
 */
export async function executeSearchGroundingDiscovery(
  targetRoleTitles: string[],
  locations: string[],
  llmCaller: (prompt: string | any[], config: any) => Promise<any> = callLLMWithResponse,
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

  // Extract target companies if specified in SearchBrief (wouldLike or similarTo)
  const targetCompanies = [
    ...(context?.searchBrief?.targetCompanies?.wouldLike || []),
    ...(context?.searchBrief?.targetCompanies?.similarTo || []),
  ]
    .map((c: any) => c.text || c)
    .filter(Boolean);
  const companyQuery = targetCompanies.length > 0 ? `("${targetCompanies.slice(0, 4).join('" OR "')}")` : '';

  // Broad natural language query targeting direct employer careers pages across open web
  const searchQuery = companyQuery
    ? `("${roles.join('" OR "')}") ${companyQuery} ("${loc}") (careers OR jobs OR "apply now" OR "job opening")`
    : `("${roles.join('" OR "')}") ("${loc}") (careers OR jobs OR "apply now" OR "open positions")`;

  const prompt = `Search for active, direct employer job openings matching:
Query: ${searchQuery}

Return the live job listings found with verified application URLs, company names, titles, and location.`;

  if (context) {
    assertNoPIIOrThrow(prompt, context);
  }

  try {
    const rawResult = await llmCaller(prompt, {
      geminiApiKey: process.env.GEMINI_API_KEY || 'mock-api-key',
      primaryModel: process.env.GEMINI_PRIMARY_MODEL || 'gemini-2.5-flash',
      temperature: 0,
      tools: [{ googleSearch: {} }],
    });

    const responseText = typeof rawResult === 'string' ? rawResult : rawResult?.text || '';
    const groundingMetadata = rawResult?.groundingMetadata || rawResult?.rawResponse?.candidates?.[0]?.groundingMetadata;
    const retrievedAt = new Date().toISOString();

    const candidates: ListingCandidate[] = [];
    const seenUrls = new Set<string>();

    // 1. Path 1: Extract from structured Grounding Metadata chunks if populated by Gemini
    if (groundingMetadata?.groundingChunks && Array.isArray(groundingMetadata.groundingChunks)) {
      for (const chunk of groundingMetadata.groundingChunks) {
        if (chunk.web?.uri && !seenUrls.has(chunk.web.uri)) {
          const url = chunk.web.uri;
          seenUrls.add(url);
          const chunkTitle = chunk.web.title || '';
          const parts = chunkTitle.split(/[-|–:]/).map((s: string) => s.trim());
          let company = extractCompanyFromUrl(url);
          let title = parts[0] || roles[0];

          if (parts.length >= 2) {
            if (parts[0].length < 25 && !parts[0].toLowerCase().includes('engineer') && !parts[0].toLowerCase().includes('manager')) {
              company = parts[0];
              title = parts.slice(1).join(' - ');
            } else {
              title = parts[0];
              company = parts[1].replace(/Careers|Jobs/gi, '').trim() || extractCompanyFromUrl(url);
            }
          }

          const { normalizedTitle, level } = normalizeTitle(title);
          const location = parseLocationString(loc);

          candidates.push({
            company,
            title,
            normalizedTitle,
            level,
            url,
            canonicalUrl: url,
            location,
            descriptionText: responseText || chunkTitle,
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

    // 2. Path 2: Extract from markdown prose & plain URLs (T063 parser)
    const proseCandidates = parseGroundedMarkdownResponse(responseText, loc, retrievedAt);
    for (const pc of proseCandidates) {
      if (!seenUrls.has(pc.url)) {
        seenUrls.add(pc.url);
        candidates.push(pc);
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
