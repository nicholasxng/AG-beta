import { describe, it, expect } from 'vitest';
import { deriveSectionNarrative } from './deriveSectionNarrative';
import { SearchBrief } from '../types';

describe('deriveSectionNarrative', () => {
  it('returns null if brief is undefined', () => {
    expect(deriveSectionNarrative('targetSectors')).toBeNull();
  });

  it('derives targetSectors narrative correctly', () => {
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
      'Ideally targeting roles in Developer Tools, while remaining open to opportunities in Enterprise Software. Strictly excluding roles in Crypto.'
    );
  });

  it('derives targetJobs narrative correctly with level floor', () => {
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
      'Targeting roles such as Staff TPM. The strict level floor is Staff, with no exceptions for down-leveling. Roles including People Management are not a fit.'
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
});
