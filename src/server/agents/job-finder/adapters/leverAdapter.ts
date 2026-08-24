import { normalizeTitle } from '../canonicalIdentity.js';
import { ListingCandidate } from '../types.js';
import logger from '../../../lib/logger.js';

export interface LeverJob {
  id: string;
  text: string;
  createdAt: number;
  hostedUrl: string;
  applyUrl: string;
  categories?: {
    location?: string;
    commitment?: string;
    department?: string;
    workplaceType?: string;
  };
  descriptionPlain?: string;
  description?: string;
}

/**
 * Fetches and parses listings from a public Lever Job Board API.
 * Endpoint: https://api.lever.co/v0/postings/{site}
 */
export async function fetchLeverJobs(
  siteToken: string,
  companyName: string,
  fetchFn: typeof fetch = fetch
): Promise<ListingCandidate[]> {
  const cleanSite = siteToken.trim().toLowerCase().replace(/\s+/g, '');
  const url = `https://api.lever.co/v0/postings/${cleanSite}`;

  try {
    const response = await fetchFn(url, {
      headers: {
        'User-Agent': 'Atlas-Job-Finder/1.0 (+https://atlas.app)',
        Accept: 'application/json',
      },
      signal: AbortSignal.timeout(8000),
    });

    if (!response.ok) {
      logger.warn('[LeverAdapter] Failed to fetch jobs', {
        siteToken,
        status: response.status,
        statusText: response.statusText,
      });
      return [];
    }

    const data = (await response.json()) as LeverJob[];
    if (!Array.isArray(data)) {
      return [];
    }

    const retrievedAt = new Date().toISOString();

    return data.map((job) => {
      const workplaceType = job.categories?.workplaceType?.toLowerCase();
      const isRemote =
        workplaceType === 'remote' ||
        job.categories?.location?.toLowerCase().includes('remote') ||
        false;

      const descriptionText = (job.descriptionPlain || job.description || '')
        .replace(/<[^>]+>/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();

      const publishedAt = job.createdAt
        ? new Date(job.createdAt).toISOString()
        : null;

      const { normalizedTitle, level } = normalizeTitle(job.text);

      const arrangement: 'remote' | 'hybrid' | 'onsite' = isRemote
        ? 'remote'
        : workplaceType === 'hybrid' || workplaceType === 'onsite'
          ? workplaceType
          : 'onsite';

      return {
        company: companyName,
        title: job.text,
        normalizedTitle,
        level,
        url: job.hostedUrl || job.applyUrl,
        canonicalUrl: job.hostedUrl || job.applyUrl,
        reqId: job.id,
        location: {
          name: job.categories?.location,
          isRemote,
          arrangement,
        },
        descriptionText,
        publishedAt,
        sourceModifiedAt: publishedAt || undefined,
        retrievedAt,
        source: {
          type: 'DIRECT_ATS',
          atsProvider: 'lever',
          sourcePlatform: 'lever',
        },
      };
    });
  } catch (err: any) {
    logger.warn('[LeverAdapter] Network or parse error fetching board', {
      siteToken,
      error: err.message,
    });
    return [];
  }
}
