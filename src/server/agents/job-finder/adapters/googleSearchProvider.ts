import { callLLM } from '../../../lib/llm.js';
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
 * Discovers live employer postings via Google Search Grounding.
 */
export async function executeSearchGroundingDiscovery(
  targetRoleTitles: string[],
  locations: string[],
  llmCaller: (prompt: string | any[], config: any) => Promise<string> = callLLM,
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

  const searchQuery = `(site:greenhouse.io OR site:lever.co OR site:jobs.ashbyhq.com) ("${roles.join('" OR "')}") ("${loc}")`;

  const prompt = `Search for active, direct employer job openings matching:
Query: ${searchQuery}

Return the live job listings found with verified application URLs, company names, titles, and location.`;

  if (context) {
    assertNoPIIOrThrow(prompt, context);
  }

  try {
    const responseText = await llmCaller(prompt, {
      geminiApiKey: process.env.GEMINI_API_KEY || 'mock-api-key',
      primaryModel: process.env.GEMINI_PRIMARY_MODEL || 'gemini-2.5-flash',
      temperature: 0,
      tools: [{ type: 'google_search' }],
    });

    const retrievedAt = new Date().toISOString();
    const candidates: ListingCandidate[] = [];

    // 1. Try parsing structured JSON response if returned
    try {
      const parsed = JSON.parse(responseText);
      if (parsed.candidates && Array.isArray(parsed.candidates)) {
        for (const c of parsed.candidates) {
          const text = c.content?.parts?.[0]?.text || '';
          const chunks: GroundingChunk[] = c.groundingMetadata?.groundingChunks || [];

          for (const chunk of chunks) {
            if (chunk.web?.uri) {
              const url = chunk.web.uri;
              const chunkTitle = chunk.web.title || '';
              // Extract company and title from title like "Senior Fullstack Engineer - Stripe Careers"
              const parts = chunkTitle.split(/[-|–]/).map((s) => s.trim());
              const title = parts[0] || roles[0];
              const company = parts[1]?.replace(/Careers|Jobs/gi, '').trim() || 'Direct Employer';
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
                descriptionText: text,
                publishedAt: null, // Search grounding does not guarantee creation date
                retrievedAt,
                source: {
                  type: 'SEARCH_GROUNDED',
                  sourcePlatform: 'google_search_grounding',
                },
              });
            }
          }
        }
      }
    } catch {
      // Free text fallback: extract markdown links [Title](https://...)
      const linkRegex = /\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g;
      let match: RegExpExecArray | null;

      while ((match = linkRegex.exec(responseText)) !== null) {
        const titleText = match[1];
        const url = match[2];

        if (url.includes('greenhouse.io') || url.includes('lever.co') || url.includes('ashbyhq.com')) {
          const { normalizedTitle, level } = normalizeTitle(titleText);
          const location = parseLocationString(loc);

          candidates.push({
            company: 'Direct Employer',
            title: titleText,
            normalizedTitle,
            level,
            url,
            canonicalUrl: url,
            location,
            descriptionText: responseText,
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
  } catch (err: any) {
    logger.warn('[GoogleSearchProvider] Discovery query error', { error: err.message });
    return [];
  }
}
