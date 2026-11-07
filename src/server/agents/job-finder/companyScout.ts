import type { SearchBrief } from '../../../shared/types';
import { extractCompanyFromUrl, searchWithExa, type ExaSearchResult } from '../../lib/search';
import { deriveLocationClauses, deriveRoleTitles } from './briefNormalization';
import logger from '../../lib/logger';

export interface DiscoveredCompany {
  name: string;
  url?: string;
  description?: string;
  workforce?: number;
  fundingLatestRound?: {
    name?: string | null;
    date?: string | null;
    amount?: number | null;
  };
  headquarters?: {
    city?: string | null;
    country?: string | null;
  };
  score: number;
}

export interface CompanyScoutResult {
  query: string | null;
  companies: DiscoveredCompany[];
  queriesExecuted: number;
  skippedReason?: string;
}

export interface CompanyScoutOptions {
  searchFn?: typeof searchWithExa;
  numResults?: number;
  maxCompanies?: number;
  remainingQueryBudget?: number;
}

const USABLE_SECTOR = /^[^.{}\[\]]{2,70}$/;
const SECTOR_NOISE = /\b(any industry|open to|not a gate|preference|interesting technology)\b/i;

function usableSignals(signals: Array<{ text: string }> | undefined): string[] {
  return (signals || [])
    .map((signal) => signal.text.trim())
    .filter((text) => USABLE_SECTOR.test(text) && !SECTOR_NOISE.test(text));
}

/**
 * Builds a company-discovery query exclusively from the candidate's brief.
 * Missing signals are omitted rather than replaced with defaults.
 */
export function buildCompanyScoutQuery(brief: SearchBrief): string | null {
  const roles = (brief.targetJobs?.exampleRoleTitles || [])
    .map((signal) => signal.text.trim())
    .filter(Boolean)
    .slice(0, 2);
  const roleFallback = roles.length > 0 ? roles : deriveRoleTitles(brief, {}).slice(0, 2);

  const locations = deriveLocationClauses(brief).slice(0, 1);
  const sectors = [
    ...usableSignals(brief.targetSectors?.ideal),
    ...usableSignals(brief.targetSectors?.openTo),
  ].slice(0, 2);

  const stage = brief.targetCompanies?.companyStage?.value?.trim().slice(0, 180);

  const clauses: string[] = [];
  if (stage) clauses.push(`Company stage preference: ${stage}`);
  if (sectors.length > 0) clauses.push(`Sector focus: ${sectors.join(' or ')}`);
  if (roleFallback.length > 0) clauses.push(`Hiring: ${roleFallback.join(' or ')}`);
  if (locations.length > 0) clauses.push(`Location: ${locations[0]}`);

  // Avoid a broad, low-signal query when the brief has almost nothing usable.
  if (clauses.length < 2) {
    return null;
  }

  return `Find companies that match these hiring signals. ${clauses.join('. ')}.`;
}

function scoreCompany(company: DiscoveredCompany, exaScore?: number): number {
  let score = typeof exaScore === 'number' ? Math.round(exaScore * 20) : 0;

  const funding = company.fundingLatestRound?.amount;
  if (typeof funding === 'number' && funding > 0) {
    score += 30;
  }

  const workforce = company.workforce;
  if (typeof workforce === 'number' && workforce > 0) {
    // Prefer companies where a single role can still have broad ownership.
    if (workforce <= 2_000) score += 20;
    if (workforce <= 500) score += 10;
  }

  if (company.description && company.description.trim().length > 0) {
    score += 5;
  }

  return score;
}

export function extractCompaniesFromExaResults(
  results: ExaSearchResult[],
  maxCompanies = 5,
): DiscoveredCompany[] {
  const byName = new Map<string, DiscoveredCompany>();

  for (const result of results) {
    const entity = (result.entities || []).find((candidate) => candidate.type === 'company');
    const properties = entity?.properties || {};
    const name =
      (typeof properties.name === 'string' && properties.name.trim()) ||
      extractCompanyFromUrl(result.url) ||
      (typeof result.title === 'string' ? result.title.split(/[-|–:]/)[0]?.trim() : '');

    if (!name || name === 'Direct Employer' || name.length > 80) {
      continue;
    }

    const key = name.toLowerCase();
    const existing = byName.get(key);
    const company: DiscoveredCompany = {
      name,
      url: result.url,
      description: typeof properties.description === 'string' ? properties.description : undefined,
      workforce:
        typeof properties.workforce?.total === 'number' ? properties.workforce.total : undefined,
      fundingLatestRound: properties.financials?.fundingLatestRound || undefined,
      headquarters: properties.headquarters
        ? {
            city: properties.headquarters.city,
            country: properties.headquarters.country,
          }
        : undefined,
      score: 0,
    };
    company.score = scoreCompany(company, result.score);

    if (!existing || company.score > existing.score) {
      byName.set(key, company);
    }
  }

  return Array.from(byName.values())
    .sort((a, b) => b.score - a.score)
    .slice(0, maxCompanies);
}

/**
 * Runs one Exa company search and returns a small set of target companies.
 * This is deliberately a plain search, not an Exa Agent run, to stay within
 * the search-request cost guardrail.
 */
export async function discoverTargetCompanies(
  brief: SearchBrief,
  options: CompanyScoutOptions = {},
): Promise<CompanyScoutResult> {
  const query = buildCompanyScoutQuery(brief);
  if (!query) {
    return { query: null, companies: [], queriesExecuted: 0, skippedReason: 'INSUFFICIENT_BRIEF_SIGNALS' };
  }

  const remaining = options.remainingQueryBudget ?? 20;
  if (remaining <= 0) {
    return { query, companies: [], queriesExecuted: 0, skippedReason: 'QUERY_BUDGET_EXHAUSTED' };
  }

  if (!process.env.EXA_API_KEY && !options.searchFn) {
    return { query, companies: [], queriesExecuted: 0, skippedReason: 'EXA_API_KEY_MISSING' };
  }

  try {
    const searchFn = options.searchFn || searchWithExa;
    const results = await searchFn(query, {
      type: 'lite',
      category: 'company',
      numResults: Math.min(options.numResults ?? 8, 10),
      text: { maxCharacters: 500 },
    });
    const companies = extractCompaniesFromExaResults(results, options.maxCompanies ?? 5);
    logger.info('[CompanyScout] Discovered target companies', {
      query,
      resultCount: results.length,
      companyCount: companies.length,
      companies: companies.map((company) => company.name),
    });
    return { query, companies, queriesExecuted: 1 };
  } catch (err: any) {
    logger.warn('[CompanyScout] Company discovery failed, continuing without seed companies', {
      query,
      error: err?.message,
    });
    return { query, companies: [], queriesExecuted: 1, skippedReason: 'SEARCH_FAILED' };
  }
}
