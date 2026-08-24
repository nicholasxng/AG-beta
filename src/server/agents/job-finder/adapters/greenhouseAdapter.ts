import { normalizeTitle } from '../canonicalIdentity.js';
import { ListingCandidate } from '../types.js';
import logger from '../../../lib/logger.js';

export interface GreenhouseJob {
  id: number;
  title: string;
  updated_at: string;
  requisition_id?: string;
  absolute_url: string;
  location?: { name: string };
  content?: string;
  departments?: Array<{ name: string }>;
}

export interface GreenhouseResponse {
  jobs: GreenhouseJob[];
}

/**
 * Fetches and parses listings from a public Greenhouse Job Board JSON API.
 * Endpoint: https://boards-api.greenhouse.io/v1/boards/{board_token}/jobs?content=true
 */
export async function fetchGreenhouseJobs(
  boardToken: string,
  companyName: string,
  fetchFn: typeof fetch = fetch
): Promise<ListingCandidate[]> {
  const cleanToken = boardToken.trim().toLowerCase().replace(/\s+/g, '');
  const url = `https://boards-api.greenhouse.io/v1/boards/${cleanToken}/jobs?content=true`;

  try {
    const response = await fetchFn(url, {
      headers: {
        'User-Agent': 'Atlas-Job-Finder/1.0 (+https://atlas.app)',
        Accept: 'application/json',
      },
      signal: AbortSignal.timeout(8000),
    });

    if (!response.ok) {
      logger.warn('[GreenhouseAdapter] Failed to fetch jobs', {
        boardToken,
        status: response.status,
        statusText: response.statusText,
      });
      return [];
    }

    const data = (await response.json()) as GreenhouseResponse;
    if (!data || !Array.isArray(data.jobs)) {
      return [];
    }

    const retrievedAt = new Date().toISOString();

    return data.jobs.map((job) => {
      const isRemote =
        job.location?.name?.toLowerCase().includes('remote') || false;

      // Strip HTML tags from content
      const descriptionText = job.content
        ? job.content.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim()
        : '';

      const { normalizedTitle, level } = normalizeTitle(job.title);

      return {
        company: companyName,
        title: job.title,
        normalizedTitle,
        level,
        url: job.absolute_url,
        canonicalUrl: job.absolute_url,
        reqId: job.requisition_id ? String(job.requisition_id) : String(job.id),
        location: {
          name: job.location?.name,
          isRemote,
          arrangement: isRemote ? 'remote' : 'onsite',
        },
        descriptionText,
        publishedAt: null, // Greenhouse only exposes updated_at (A4 / FR-008)
        sourceModifiedAt: new Date(job.updated_at).toISOString(),
        retrievedAt,
        source: {
          type: 'DIRECT_ATS',
          atsProvider: 'greenhouse',
          sourcePlatform: 'greenhouse',
        },
      };
    });
  } catch (err: any) {
    logger.warn('[GreenhouseAdapter] Network or parse error fetching board', {
      boardToken,
      error: err.message,
    });
    return [];
  }
}
