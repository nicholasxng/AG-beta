import Exa from 'exa-js';
import { normalizeTitle, parseLocationString } from '../canonicalIdentity';
import { assertNoPIIOrThrow } from '../piiAssertion';
import { CandidateContextSnapshot, ListingCandidate } from '../types';
import { isJobAggregatorUrl, isGenericCareersLandingPage } from '../../../lib/link_checker';
import logger from '../../../lib/logger';

export interface ExaAdapterOptions {
  apiKey?: string;
  numResults?: number;
  daysBack?: number;
  customClient?: Exa;
}

/**
 * Extracts company name from an ATS or career link URL.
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

    // Gem: jobs.gem.com/{company}/...
    if (host.includes('gem.com')) {
      const match = pathname.match(/^\/([^/]+)/);
      if (match && match[1]) {
        return capitalizeSlug(match[1]);
      }
    }

    // Workable: careers.workable.com/{company}/... or apply.workable.com/{company}/...
    if (host.includes('workable.com')) {
      const match = pathname.match(/^\/([^/]+)/);
      if (match && match[1]) {
        return capitalizeSlug(match[1]);
      }
    }

    // Direct employer career domains
    const parts = host.split('.');
    if (parts.length >= 2) {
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
 * Searches for active job listings across major ATS platforms using Exa's neural search engine.
 */
export async function executeExaDiscovery(
  targetRoleTitles: string[],
  locations: string[],
  context?: CandidateContextSnapshot,
  options: ExaAdapterOptions = {}
): Promise<ListingCandidate[]> {
  const apiKey = options.apiKey || process.env.EXA_API_KEY;
  if (!apiKey) {
    logger.warn('[ExaAdapter] EXA_API_KEY is not configured, skipping Exa search');
    return [];
  }

  const exa = options.customClient || new Exa(apiKey);

  // Build sanitized query from target roles and locations
  let roles = targetRoleTitles.filter(Boolean);
  if (roles.length === 0 && context?.resume?.role) {
    roles = [context.resume.role];
  }
  if (roles.length === 0 && context?.searchBrief?.targetJobs?.exampleRoleTitles?.length) {
    roles = context.searchBrief.targetJobs.exampleRoleTitles.map((r: any) => r.text || r).filter(Boolean);
  }
  if (roles.length === 0) {
    roles = ['Senior Technical Program Manager'];
  }
  roles = roles.slice(0, 3);

  const loc = locations.length > 0 ? locations[0] : 'San Francisco or Remote';

  // Skills to enrich query if available
  const rawSkills = context?.searchBrief?.skillsAndTools?.wantsToWorkWith || [];
  const skills = rawSkills.map((s: any) => s.text || s).filter(Boolean).slice(0, 3);
  const skillsStr = skills.length > 0 ? `with skills in ${skills.join(', ')}` : '';

  const query = `Here is a job posting for a ${roles.join(' or ')} role in ${loc} ${skillsStr}`;

  if (context) {
    assertNoPIIOrThrow(query, context);
  }

  // Exa Cost Optimization (AGY-193): Cap at 10 results to stay in base tier ($7/1k)
  const numResults = options.numResults || 10;
  const daysBack = options.daysBack || 30;
  const startPublishedDate = new Date(Date.now() - daysBack * 24 * 60 * 60 * 1000).toISOString();

  try {
    logger.info('[ExaAdapter] Executing Exa neural search', { query, numResults, startPublishedDate });

    const searchResponse = await exa.searchAndContents(query, {
      type: 'neural',
      useAutoprompt: true,
      numResults,
      includeDomains: [
        'boards.greenhouse.io',
        'jobs.lever.co',
        'jobs.ashbyhq.com',
        'jobs.gem.com',
        'careers.workable.com',
      ],
      startPublishedDate,
      text: {
        maxCharacters: 3000,
      },
    });

    const retrievedAt = new Date().toISOString();
    const candidates: ListingCandidate[] = [];
    const seenUrls = new Set<string>();

    if (!searchResponse.results || !Array.isArray(searchResponse.results)) {
      return [];
    }

    for (const result of searchResponse.results) {
      const url = result.url;
      if (!url || seenUrls.has(url) || isJobAggregatorUrl(url) || isGenericCareersLandingPage(url)) {
        continue;
      }
      seenUrls.add(url);

      const rawTitle = result.title || 'Role';
      const parts = rawTitle.split(/[-|–:]/).map((s) => s.trim());
      let title = rawTitle;
      let company = extractCompanyFromUrl(url);

      if (parts.length >= 2) {
        if (
          parts[0].length < 25 &&
          !parts[0].toLowerCase().includes('engineer') &&
          !parts[0].toLowerCase().includes('manager') &&
          !parts[0].toLowerCase().includes('tpm') &&
          !parts[0].toLowerCase().includes('program') &&
          !parts[0].toLowerCase().includes('lead')
        ) {
          company = parts[0];
          title = parts.slice(1).join(' - ');
        } else {
          title = parts[0];
          company = parts[1].replace(/Careers|Jobs|Hiring/gi, '').trim() || company;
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
        descriptionText: result.text || rawTitle,
        publishedAt: result.publishedDate ? new Date(result.publishedDate).toISOString() : null,
        retrievedAt,
        source: {
          type: 'SEARCH_GROUNDED',
          sourcePlatform: 'exa_neural_search',
        },
      });
    }

    logger.info('[ExaAdapter] Ingested candidate listings from Exa', { count: candidates.length });
    return candidates;
  } catch (err: any) {
    logger.error('[ExaAdapter] Failed to execute Exa search', { error: err.message });
    return [];
  }
}
