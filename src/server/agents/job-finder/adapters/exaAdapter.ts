import type Exa from 'exa-js';
import { normalizeTitle, parseLocationString } from '../canonicalIdentity';
import { assertNoPIIOrThrow } from '../piiAssertion';
import { CandidateContextSnapshot, ListingCandidate } from '../types';
import { isJobAggregatorUrl, isGenericCareersLandingPage } from '../../../lib/link_checker';
import { searchWithExa, extractCompanyFromUrl } from '../../../lib/search';
import logger from '../../../lib/logger';

export { extractCompanyFromUrl };

export interface ExaAdapterOptions {
  apiKey?: string;
  numResults?: number;
  daysBack?: number;
  customClient?: Exa;
}

const ATS_DOMAINS = [
  'boards.greenhouse.io',
  'jobs.lever.co',
  'jobs.ashbyhq.com',
  'jobs.gem.com',
  'careers.workable.com',
];

/**
 * Searches for active job listings across major ATS platforms using Exa's neural search engine.
 * Delegates raw neural search and URL parsing to shared search tools.
 */
export async function executeExaDiscovery(
  targetRoleTitles: string[],
  locations: string[],
  context?: CandidateContextSnapshot,
  options: ExaAdapterOptions = {}
): Promise<ListingCandidate[]> {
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

  try {
    logger.info('[ExaAdapter] Executing Exa neural search via shared search client', {
      query,
      numResults: options.numResults,
      daysBack: options.daysBack,
    });

    const searchResults = await searchWithExa(
      query,
      {
        type: 'lite',
        numResults: options.numResults,
        daysBack: options.daysBack,
        includeDomains: ATS_DOMAINS,
      },
      options.customClient,
      options.apiKey
    );

    const retrievedAt = new Date().toISOString();
    const candidates: ListingCandidate[] = [];
    const seenUrls = new Set<string>();

    for (const result of searchResults) {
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
          type: 'NEURAL_SEARCH',
          sourcePlatform: 'exa_neural_search',
        },
      });
    }

    logger.info('[ExaAdapter] Ingested candidate listings from Exa', { count: candidates.length });
    return candidates;
  } catch (err: any) {
    logger.error('[ExaAdapter] Failed to execute Exa search', { error: err.message });
    throw err;
  }
}
