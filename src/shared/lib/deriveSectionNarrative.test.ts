import { describe, it, expect } from 'vitest';
import { deriveSectionNarrative } from './deriveSectionNarrative';
import { SearchBrief } from '../types';

describe('deriveSectionNarrative', () => {
  it('returns null if brief is undefined', () => {
    expect(deriveSectionNarrative('targetSectors')).toBeNull();
  });

  // Tests: targetSectors branching with both ideal and openTo, only ideal, only openTo, or empty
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

  it('handles targetSectors with only ideal or only openTo, and returns null when empty', () => {
    const briefOnlyIdeal: SearchBrief = {
      schemaVersion: 2,
      targetSectors: {
        ideal: [{ text: 'AI Infrastructure', provenance: 'user' }],
        openTo: [],
        exclusions: [],
      },
      targetCompanies: { similarTo: [], wouldLike: [], exclusions: [] },
      targetJobs: { exampleRoleTitles: [], exclusions: [] },
      location: { mustHave: [], wouldLike: [], exclusions: [] },
      compensation: { expected: [] },
      skillsAndTools: { wantsToWorkWith: [], exclusions: [] },
      fitCalibration: { excellent: [], good: [], borderline: [], notAFit: [] },
    };
    expect(deriveSectionNarrative('targetSectors', briefOnlyIdeal)).toBe(
      'Ideally targeting roles in AI Infrastructure.'
    );

    const briefOnlyOpenTo: SearchBrief = {
      schemaVersion: 2,
      targetSectors: {
        ideal: [],
        openTo: [{ text: 'Fintech', provenance: 'user' }],
        exclusions: [],
      },
      targetCompanies: { similarTo: [], wouldLike: [], exclusions: [] },
      targetJobs: { exampleRoleTitles: [], exclusions: [] },
      location: { mustHave: [], wouldLike: [], exclusions: [] },
      compensation: { expected: [] },
      skillsAndTools: { wantsToWorkWith: [], exclusions: [] },
      fitCalibration: { excellent: [], good: [], borderline: [], notAFit: [] },
    };
    expect(deriveSectionNarrative('targetSectors', briefOnlyOpenTo)).toBe(
      'Open to opportunities in Fintech.'
    );

    const briefEmpty: SearchBrief = {
      schemaVersion: 2,
      targetSectors: { ideal: [], openTo: [], exclusions: [] },
      targetCompanies: { similarTo: [], wouldLike: [], exclusions: [] },
      targetJobs: { exampleRoleTitles: [], exclusions: [] },
      location: { mustHave: [], wouldLike: [], exclusions: [] },
      compensation: { expected: [] },
      skillsAndTools: { wantsToWorkWith: [], exclusions: [] },
      fitCalibration: { excellent: [], good: [], borderline: [], notAFit: [] },
    };
    expect(deriveSectionNarrative('targetSectors', briefEmpty)).toBeNull();
  });

  // Tests: targetCompanies branching with wouldLike + similarTo, only wouldLike, only similarTo, and empty
  it('handles targetCompanies combinations and returns null when empty', () => {
    const briefBoth: SearchBrief = {
      schemaVersion: 2,
      targetSectors: { ideal: [], openTo: [], exclusions: [] },
      targetCompanies: {
        wouldLike: [{ text: 'Stripe', provenance: 'user' }],
        similarTo: [{ text: 'Adyen', provenance: 'user' }],
        exclusions: [],
      },
      targetJobs: { exampleRoleTitles: [], exclusions: [] },
      location: { mustHave: [], wouldLike: [], exclusions: [] },
      compensation: { expected: [] },
      skillsAndTools: { wantsToWorkWith: [], exclusions: [] },
      fitCalibration: { excellent: [], good: [], borderline: [], notAFit: [] },
    };
    expect(deriveSectionNarrative('targetCompanies', briefBoth)).toBe(
      'Looking for opportunities at companies like Stripe or similar to Adyen.'
    );

    const briefWouldLikeOnly: SearchBrief = {
      schemaVersion: 2,
      targetSectors: { ideal: [], openTo: [], exclusions: [] },
      targetCompanies: {
        wouldLike: [{ text: 'OpenAI', provenance: 'user' }],
        similarTo: [],
        exclusions: [],
      },
      targetJobs: { exampleRoleTitles: [], exclusions: [] },
      location: { mustHave: [], wouldLike: [], exclusions: [] },
      compensation: { expected: [] },
      skillsAndTools: { wantsToWorkWith: [], exclusions: [] },
      fitCalibration: { excellent: [], good: [], borderline: [], notAFit: [] },
    };
    expect(deriveSectionNarrative('targetCompanies', briefWouldLikeOnly)).toBe(
      'Looking for opportunities at companies like OpenAI.'
    );

    const briefSimilarToOnly: SearchBrief = {
      schemaVersion: 2,
      targetSectors: { ideal: [], openTo: [], exclusions: [] },
      targetCompanies: {
        wouldLike: [],
        similarTo: [{ text: 'Datadog', provenance: 'user' }],
        exclusions: [],
      },
      targetJobs: { exampleRoleTitles: [], exclusions: [] },
      location: { mustHave: [], wouldLike: [], exclusions: [] },
      compensation: { expected: [] },
      skillsAndTools: { wantsToWorkWith: [], exclusions: [] },
      fitCalibration: { excellent: [], good: [], borderline: [], notAFit: [] },
    };
    expect(deriveSectionNarrative('targetCompanies', briefSimilarToOnly)).toBe(
      'Looking for opportunities at companies similar to Datadog.'
    );

    const briefEmpty: SearchBrief = {
      schemaVersion: 2,
      targetSectors: { ideal: [], openTo: [], exclusions: [] },
      targetCompanies: { similarTo: [], wouldLike: [], exclusions: [] },
      targetJobs: { exampleRoleTitles: [], exclusions: [] },
      location: { mustHave: [], wouldLike: [], exclusions: [] },
      compensation: { expected: [] },
      skillsAndTools: { wantsToWorkWith: [], exclusions: [] },
      fitCalibration: { excellent: [], good: [], borderline: [], notAFit: [] },
    };
    expect(deriveSectionNarrative('targetCompanies', briefEmpty)).toBeNull();
  });

  // Tests: targetJobs narrative with titles and when empty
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

    const briefEmpty: SearchBrief = {
      ...brief,
      targetJobs: { exampleRoleTitles: [], exclusions: [] },
    };
    expect(deriveSectionNarrative('targetJobs', briefEmpty)).toBeNull();
  });

  // Tests: location narrative with mustHave, wouldLike, and empty
  it('handles location narrative for mustHave and wouldLike branches, returning null when empty', () => {
    const briefMustHave: SearchBrief = {
      schemaVersion: 2,
      targetSectors: { ideal: [], openTo: [], exclusions: [] },
      targetCompanies: { similarTo: [], wouldLike: [], exclusions: [] },
      targetJobs: { exampleRoleTitles: [], exclusions: [] },
      location: {
        mustHave: [{ text: 'Remote', provenance: 'user' }, { text: 'San Francisco', provenance: 'user' }],
        wouldLike: [],
        exclusions: [],
      },
      compensation: { expected: [] },
      skillsAndTools: { wantsToWorkWith: [], exclusions: [] },
      fitCalibration: { excellent: [], good: [], borderline: [], notAFit: [] },
    };
    expect(deriveSectionNarrative('location', briefMustHave)).toBe(
      'Must be located in or support Remote, San Francisco.'
    );

    const briefWouldLike: SearchBrief = {
      schemaVersion: 2,
      targetSectors: { ideal: [], openTo: [], exclusions: [] },
      targetCompanies: { similarTo: [], wouldLike: [], exclusions: [] },
      targetJobs: { exampleRoleTitles: [], exclusions: [] },
      location: {
        mustHave: [],
        wouldLike: [{ text: 'New York', provenance: 'user' }],
        exclusions: [],
      },
      compensation: { expected: [] },
      skillsAndTools: { wantsToWorkWith: [], exclusions: [] },
      fitCalibration: { excellent: [], good: [], borderline: [], notAFit: [] },
    };
    expect(deriveSectionNarrative('location', briefWouldLike)).toBe(
      'Prefers locations including New York.'
    );

    const briefEmpty: SearchBrief = {
      schemaVersion: 2,
      targetSectors: { ideal: [], openTo: [], exclusions: [] },
      targetCompanies: { similarTo: [], wouldLike: [], exclusions: [] },
      targetJobs: { exampleRoleTitles: [], exclusions: [] },
      location: { mustHave: [], wouldLike: [], exclusions: [] },
      compensation: { expected: [] },
      skillsAndTools: { wantsToWorkWith: [], exclusions: [] },
      fitCalibration: { excellent: [], good: [], borderline: [], notAFit: [] },
    };
    expect(deriveSectionNarrative('location', briefEmpty)).toBeNull();
  });

  // Tests: compensation narrative with expected values and when empty
  it('handles compensation narrative when expected exists or is empty', () => {
    const brief: SearchBrief = {
      schemaVersion: 2,
      targetSectors: { ideal: [], openTo: [], exclusions: [] },
      targetCompanies: { similarTo: [], wouldLike: [], exclusions: [] },
      targetJobs: { exampleRoleTitles: [], exclusions: [] },
      location: { mustHave: [], wouldLike: [], exclusions: [] },
      compensation: {
        expected: [{ text: '$200k base', provenance: 'user' }, { text: '$250k total', provenance: 'user' }],
      },
      skillsAndTools: { wantsToWorkWith: [], exclusions: [] },
      fitCalibration: { excellent: [], good: [], borderline: [], notAFit: [] },
    };
    expect(deriveSectionNarrative('compensation', brief)).toBe(
      'Expected compensation is around $200k base or $250k total.'
    );

    const briefEmpty: SearchBrief = {
      ...brief,
      compensation: { expected: [] },
    };
    expect(deriveSectionNarrative('compensation', briefEmpty)).toBeNull();
  });

  // Tests: skillsAndTools narrative with wantsToWorkWith and when empty
  it('handles skillsAndTools narrative when wantsToWorkWith exists or is empty', () => {
    const brief: SearchBrief = {
      schemaVersion: 2,
      targetSectors: { ideal: [], openTo: [], exclusions: [] },
      targetCompanies: { similarTo: [], wouldLike: [], exclusions: [] },
      targetJobs: { exampleRoleTitles: [], exclusions: [] },
      location: { mustHave: [], wouldLike: [], exclusions: [] },
      compensation: { expected: [] },
      skillsAndTools: {
        wantsToWorkWith: [{ text: 'TypeScript', provenance: 'user' }, { text: 'React', provenance: 'user' }],
        exclusions: [],
      },
      fitCalibration: { excellent: [], good: [], borderline: [], notAFit: [] },
    };
    expect(deriveSectionNarrative('skillsAndTools', brief)).toBe(
      'Strongly prefers working with TypeScript, React.'
    );

    const briefEmpty: SearchBrief = {
      ...brief,
      skillsAndTools: { wantsToWorkWith: [], exclusions: [] },
    };
    expect(deriveSectionNarrative('skillsAndTools', briefEmpty)).toBeNull();
  });

  // Tests: fitCalibration strictly returns null (1:1 spec parity)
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

  // Tests: unknown section keys fall through default case and return null
  it('returns null for unknown section keys', () => {
    const brief: SearchBrief = {
      schemaVersion: 2,
      targetSectors: { ideal: [], openTo: [], exclusions: [] },
      targetCompanies: { similarTo: [], wouldLike: [], exclusions: [] },
      targetJobs: { exampleRoleTitles: [], exclusions: [] },
      location: { mustHave: [], wouldLike: [], exclusions: [] },
      compensation: { expected: [] },
      skillsAndTools: { wantsToWorkWith: [], exclusions: [] },
      fitCalibration: { excellent: [], good: [], borderline: [], notAFit: [] },
    };

    expect(deriveSectionNarrative('unknownSection', brief)).toBeNull();
  });
});
