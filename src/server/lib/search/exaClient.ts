import type Exa from 'exa-js';
import ExaPackage, { Exa as ExaNamed } from 'exa-js';
import logger from '../logger';
import type { ExaSearchOptions, ExaSearchResult } from './types';

/**
 * Resolves the Exa constructor across ESM and esbuild's CommonJS interop.
 *
 * `esbuild --format=cjs` wraps `require('exa-js')` with `__toESM(..., 1)`,
 * which sets `.default` to the whole module namespace. The named `Exa` export
 * is the reliable constructor in that shape; the fallbacks keep this working
 * if the package changes its export layout.
 */
export function resolveExaConstructor(
  packageExport: any = ExaPackage,
  namedExport: any = ExaNamed,
): any {
  return namedExport || packageExport?.default || packageExport?.Exa || packageExport;
}

/**
 * Pure Exa neural search client.
 *
 * Enforces:
 * 1. Safe missing API key fallback (returns [] with warning log).
 * 2. AGY-193 Cost Governance: Clamps numResults to 10 unless allowMeteredOverage=true.
 * 3. 30-day default publish date recency ceiling.
 * 4. Error propagation for ProviderCircuitBreaker tracking.
 */
export async function searchWithExa(
  query: string,
  options: ExaSearchOptions = {},
  customClient?: Exa,
  apiKeyOverride?: string
): Promise<ExaSearchResult[]> {
  const apiKey = apiKeyOverride || process.env.EXA_API_KEY;
  if (!apiKey && !customClient) {
    logger.warn('[ExaClient] EXA_API_KEY is not configured, skipping Exa search');
    return [];
  }

  const exa = customClient || new (resolveExaConstructor())(apiKey);

  // Financial Guardrail (AGY-193): Base tier ($7.00/1k) covers up to 10 results.
  let numResults = options.numResults ?? 10;
  if (numResults > 10 && !options.allowMeteredOverage) {
    logger.warn(
      '[ExaClient] Requested numResults exceeds base tier cap (10). Clamping to 10 to preserve AGY-193 cost governance.',
      {
        requested: numResults,
        clamped: 10,
      }
    );
    numResults = 10;
  }

  const daysBack = options.daysBack ?? 30;
  const startPublishedDate = new Date(Date.now() - daysBack * 24 * 60 * 60 * 1000).toISOString();

  const searchConfig: any = {
    type: options.type || 'neural',
    numResults,
    text: {
      maxCharacters: options.text?.maxCharacters ?? 3000,
    },
  };

  // Exa's company category uses a dedicated semantic index that rejects published date filters
  if (options.category !== 'company') {
    searchConfig.startPublishedDate = startPublishedDate;
  } else if (options.daysBack !== undefined) {
    logger.warn('[ExaClient] Dropping requested startPublishedDate for company category: Exa index rejects published date filters for company category');
  }

  if (options.useAutoprompt !== undefined) {
    searchConfig.useAutoprompt = options.useAutoprompt;
  }

  if (options.includeDomains && options.includeDomains.length > 0) {
    searchConfig.includeDomains = options.includeDomains;
  }

  if (options.excludeDomains && options.excludeDomains.length > 0) {
    searchConfig.excludeDomains = options.excludeDomains;
  }

  if (options.category) {
    searchConfig.category = options.category;
  }

  try {
    const searchResponse = await exa.searchAndContents(query, searchConfig);
    const results: ExaSearchResult[] = (searchResponse.results || []).map((r: any) => {
      const mapped: ExaSearchResult = {
        id: r.id || r.url,
        url: r.url,
        title: r.title,
        text: r.text,
        publishedDate: r.publishedDate,
        author: r.author,
        score: r.score,
      };
      // Company/person category searches return structured entities.
      if (Array.isArray(r.entities)) {
        mapped.entities = r.entities;
      }
      return mapped;
    });

    logger.info('[ExaClient] Search executed successfully', {
      query,
      resultCount: results.length,
      numResults,
    });

    return results;
  } catch (err: any) {
    logger.error('[ExaClient] Failed to execute Exa search', {
      error: err.message,
      query,
      status: err.status || err.statusCode,
    });
    throw err;
  }
}
