import { describe, it, expect } from 'vitest';
import { computeSectionHash, resolveSectionNarrative } from './searchBriefNarrative';
import { SearchBrief } from '../types';

describe('searchBriefNarrative', () => {
  describe('computeSectionHash', () => {
    it('generates deterministic hash based on signals and scalars', () => {
      const section1 = {
        ideal: [{ text: 'Developer Tools', provenance: 'user' }],
        openTo: [{ text: 'Enterprise', provenance: 'user' }],
        exclusions: [{ text: 'Crypto', provenance: 'user' }],
      };
      const section2 = {
        openTo: [{ text: 'Enterprise', provenance: 'user' }],
        ideal: [{ text: 'Developer Tools', provenance: 'user' }],
        exclusions: [{ text: 'Crypto', provenance: 'user' }],
      };

      expect(computeSectionHash(section1)).toBe(computeSectionHash(section2));
    });

    it('changes hash when signals change', () => {
      const section1 = {
        ideal: [{ text: 'Developer Tools', provenance: 'user' }],
      };
      const section2 = {
        ideal: [{ text: 'Developer Tools', provenance: 'user' }, { text: 'Fintech', provenance: 'user' }],
      };

      expect(computeSectionHash(section1)).not.toBe(computeSectionHash(section2));
    });

    it('does not change hash when narrative metadata changes', () => {
      const sectionWithoutNarrative = {
        ideal: [{ text: 'Developer Tools', provenance: 'user' }],
      };
      const sectionWithNarrative = {
        ideal: [{ text: 'Developer Tools', provenance: 'user' }],
        narrative: {
          text: 'Custom narrative text',
          provenance: 'ai' as const,
          sourceHash: 'h_123',
          updatedAt: '2026-08-16T00:00:00Z',
        },
      };

      expect(computeSectionHash(sectionWithNarrative)).toBe(computeSectionHash(sectionWithoutNarrative));
    });
  });

  describe('resolveSectionNarrative', () => {
    it('returns null if brief is undefined or sectionKey is fitCalibration', () => {
      expect(resolveSectionNarrative('targetSectors')).toBeNull();
      
      const brief: SearchBrief = {
        schemaVersion: 2,
        targetSectors: { ideal: [], openTo: [], exclusions: [] },
        targetCompanies: { similarTo: [], wouldLike: [], exclusions: [] },
        targetJobs: { exampleRoleTitles: [], exclusions: [] },
        location: { mustHave: [], wouldLike: [], exclusions: [] },
        compensation: { expected: [] },
        skillsAndTools: { wantsToWorkWith: [], exclusions: [] },
        fitCalibration: { excellent: [{ text: 'Autonomy', provenance: 'user' }], good: [], borderline: [], notAFit: [] },
      };
      expect(resolveSectionNarrative('fitCalibration', brief)).toBeNull();
    });

    it('returns stored narrative when sourceHash matches active signals', () => {
      const section = {
        ideal: [{ text: 'Developer Tools', provenance: 'user' as const }],
        openTo: [],
        exclusions: [],
      };
      const hash = computeSectionHash(section);

      const brief: SearchBrief = {
        schemaVersion: 2,
        targetSectors: {
          ...section,
          narrative: {
            text: 'Deeply drawn to developer tooling and developer experience.',
            provenance: 'ai',
            sourceHash: hash,
          },
        },
        targetCompanies: { similarTo: [], wouldLike: [], exclusions: [] },
        targetJobs: { exampleRoleTitles: [], exclusions: [] },
        location: { mustHave: [], wouldLike: [], exclusions: [] },
        compensation: { expected: [] },
        skillsAndTools: { wantsToWorkWith: [], exclusions: [] },
        fitCalibration: { excellent: [], good: [], borderline: [], notAFit: [] },
      };

      expect(resolveSectionNarrative('targetSectors', brief)).toBe(
        'Deeply drawn to developer tooling and developer experience.'
      );
    });

    it('falls back to deriveSectionNarrative on sourceHash mismatch (hash guard)', () => {
      const brief: SearchBrief = {
        schemaVersion: 2,
        targetSectors: {
          ideal: [{ text: 'Developer Tools', provenance: 'user' }, { text: 'Fintech', provenance: 'user' }],
          openTo: [],
          exclusions: [],
          narrative: {
            text: 'Outdated prose that does not match the new Fintech bullet.',
            provenance: 'ai',
            sourceHash: 'h_outdated_hash',
          },
        },
        targetCompanies: { similarTo: [], wouldLike: [], exclusions: [] },
        targetJobs: { exampleRoleTitles: [], exclusions: [] },
        location: { mustHave: [], wouldLike: [], exclusions: [] },
        compensation: { expected: [] },
        skillsAndTools: { wantsToWorkWith: [], exclusions: [] },
        fitCalibration: { excellent: [], good: [], borderline: [], notAFit: [] },
      };

      // Hash mismatch triggers automatic honest fallback to deterministic prose
      expect(resolveSectionNarrative('targetSectors', brief)).toBe(
        'Ideally targeting roles in Developer Tools, Fintech.'
      );
    });

    it('falls back to deriveSectionNarrative when stored narrative lacks sourceHash', () => {
      const brief: SearchBrief = {
        schemaVersion: 2,
        targetSectors: {
          ideal: [{ text: 'Developer Tools', provenance: 'user' }],
          openTo: [],
          exclusions: [],
          narrative: {
            text: 'Hashless prose',
            provenance: 'ai',
            // sourceHash omitted
          },
        },
        targetCompanies: { similarTo: [], wouldLike: [], exclusions: [] },
        targetJobs: { exampleRoleTitles: [], exclusions: [] },
        location: { mustHave: [], wouldLike: [], exclusions: [] },
        compensation: { expected: [] },
        skillsAndTools: { wantsToWorkWith: [], exclusions: [] },
        fitCalibration: { excellent: [], good: [], borderline: [], notAFit: [] },
      };

      expect(resolveSectionNarrative('targetSectors', brief)).toBe(
        'Ideally targeting roles in Developer Tools.'
      );
    });

    it('falls back to deriveSectionNarrative when no stored narrative exists', () => {
      const brief: SearchBrief = {
        schemaVersion: 2,
        targetSectors: {
          ideal: [{ text: 'Developer Tools', provenance: 'user' }],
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

      expect(resolveSectionNarrative('targetSectors', brief)).toBe(
        'Ideally targeting roles in Developer Tools.'
      );
    });

    // Tests: Section missing from brief returns null
    it('returns null when the target section is missing or undefined on the brief', () => {
      const brief = {
        schemaVersion: 2,
      } as unknown as SearchBrief;

      expect(resolveSectionNarrative('targetSectors', brief)).toBeNull();
    });
  });

  // Tests: computeSectionHash handling falsy, scalar, and object value properties
  describe('computeSectionHash edge cases', () => {
    it('returns empty string for null, undefined, or non-object input', () => {
      expect(computeSectionHash(null)).toBe('');
      expect(computeSectionHash(undefined)).toBe('');
      expect(computeSectionHash('string-input')).toBe('');
      expect(computeSectionHash(42)).toBe('');
    });

    it('handles scalar string and object-with-value properties with meaningful invariants', () => {
      expect(computeSectionHash({ seniorityLevel: 'Staff' }))
        .not.toBe(computeSectionHash({ seniorityLevel: 'Senior' }));
      expect(computeSectionHash({ workArrangement: { value: 'Remote' } }))
        .toBe(computeSectionHash({ workArrangement: 'Remote' }));
    });

    it('handles item missing text and val missing value fallback branches', () => {
      expect(computeSectionHash({ ideal: [{ provenance: 'user' }] }))
        .toBe(computeSectionHash({ ideal: [] }));
      expect(computeSectionHash({ workArrangement: { value: '' } }))
        .toBe(computeSectionHash({ workArrangement: '' }));
    });
  });
});
