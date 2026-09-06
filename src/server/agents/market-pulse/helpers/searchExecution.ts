/**
 * Helper module extracted from MarketPulseRunner to handle
 * Exa and Google Grounding search execution with circuit breaker logic.
 */
import { searchWithExa, searchWithGoogleGrounding, ProviderCircuitBreaker } from '../../../lib/search';
import logger from '../../../lib/logger';

export async function executeSearchWithFallback(
  query: string,
  targetName: string,
  circuitBreaker: ProviderCircuitBreaker
): Promise<Array<{ id?: string; title: string; url: string; text: string; publishedDate?: string }>> {
  let searchResults: Array<{ id?: string; title: string; url: string; text: string; publishedDate?: string }> = [];

  if (circuitBreaker.isAvailable('exa')) {
    try {
      const exaResults = await searchWithExa(query, { numResults: 2, daysBack: 30 });
      circuitBreaker.recordSuccess('exa');
      if (Array.isArray(exaResults) && exaResults.length > 0) {
        searchResults = exaResults.map((r) => ({
          id: r.id,
          title: r.title || `Update on ${targetName}`,
          url: r.url,
          text: r.text || '',
          publishedDate: r.publishedDate,
        }));
      }
    } catch (exaErr: any) {
      const status = exaErr?.status || exaErr?.response?.status;
      circuitBreaker.recordFailure('exa', status);
      logger.warn('Exa search failed, falling back to Google Search Grounding', {
        error: exaErr.message,
        circuitStatus: circuitBreaker.getStatus(),
      });
    }
  }

  if (searchResults.length === 0 && circuitBreaker.isAvailable('google-grounding')) {
    try {
      const groundingRes = await searchWithGoogleGrounding(query);
      circuitBreaker.recordSuccess('google-grounding');
      if (groundingRes.chunks && groundingRes.chunks.length > 0) {
        searchResults = groundingRes.chunks.map((c, i) => ({
          title: c.web?.title || `Google Grounding Signal ${i + 1}`,
          url: c.web?.uri || '',
          text: groundingRes.text || '',
        }));
      }
    } catch (groundingErr: any) {
      const status = groundingErr?.status || groundingErr?.response?.status;
      circuitBreaker.recordFailure('google-grounding', status);
      logger.warn('Google Grounding fallback search also failed', {
        error: groundingErr.message,
        circuitStatus: circuitBreaker.getStatus(),
      });
    }
  }

  return searchResults;
}
