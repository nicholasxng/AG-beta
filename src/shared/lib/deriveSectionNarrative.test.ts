import { describe, it, expect } from 'vitest';
import { deriveSectionNarrative } from './deriveSectionNarrative';
import { SearchBrief } from '../types';

describe('deriveSectionNarrative', () => {
  it('returns null if brief is undefined', () => {
    expect(deriveSectionNarrative('targetSectors')).toBeNull();
  });

  it('derives targetSectors narrative correctly without repeating exclusions in prose', () => {
    const brief: SearchBrief = {
      schemaVersion: 2,
      targetSectors: {
        ideal: [{ text: 'Developer Tools', provenance: 'user' }],
        openTo: [{ text: 'Enterprise Software', provenance: 'user' }],
        exclusions: [{ text: 'Crypto', provenance: 'user' }],
      },
      targetCompanies: { similarTo: [], wouldLike: [], exclusions: [] },
      targetJobs: { exampleRoleTitles: [], exclusions: [] },
      location: { mustHave: [], wouldLike: [], exclusions: [] },
      compensation: { expected: [] },
      skillsAndTools: { wantsToWorkWith: [], exclusions: [] },
      fitCalibration: { excellent: [], good: [], borderline: [], notAFit: [] },
    };

    expect(deriveSectionNarrative('targetSectors', brief)).toBe(
      'Ideally targeting roles in Developer Tools, while remaining open to opportunities in Enterprise Software.'
    );
  });

  it('derives targetJobs narrative correctly for titles without repeating level floors or exclusions', () => {
    const brief: SearchBrief = {
      schemaVersion: 2,
      targetSectors: { ideal: [], openTo: [], exclusions: [] },
      targetCompanies: { similarTo: [], wouldLike: [], exclusions: [] },
      targetJobs: {
        exampleRoleTitles: [{ text: 'Staff TPM', provenance: 'user' }],
        levelFloor: { value: 'Staff', provenance: 'user' },
        exclusions: [{ text: 'People Management', provenance: 'user' }],
      },
      location: { mustHave: [], wouldLike: [], exclusions: [] },
      compensation: { expected: [] },
      skillsAndTools: { wantsToWorkWith: [], exclusions: [] },
      fitCalibration: { excellent: [], good: [], borderline: [], notAFit: [] },
    };

    expect(deriveSectionNarrative('targetJobs', brief)).toBe(
      'Targeting roles such as Staff TPM.'
    );
  });

  it('strictly returns null for fitCalibration (1:1 spec parity)', () => {
    const brief: SearchBrief = {
      schemaVersion: 2,
      targetSectors: { ideal: [], openTo: [], exclusions: [] },
      targetCompanies: { similarTo: [], wouldLike: [], exclusions: [] },
      targetJobs: { exampleRoleTitles: [], exclusions: [] },
      location: { mustHave: [], wouldLike: [], exclusions: [] },
      compensation: { expected: [] },
      skillsAndTools: { wantsToWorkWith: [], exclusions: [] },
      fitCalibration: {
        excellent: [{ text: 'High Autonomy', provenance: 'user' }],
        good: [{ text: 'Dev Tools', provenance: 'user' }],
        borderline: [{ text: 'Enterprise', provenance: 'user' }],
        notAFit: [{ text: 'Crypto', provenance: 'user' }],
      },
    };

    expect(deriveSectionNarrative('fitCalibration', brief)).toBeNull();
  });

  // Tests: SearchBrief section narratives for companies, location, compensation, skills, and fallback branches
  it('derives targetCompanies narrative with both wouldLike and similarTo or either alone, returning null if empty', () => {
    const briefBoth = {
      schemaVersion: 2,
      targetCompanies: {
        wouldLike: [{ text: 'Acme Corp', provenance: 'user' }],
        similarTo: [{ text: 'Beta Inc', provenance: 'user' }],
        exclusions: [],
      },
    } as unknown as SearchBrief;
    expect(deriveSectionNarrative('targetCompanies', briefBoth)).toBe(
      'Looking for opportunities at companies like Acme Corp or similar to Beta Inc.'
    );

    const briefOnlyWouldLike = {
      schemaVersion: 2,
      targetCompanies: {
        wouldLike: [{ text: 'Acme Corp', provenance: 'user' }],
        similarTo: [],
        exclusions: [],
      },
    } as unknown as SearchBrief;
    expect(deriveSectionNarrative('targetCompanies', briefOnlyWouldLike)).toBe(
      'Looking for opportunities at companies like Acme Corp.'
    );

    const briefOnlySimilarTo = {
      schemaVersion: 2,
      targetCompanies: {
        wouldLike: [],
        similarTo: [{ text: 'Beta Inc', provenance: 'user' }],
        exclusions: [],
      },
    } as unknown as SearchBrief;
    expect(deriveSectionNarrative('targetCompanies', briefOnlySimilarTo)).toBe(
      'Looking for opportunities at companies similar to Beta Inc.'
    );

    const briefEmpty = {
      schemaVersion: 2,
      targetCompanies: { wouldLike: [], similarTo: [], exclusions: [] },
    } as unknown as SearchBrief;
    expect(deriveSectionNarrative('targetCompanies', briefEmpty)).toBeNull();
  });

  it('derives targetSectors narrative for openTo alone or ideal alone, returning null if empty', () => {
    const briefOnlyOpenTo = {
      schemaVersion: 2,
      targetSectors: {
        ideal: [],
        openTo: [{ text: 'Fintech', provenance: 'user' }],
        exclusions: [],
      },
    } as unknown as SearchBrief;
    expect(deriveSectionNarrative('targetSectors', briefOnlyOpenTo)).toBe(
      'Open to opportunities in Fintech.'
    );

    const briefOnlyIdeal = {
      schemaVersion: 2,
      targetSectors: {
        ideal: [{ text: 'AI Infra', provenance: 'user' }],
        openTo: [],
        exclusions: [],
      },
    } as unknown as SearchBrief;
    expect(deriveSectionNarrative('targetSectors', briefOnlyIdeal)).toBe(
      'Ideally targeting roles in AI Infra.'
    );

    const briefEmpty = {
      schemaVersion: 2,
      targetSectors: { ideal: [], openTo: [], exclusions: [] },
    } as unknown as SearchBrief;
    expect(deriveSectionNarrative('targetSectors', briefEmpty)).toBeNull();
  });

  it('derives location, compensation, skillsAndTools narratives and handles empty/unknown sections', () => {
    const fullBrief = {
      schemaVersion: 2,
      location: {
        mustHave: [{ text: 'Remote (US)', provenance: 'user' }],
        wouldLike: [{ text: 'San Francisco, CA', provenance: 'user' }],
        exclusions: [],
      },
      compensation: {
        expected: [{ text: '$180k - $220k', provenance: 'user' }, { text: '$200k base', provenance: 'user' }],
      },
      skillsAndTools: {
        wantsToWorkWith: [{ text: 'TypeScript', provenance: 'user' }, { text: 'React', provenance: 'user' }],
        exclusions: [],
      },
    } as unknown as SearchBrief;

    expect(deriveSectionNarrative('location', fullBrief)).toBe(
      'Must be located in or support Remote (US).'
    );

    const locationPrefBrief = {
      schemaVersion: 2,
      location: {
        mustHave: [],
        wouldLike: [{ text: 'New York, NY', provenance: 'user' }],
        exclusions: [],
      },
    } as unknown as SearchBrief;
    expect(deriveSectionNarrative('location', locationPrefBrief)).toBe(
      'Prefers locations including New York, NY.'
    );

    expect(deriveSectionNarrative('compensation', fullBrief)).toBe(
      'Expected compensation is around $180k - $220k or $200k base.'
    );

    expect(deriveSectionNarrative('skillsAndTools', fullBrief)).toBe(
      'Strongly prefers working with TypeScript, React.'
    );

    // Empty cases
    const emptyBrief = {
      schemaVersion: 2,
      location: { mustHave: [], wouldLike: [], exclusions: [] },
      compensation: { expected: [] },
      skillsAndTools: { wantsToWorkWith: [], exclusions: [] },
      targetJobs: { exampleRoleTitles: [], exclusions: [] },
    } as unknown as SearchBrief;
    expect(deriveSectionNarrative('location', emptyBrief)).toBeNull();
    expect(deriveSectionNarrative('compensation', emptyBrief)).toBeNull();
    expect(deriveSectionNarrative('skillsAndTools', emptyBrief)).toBeNull();
    expect(deriveSectionNarrative('targetJobs', emptyBrief)).toBeNull();
    expect(deriveSectionNarrative('unknownSection', fullBrief)).toBeNull();
  });
});
