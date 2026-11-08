import { describe, it, expect } from 'vitest';
import { createEmptySearchBrief } from './mergeSearchBrief';
import {
  canonicalizeCompanyStage,
  extractRoleTitlesFromNextRole,
  isCompanyStageText,
  migrateCompanyStageFromWouldLike,
  normalizeSearchBriefShape,
} from './searchBriefShape';
import type { SearchBrief } from '../types';

describe('searchBriefShape', () => {
  it('canonicalizes the structured environment vector into a readable scalar', () => {
    const stage = canonicalizeCompanyStage({
      primary_preference: 'growth',
      preference_ranking: [
        'growth (scaling an existing working product)',
        'startup (building from zero)',
        'enterprise (large established org)',
      ],
      least_preferred: 'enterprise',
      notes: "Frames enterprise negatively as 'just doing KLO stuff'",
    });

    expect(stage).toContain('growth (scaling an existing working product)');
    expect(stage).toContain('startup (building from zero)');
    expect(stage).toContain('enterprise (large established org)');
  });

  it('recognizes legacy stage prose but not real company names', () => {
    expect(
      isCompanyStageText(
        'Scaling an existing working product is first preference; building from zero is second; operating inside a large established organization is least preferred',
      ),
    ).toBe(true);
    expect(
      isCompanyStageText(
        '{"primary_preference":"growth","preference_ranking":["growth","startup","enterprise"],"least_preferred":"enterprise"}',
      ),
    ).toBe(true);
    expect(isCompanyStageText('Early-stage hypergrowth')).toBe(true);
    expect(isCompanyStageText('Enterprise Products')).toBe(false);
    expect(isCompanyStageText('Stripe')).toBe(false);
  });

  it('moves stage prose out of wouldLike and leaves actual company names alone', () => {
    const brief = createEmptySearchBrief();
    brief.targetCompanies.wouldLike = [
      {
        text: '{"primary_preference":"growth","preference_ranking":["growth","startup","enterprise"],"least_preferred":"enterprise"}',
        provenance: 'ai',
        evidence: 'I prefer scaling something already working',
      },
      { text: 'Stripe', provenance: 'user' },
    ];

    const migrated = migrateCompanyStageFromWouldLike(brief);

    expect(migrated?.targetCompanies.companyStage?.value).toContain('growth');
    expect(migrated?.targetCompanies.companyStage?.provenance).toBe('ai');
    expect(migrated?.targetCompanies.wouldLike).toEqual([{ text: 'Stripe', provenance: 'user' }]);
  });

  it('is idempotent once companyStage is populated', () => {
    const brief = createEmptySearchBrief();
    brief.targetCompanies.companyStage = { value: 'growth preferred', provenance: 'user' };
    brief.targetCompanies.wouldLike = [{ text: 'Early-stage hypergrowth', provenance: 'user' }];

    const migrated = migrateCompanyStageFromWouldLike(brief);

    expect(migrated).toBe(brief);
  });

  it('extracts floor and two-year titles from the legacy nextRole object', () => {
    expect(
      extractRoleTitlesFromNextRole({
        floor_title: 'Technical Program Manager',
        target_title_two_years: 'Lead/Group Program Manager',
        scope: 'One deeply owned program',
      }),
    ).toEqual(['Technical Program Manager', 'Lead/Group Program Manager']);

    expect(
      extractRoleTitlesFromNextRole(
        '{"floor_title":"Technical Program Manager","target_title_two_years":"Lead/Group Program Manager"}',
      ),
    ).toEqual(['Technical Program Manager', 'Lead/Group Program Manager']);
  });

  it('expands JSON-shaped sector signals into discrete criteria', () => {
    const brief = createEmptySearchBrief();
    brief.targetSectors.ideal = [
      {
        text: '{"preferred":["open to any industry with interesting technology"],"excluded":["gambling","alcohol"]}',
        provenance: 'ai',
      },
    ];

    const normalized = normalizeSearchBriefShape(brief);

    expect(normalized?.targetSectors.ideal.map((signal) => signal.text)).toEqual([
      'open to any industry with interesting technology',
    ]);
    expect(normalized?.targetSectors.exclusions.map((signal) => signal.text)).toEqual([
      'gambling',
      'alcohol',
    ]);
  });

  it('splits a JSON-shaped compensation scalar into base and total targets', () => {
    const brief = createEmptySearchBrief();
    brief.compensation.minimum = {
      value: '{"base_floor":"$120,000/year","total_comp_target":"$225,000"}',
      provenance: 'ai',
    };

    const normalized = normalizeSearchBriefShape(brief);

    expect(normalized?.compensation.minimum?.value).toBe('$120,000/year');
    expect(normalized?.compensation.expected[0]?.text).toBe('$225,000');
  });

  it('normalizes all legacy shapes in one pass', () => {
    const brief: SearchBrief = {
      ...createEmptySearchBrief(),
      targetCompanies: {
        similarTo: [],
        wouldLike: [{ text: 'Early-stage hypergrowth', provenance: 'user' }],
        exclusions: [],
      },
    };

    const normalized = normalizeSearchBriefShape(brief, {
      floor_title: 'Technical Program Manager',
      target_title_two_years: 'Lead/Group Program Manager',
    });

    expect(normalized?.targetCompanies.companyStage?.value).toBe('Early-stage hypergrowth');
    expect(normalized?.targetCompanies.wouldLike).toEqual([]);
    expect(normalized?.targetJobs.exampleRoleTitles.map((signal) => signal.text)).toEqual([
      'Technical Program Manager',
      'Lead/Group Program Manager',
    ]);
  });
});
