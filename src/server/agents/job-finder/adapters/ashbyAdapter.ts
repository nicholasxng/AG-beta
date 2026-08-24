import { normalizeTitle, parseLocationString } from '../canonicalIdentity.js';
import { resolveAtsBoardToken } from './atsTokenResolver.js';
import { ListingCandidate } from '../types.js';
import logger from '../../../lib/logger.js';

export interface AshbyJob {
  id: string;
  title: string;
  publishedAt?: string;
  location?: string;
  isRemote?: boolean;
  jobUrl: string;
  descriptionHtml?: string;
  descriptionPlain?: string;
  compensation?: {
    compensationTierSummary?: string;
  };
}

export interface AshbyResponse {
  organization?: { name: string };
  jobs: AshbyJob[];
}

/**
 * Parses compensation string like "$210,000 - $250,000 / year" into structured salary.
 */
function parseSalarySummary(summary?: string) {
  if (!summary || typeof summary !== 'string') return undefined;

  const clean = summary.trim();
  const matches = clean.match(/\$?([\d,]+)(?:\s*-\s*\$?([\d,]+))?/);
  if (!matches) {
    return { raw: clean };
  }

  const min = matches[1] ? parseInt(matches[1].replace(/,/g, ''), 10) : undefined;
  const max = matches[2] ? parseInt(matches[2].replace(/,/g, ''), 10) : undefined;

  return {
    raw: clean,
    min: isNaN(min!) ? undefined : min,
    max: isNaN(max!) ? undefined : max,
    currency: 'USD',
    period: 'year' as const,
  };
}

/**
 * Fetches and parses listings from a public Ashby Job Board API.
 * Endpoint: https://api.ashbyhq.com/posting-api/job-board/{jobBoardName}
 */
export async function fetchAshbyJobs(
  jobBoardName: string,
  companyName: string,
  fetchFn: typeof fetch = fetch
): Promise<ListingCandidate[]> {
  const cleanName = resolveAtsBoardToken(jobBoardName);
  const url = `https://api.ashbyhq.com/posting-api/job-board/${cleanName}`;

  try {
    const response = await fetchFn(url, {
      headers: {
        'User-Agent': 'Atlas-Job-Finder/1.0 (+https://atlas.app)',
        Accept: 'application/json',
      },
      signal: AbortSignal.timeout(8000),
    });

    if (!response.ok) {
      logger.warn('[AshbyAdapter] Failed to fetch jobs', {
        jobBoardName,
        status: response.status,
        statusText: response.statusText,
      });
      return [];
    }

    const data = (await response.json()) as AshbyResponse;
    if (!data || !Array.isArray(data.jobs)) {
      return [];
    }

    const retrievedAt = new Date().toISOString();
    const resolvedCompany = companyName || data.organization?.name || jobBoardName;

    return data.jobs.map((job) => {
      const location = parseLocationString(
        job.location,
        job.isRemote ? 'remote' : undefined
      );

      const descriptionText = (job.descriptionPlain || job.descriptionHtml || '')
        .replace(/<[^>]+>/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();

      const publishedAt = job.publishedAt
        ? new Date(job.publishedAt).toISOString()
        : null;

      const publishedSalary = parseSalarySummary(
        job.compensation?.compensationTierSummary
      );

      const { normalizedTitle, level } = normalizeTitle(job.title);

      return {
        company: resolvedCompany,
        title: job.title,
        normalizedTitle,
        level,
        url: job.jobUrl,
        canonicalUrl: job.jobUrl,
        reqId: job.id,
        location,
        publishedSalary,
        descriptionText,
        publishedAt,
        sourceModifiedAt: publishedAt || undefined,
        retrievedAt,
        source: {
          type: 'DIRECT_ATS',
          atsProvider: 'ashby',
          sourcePlatform: 'ashby',
        },
      };
    });
  } catch (err: any) {
    logger.warn('[AshbyAdapter] Network or parse error fetching board', {
      jobBoardName,
      error: err.message,
    });
    return [];
  }
}
