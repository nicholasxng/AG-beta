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

  // Tests: specs/AGY-1-account-partner-onboarding/counterplan-searchbrief-1to1-refactor.md
  // targetSectors branches: ideal only, openTo only, and empty fallback
  it('derives targetSectors with ideal only or openTo only, and returns null when empty', () => {
    const idealOnlyBrief: SearchBrief = {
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
    expect(deriveSectionNarrative('targetSectors', idealOnlyBrief)).toBe(
      'Ideally targeting roles in AI Infrastructure.'
    );

    const openToOnlyBrief: SearchBrief = {
      schemaVersion: 2,
      targetSectors: {
        ideal: [],
        openTo: [{ text: 'Developer Tools', provenance: 'user' }],
        exclusions: [],
      },
      targetCompanies: { similarTo: [], wouldLike: [], exclusions: [] },
      targetJobs: { exampleRoleTitles: [], exclusions: [] },
      location: { mustHave: [], wouldLike: [], exclusions: [] },
      compensation: { expected: [] },
      skillsAndTools: { wantsToWorkWith: [], exclusions: [] },
      fitCalibration: { excellent: [], good: [], borderline: [], notAFit: [] },
    };
    expect(deriveSectionNarrative('targetSectors', openToOnlyBrief)).toBe(
      'Open to opportunities in Developer Tools.'
    );

    const emptySectorsBrief: SearchBrief = {
      schemaVersion: 2,
      targetSectors: { ideal: [], openTo: [], exclusions: [] },
      targetCompanies: { similarTo: [], wouldLike: [], exclusions: [] },
      targetJobs: { exampleRoleTitles: [], exclusions: [] },
      location: { mustHave: [], wouldLike: [], exclusions: [] },
      compensation: { expected: [] },
      skillsAndTools: { wantsToWorkWith: [], exclusions: [] },
      fitCalibration: { excellent: [], good: [], borderline: [], notAFit: [] },
    };
    expect(deriveSectionNarrative('targetSectors', emptySectorsBrief)).toBeNull();
  });

  // Tests: specs/AGY-1-account-partner-onboarding/counterplan-searchbrief-1to1-refactor.md
  // targetCompanies branches: wouldLike with similarTo, wouldLike only, similarTo only, and empty fallback
  it('derives targetCompanies variations and returns null when empty', () => {
    const bothCompaniesBrief: SearchBrief = {
      schemaVersion: 2,
      targetSectors: { ideal: [], openTo: [], exclusions: [] },
      targetCompanies: {
        wouldLike: [{ text: 'Anthropic', provenance: 'user' }],
        similarTo: [{ text: 'OpenAI', provenance: 'user' }],
        exclusions: [],
      },
      targetJobs: { exampleRoleTitles: [], exclusions: [] },
      location: { mustHave: [], wouldLike: [], exclusions: [] },
      compensation: { expected: [] },
      skillsAndTools: { wantsToWorkWith: [], exclusions: [] },
      fitCalibration: { excellent: [], good: [], borderline: [], notAFit: [] },
    };
    expect(deriveSectionNarrative('targetCompanies', bothCompaniesBrief)).toBe(
      'Looking for opportunities at companies like Anthropic or similar to OpenAI.'
    );

    const wouldLikeOnlyBrief: SearchBrief = {
      schemaVersion: 2,
      targetSectors: { ideal: [], openTo: [], exclusions: [] },
      targetCompanies: {
        wouldLike: [{ text: 'Stripe', provenance: 'user' }],
        similarTo: [],
        exclusions: [],
      },
      targetJobs: { exampleRoleTitles: [], exclusions: [] },
      location: { mustHave: [], wouldLike: [], exclusions: [] },
      compensation: { expected: [] },
      skillsAndTools: { wantsToWorkWith: [], exclusions: [] },
      fitCalibration: { excellent: [], good: [], borderline: [], notAFit: [] },
    };
    expect(deriveSectionNarrative('targetCompanies', wouldLikeOnlyBrief)).toBe(
      'Looking for opportunities at companies like Stripe.'
    );

    const similarToOnlyBrief: SearchBrief = {
      schemaVersion: 2,
      targetSectors: { ideal: [], openTo: [], exclusions: [] },
      targetCompanies: {
        wouldLike: [],
        similarTo: [{ text: 'Linear', provenance: 'user' }],
        exclusions: [],
      },
      targetJobs: { exampleRoleTitles: [], exclusions: [] },
      location: { mustHave: [], wouldLike: [], exclusions: [] },
      compensation: { expected: [] },
      skillsAndTools: { wantsToWorkWith: [], exclusions: [] },
      fitCalibration: { excellent: [], good: [], borderline: [], notAFit: [] },
    };
    expect(deriveSectionNarrative('targetCompanies', similarToOnlyBrief)).toBe(
      'Looking for opportunities at companies similar to Linear.'
    );

    const emptyCompaniesBrief: SearchBrief = {
      schemaVersion: 2,
      targetSectors: { ideal: [], openTo: [], exclusions: [] },
      targetCompanies: { wouldLike: [], similarTo: [], exclusions: [] },
      targetJobs: { exampleRoleTitles: [], exclusions: [] },
      location: { mustHave: [], wouldLike: [], exclusions: [] },
      compensation: { expected: [] },
      skillsAndTools: { wantsToWorkWith: [], exclusions: [] },
      fitCalibration: { excellent: [], good: [], borderline: [], notAFit: [] },
    };
    expect(deriveSectionNarrative('targetCompanies', emptyCompaniesBrief)).toBeNull();
  });

  // Tests: specs/AGY-1-account-partner-onboarding/counterplan-searchbrief-1to1-refactor.md
  // targetJobs empty role titles fallback
  it('returns null for targetJobs when exampleRoleTitles is empty', () => {
    const emptyJobsBrief: SearchBrief = {
      schemaVersion: 2,
      targetSectors: { ideal: [], openTo: [], exclusions: [] },
      targetCompanies: { similarTo: [], wouldLike: [], exclusions: [] },
      targetJobs: { exampleRoleTitles: [], exclusions: [] },
      location: { mustHave: [], wouldLike: [], exclusions: [] },
      compensation: { expected: [] },
      skillsAndTools: { wantsToWorkWith: [], exclusions: [] },
      fitCalibration: { excellent: [], good: [], borderline: [], notAFit: [] },
    };
    expect(deriveSectionNarrative('targetJobs', emptyJobsBrief)).toBeNull();
  });

  // Tests: specs/AGY-1-account-partner-onboarding/counterplan-searchbrief-1to1-refactor.md
  // location branches: mustHave, wouldLike, and empty fallback
  it('derives location narrative for mustHave and wouldLike, returning null when empty', () => {
    const mustHaveBrief: SearchBrief = {
      schemaVersion: 2,
      targetSectors: { ideal: [], openTo: [], exclusions: [] },
      targetCompanies: { similarTo: [], wouldLike: [], exclusions: [] },
      targetJobs: { exampleRoleTitles: [], exclusions: [] },
      location: {
        mustHave: [{ text: 'San Francisco, CA', provenance: 'user' }],
        wouldLike: [],
        exclusions: [],
      },
      compensation: { expected: [] },
      skillsAndTools: { wantsToWorkWith: [], exclusions: [] },
      fitCalibration: { excellent: [], good: [], borderline: [], notAFit: [] },
    };
    expect(deriveSectionNarrative('location', mustHaveBrief)).toBe(
      'Must be located in or support San Francisco, CA.'
    );

    const wouldLikeBrief: SearchBrief = {
      schemaVersion: 2,
      targetSectors: { ideal: [], openTo: [], exclusions: [] },
      targetCompanies: { similarTo: [], wouldLike: [], exclusions: [] },
      targetJobs: { exampleRoleTitles: [], exclusions: [] },
      location: {
        mustHave: [],
        wouldLike: [{ text: 'Remote', provenance: 'user' }],
        exclusions: [],
      },
      compensation: { expected: [] },
      skillsAndTools: { wantsToWorkWith: [], exclusions: [] },
      fitCalibration: { excellent: [], good: [], borderline: [], notAFit: [] },
    };
    expect(deriveSectionNarrative('location', wouldLikeBrief)).toBe(
      'Prefers locations including Remote.'
    );

    const emptyLocationBrief: SearchBrief = {
      schemaVersion: 2,
      targetSectors: { ideal: [], openTo: [], exclusions: [] },
      targetCompanies: { similarTo: [], wouldLike: [], exclusions: [] },
      targetJobs: { exampleRoleTitles: [], exclusions: [] },
      location: { mustHave: [], wouldLike: [], exclusions: [] },
      compensation: { expected: [] },
      skillsAndTools: { wantsToWorkWith: [], exclusions: [] },
      fitCalibration: { excellent: [], good: [], borderline: [], notAFit: [] },
    };
    expect(deriveSectionNarrative('location', emptyLocationBrief)).toBeNull();
  });

  // Tests: specs/AGY-1-account-partner-onboarding/counterplan-searchbrief-1to1-refactor.md
  // compensation branches: populated and empty
  it('derives compensation narrative when expected compensation is provided, returning null when empty', () => {
    const compBrief: SearchBrief = {
      schemaVersion: 2,
      targetSectors: { ideal: [], openTo: [], exclusions: [] },
      targetCompanies: { similarTo: [], wouldLike: [], exclusions: [] },
      targetJobs: { exampleRoleTitles: [], exclusions: [] },
      location: { mustHave: [], wouldLike: [], exclusions: [] },
      compensation: {
        expected: [
          { text: '$200k base', provenance: 'user' },
          { text: '$240k OTE', provenance: 'user' },
        ],
      },
      skillsAndTools: { wantsToWorkWith: [], exclusions: [] },
      fitCalibration: { excellent: [], good: [], borderline: [], notAFit: [] },
    };
    expect(deriveSectionNarrative('compensation', compBrief)).toBe(
      'Expected compensation is around $200k base or $240k OTE.'
    );

    const emptyCompBrief: SearchBrief = {
      schemaVersion: 2,
      targetSectors: { ideal: [], openTo: [], exclusions: [] },
      targetCompanies: { similarTo: [], wouldLike: [], exclusions: [] },
      targetJobs: { exampleRoleTitles: [], exclusions: [] },
      location: { mustHave: [], wouldLike: [], exclusions: [] },
      compensation: { expected: [] },
      skillsAndTools: { wantsToWorkWith: [], exclusions: [] },
      fitCalibration: { excellent: [], good: [], borderline: [], notAFit: [] },
    };
    expect(deriveSectionNarrative('compensation', emptyCompBrief)).toBeNull();
  });

  // Tests: specs/AGY-1-account-partner-onboarding/counterplan-searchbrief-1to1-refactor.md
  // skillsAndTools branches: wantsToWorkWith and empty
  it('derives skillsAndTools narrative when populated, returning null when empty', () => {
    const skillsBrief: SearchBrief = {
      schemaVersion: 2,
      targetSectors: { ideal: [], openTo: [], exclusions: [] },
      targetCompanies: { similarTo: [], wouldLike: [], exclusions: [] },
      targetJobs: { exampleRoleTitles: [], exclusions: [] },
      location: { mustHave: [], wouldLike: [], exclusions: [] },
      compensation: { expected: [] },
      skillsAndTools: {
        wantsToWorkWith: [
          { text: 'TypeScript', provenance: 'user' },
          { text: 'React', provenance: 'user' },
        ],
        exclusions: [],
      },
      fitCalibration: { excellent: [], good: [], borderline: [], notAFit: [] },
    };
    expect(deriveSectionNarrative('skillsAndTools', skillsBrief)).toBe(
      'Strongly prefers working with TypeScript, React.'
    );

    const emptySkillsBrief: SearchBrief = {
      schemaVersion: 2,
      targetSectors: { ideal: [], openTo: [], exclusions: [] },
      targetCompanies: { similarTo: [], wouldLike: [], exclusions: [] },
      targetJobs: { exampleRoleTitles: [], exclusions: [] },
      location: { mustHave: [], wouldLike: [], exclusions: [] },
      compensation: { expected: [] },
      skillsAndTools: { wantsToWorkWith: [], exclusions: [] },
      fitCalibration: { excellent: [], good: [], borderline: [], notAFit: [] },
    };
    expect(deriveSectionNarrative('skillsAndTools', emptySkillsBrief)).toBeNull();
  });

  // Tests: fallback for unknown/unhandled section keys
  it('returns null for unknown section key', () => {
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

  // Tests: specs/AGY-1-account-partner-onboarding/counterplan-searchbrief-1to1-refactor.md
  // targetCompanies companyStage variations (alone and with wouldLike)
  it('derives targetCompanies narrative with companyStage alone and with wouldLike', () => {
    const stageOnlyBrief: SearchBrief = {
      schemaVersion: 2,
      targetSectors: { ideal: [], openTo: [], exclusions: [] },
      targetCompanies: {
        similarTo: [],
        wouldLike: [],
        exclusions: [],
        companyStage: { value: 'Series B or later', provenance: 'user' },
      },
      targetJobs: { exampleRoleTitles: [], exclusions: [] },
      location: { mustHave: [], wouldLike: [], exclusions: [] },
      compensation: { expected: [] },
      skillsAndTools: { wantsToWorkWith: [], exclusions: [] },
      fitCalibration: { excellent: [], good: [], borderline: [], notAFit: [] },
    };
    expect(deriveSectionNarrative('targetCompanies', stageOnlyBrief)).toBe(
      'Company stage: Series B or later.'
    );

    const wouldLikeAndStageBrief: SearchBrief = {
      schemaVersion: 2,
      targetSectors: { ideal: [], openTo: [], exclusions: [] },
      targetCompanies: {
        wouldLike: [{ text: 'Stripe', provenance: 'user' }],
        similarTo: [],
        exclusions: [],
        companyStage: { value: 'Series C+', provenance: 'user' },
      },
      targetJobs: { exampleRoleTitles: [], exclusions: [] },
      location: { mustHave: [], wouldLike: [], exclusions: [] },
      compensation: { expected: [] },
      skillsAndTools: { wantsToWorkWith: [], exclusions: [] },
      fitCalibration: { excellent: [], good: [], borderline: [], notAFit: [] },
    };
    expect(deriveSectionNarrative('targetCompanies', wouldLikeAndStageBrief)).toBe(
      'Looking for opportunities at companies like Stripe. Company stage: Series C+.'
    );
  });

  // Tests: robust handling of undefined/empty nested properties on SearchBrief sections
  it('handles partially formed SearchBrief sections with undefined fields gracefully', () => {
    const minimalBrief = {
      schemaVersion: 2,
    } as unknown as SearchBrief;

    expect(deriveSectionNarrative('targetSectors', minimalBrief)).toBeNull();
    expect(deriveSectionNarrative('targetCompanies', minimalBrief)).toBeNull();
    expect(deriveSectionNarrative('targetJobs', minimalBrief)).toBeNull();
    expect(deriveSectionNarrative('location', minimalBrief)).toBeNull();
    expect(deriveSectionNarrative('compensation', minimalBrief)).toBeNull();
    expect(deriveSectionNarrative('skillsAndTools', minimalBrief)).toBeNull();
  });
});
