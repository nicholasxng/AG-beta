import type { LLMResponseResult } from '../llm';

export type SearchProvider = 'exa' | 'googleSearch';

/**
 * Options for Exa neural search.
 */
export interface ExaSearchOptions {
  /**
   * Number of results to return.
   * Capped to 10 by default to remain strictly within Exa's base pricing tier ($7.00/1k requests).
   * Requesting >10 without allowMeteredOverage=true will log a warning and clamp to 10.
   * Defaults to 10.
   */
  numResults?: number;
  /**
   * Days back from current time to include results for (derived into startPublishedDate). Defaults to 30.
   */
  daysBack?: number;
  /**
   * Verified domains to restrict search to.
   */
  includeDomains?: string[];
  /**
   * Domains to exclude.
   */
  excludeDomains?: string[];
  /**
   * Exa search category (e.g. 'company', 'research paper', 'news').
   */
  category?: string;
  /**
   * Search type: 'lite' (lowest cost), 'neural' (legacy alias), 'auto', or 'keyword'.
   * New job-discovery calls pin this to 'lite' to avoid legacy-type remapping.
   */
  type?: 'lite' | 'neural' | 'auto' | 'keyword';
  /**
   * Page content text extraction options.
   */
  text?: {
    maxCharacters?: number;
  };
  /**
   * Whether to use Exa's autoprompt feature to automatically optimize the query.
   * If omitted, Exa's default is preserved.
   */
  useAutoprompt?: boolean;
  /**
   * Explicit override flag permitting queries to exceed 10 results at metered surcharges.
   */
  allowMeteredOverage?: boolean;
}

/**
 * Normalized result from Exa search.
 */
export interface ExaSearchResult {
  id: string;
  url: string;
  title?: string;
  text?: string;
  publishedDate?: string;
  author?: string;
  score?: number;
  entities?: Array<{
    id?: string;
    type?: string;
    properties?: {
      name?: string | null;
      description?: string | null;
      workforce?: { total?: number | null } | null;
      headquarters?: {
        address?: string | null;
        city?: string | null;
        postalCode?: string | null;
        country?: string | null;
      } | null;
      financials?: {
        revenueAnnual?: number | null;
        fundingTotal?: number | null;
        fundingLatestRound?: {
          name?: string | null;
          date?: string | null;
          amount?: number | null;
        } | null;
      } | null;
      webTraffic?: { visitsMonthly?: number | null } | null;
    };
  }>;
}

/**
 * Structured web citation chunk returned by Gemini search grounding.
 */
export interface GroundingChunk {
  web?: {
    uri: string;
    title: string;
  };
}

/**
 * Options for Google Search Grounding queries.
 */
export interface GoogleSearchOptions {
  /**
   * Gemini model to use for grounded generation.
   * Defaults to the centralized model config — see `getLlmModels` in `config/env.ts`.
   */
  model?: string;
  /**
   * Optional system instruction prepended to the prompt.
   */
  systemInstruction?: string;
  /**
   * Temperature for generation. Defaults to 0 for deterministic, factual retrieval.
   */
  temperature?: number;
}

/**
 * Result from Google Search Grounding.
 */
export interface GroundingSearchResult {
  text: string;
  chunks: GroundingChunk[];
  rawResponse?: LLMResponseResult;
}

/**
 * Lean candidate context inspected by PiiGuard to ensure no candidate PII
 * leaks to external search providers.
 */
export interface PiiCandidateContext {
  resume?: {
    company?: string;
    name?: string;
    candidateName?: string;
    [key: string]: any;
  } | null;
  searchBrief?: {
    currentEmployer?: string;
    name?: string;
    candidateName?: string;
    [key: string]: any;
  } | null;
  careerMemories?: Array<{
    memory?: string;
    [key: string]: any;
  }> | null;
}

/**
 * Result of PII assertion check.
 */
export interface PiiAssertionResult {
  passed: boolean;
  violations: string[];
}
