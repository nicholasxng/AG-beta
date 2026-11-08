import { describe, it, expect, vi } from 'vitest';
import { createEmptySearchBrief } from '../../../shared/lib/mergeSearchBrief';
import {
  buildCompanyScoutQuery,
  discoverTargetCompanies,
  extractCompaniesFromExaResults,
} from './companyScout';
import type { ExaSearchResult } from '../../lib/search/types';

function briefWithSignals() {
  const brief = createEmptySearchBrief();
  brief.targetJobs.exampleRoleTitles = [
    { text: 'Technical Program Manager', provenance: 'ai' },
    { text: 'Lead/Group Program Manager', provenance: 'ai' },
  ];
  brief.location.wouldLike = [{ text: 'Bay Area', provenance: 'ai' }];
  brief.targetCompanies.companyStage = {
    value: 'Preferred: growth; least preferred: enterprise',
    provenance: 'ai',
  };
  return brief;
}

describe('companyScout', () => {
  it('builds the query only from brief signals', () => {
    const query = buildCompanyScoutQuery(briefWithSignals());

    expect(query).toContain('Technical Program Manager');
    expect(query).toContain('Lead/Group Program Manager');
    expect(query).toContain('Bay Area');
    expect(query).toContain('Preferred: growth');
    expect(query).not.toContain('AI infrastructure');
    expect(query).not.toContain('Series A');
  });

  it('skips the scout when the brief has too few usable signals', () => {
    expect(buildCompanyScoutQuery(createEmptySearchBrief())).toBeNull();
  });

  it('extracts structured company entities and ignores duplicates', () => {
    const results: ExaSearchResult[] = [
      {
        id: '1',
        url: 'https://example.com',
        title: 'Acme',
        score: 0.9,
        entities: [
          {
            id: 'co-1',
            type: 'company',
            properties: {
              name: 'Acme Robotics',
              description: 'Industrial automation',
              workforce: { total: 120 },
              headquarters: { city: 'Oakland', country: 'US' },
              financials: {
                fundingLatestRound: { name: 'Series B', amount: 40_000_000 },
              },
            },
          },
        ],
      },
      {
        id: '2',
        url: 'https://example.com/acme',
        title: 'Acme Robotics',
        score: 0.7,
        entities: [
          {
            id: 'co-1',
            type: 'company',
            properties: { name: 'Acme Robotics', workforce: { total: 120 } },
          },
        ],
      },
    ];

    const companies = extractCompaniesFromExaResults(results);

    expect(companies).toHaveLength(1);
    expect(companies[0].name).toBe('Acme Robotics');
    expect(companies[0].workforce).toBe(120);
    expect(companies[0].fundingLatestRound?.amount).toBe(40_000_000);
  });

  it('runs one injected Exa search and returns the top companies', async () => {
    const searchFn = vi.fn().mockResolvedValue([
      {
        id: '1',
        url: 'https://example.com',
        title: 'Unknown Co',
        entities: [
          {
            id: 'co-1',
            type: 'company',
            properties: { name: 'Unknown Co', workforce: { total: 80 } },
          },
        ],
      },
    ] satisfies ExaSearchResult[]);

    const result = await discoverTargetCompanies(briefWithSignals(), { searchFn });

    expect(searchFn).toHaveBeenCalledWith(
      expect.stringContaining('Technical Program Manager'),
      expect.objectContaining({ type: 'lite', category: 'company', numResults: 8 }),
    );
    expect(result.queriesExecuted).toBe(1);
    expect(result.companies.map((company) => company.name)).toEqual(['Unknown Co']);
  });

  it('keeps the run alive when the Exa company search fails', async () => {
    const searchFn = vi.fn().mockRejectedValue(new Error('rate limited'));

    const result = await discoverTargetCompanies(briefWithSignals(), { searchFn });

    expect(result.queriesExecuted).toBe(1);
    expect(result.companies).toEqual([]);
    expect(result.skippedReason).toBe('SEARCH_FAILED');
  });
});
