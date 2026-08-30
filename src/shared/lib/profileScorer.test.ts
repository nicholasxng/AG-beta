import { describe, it, expect } from 'vitest';
import {
  calculateProfileReadiness,
  getProfileStrengthLabel,
  getProfileScoreBreakdown,
} from './profileScorer';
import { Profile } from '../types';

describe('profileScorer', () => {
  it('returns 0 for empty or null profile', () => {
    expect(calculateProfileReadiness(null)).toBe(0);
    expect(calculateProfileReadiness({})).toBe(0);
  });

  it('ignores the default bio placeholder', () => {
    const profile: Partial<Profile> = {
      extractedSummary: 'Awaiting resume ingestion to build your strategic narrative.',
    };
    expect(calculateProfileReadiness(profile)).toBe(0);
  });

  it('awards points for searchBrief.overview.text when extractedSummary is empty or placeholder', () => {
    const profile: Partial<Profile> = {
      extractedSummary: 'Awaiting resume ingestion to build your strategic narrative.',
      searchBrief: {
        schemaVersion: 2,
        overview: { text: 'Senior Technical Program Manager with deep infra background', provenance: 'ai' },
        targetSectors: { ideal: [], openTo: [], exclusions: [] },
        targetCompanies: { similarTo: [], wouldLike: [], exclusions: [] },
        targetJobs: { exampleRoleTitles: [], levelFloor: { value: '', provenance: 'user' }, exclusions: [] },
        location: { mustHave: [], wouldLike: [], exclusions: [] },
        compensation: { minimum: { value: '', provenance: 'user' }, expected: [] },
        skillsAndTools: { wantsToWorkWith: [], exclusions: [] },
        fitCalibration: { excellent: [], good: [], borderline: [], notAFit: [] },
      },
    };
    expect(calculateProfileReadiness(profile)).toBe(20);
  });

  it('calculates full score for a complete profile', () => {
    const fullProfile: Partial<Profile> = {
      extractedSummary: 'Accomplished engineering leader.',
      experience: [
        { id: '1', role: 'Staff Engineer', company: 'TechCorp', period: '2021 - Present' },
        { id: '2', role: 'Senior Engineer', company: 'StartupInc', period: '2018 - 2021' },
      ],
      skills: ['TypeScript', 'React', 'Node.js', 'PostgreSQL', 'Docker'],
      nextRole: 'VP of Engineering',
      searchBrief: {
        schemaVersion: 2,
        targetSectors: { ideal: [], openTo: [], exclusions: [] },
        targetCompanies: { similarTo: [], wouldLike: [], exclusions: [] },
        targetJobs: {
          exampleRoleTitles: [{ text: 'VP of Engineering', provenance: 'user' }],
          levelFloor: { value: 'Staff', provenance: 'user' },
          exclusions: [],
        },
        location: {
          mustHave: [{ text: 'Remote', provenance: 'user' }],
          wouldLike: [],
          exclusions: [],
        },
        compensation: {
          minimum: { value: '$220,000', provenance: 'user' },
          expected: [],
        },
        skillsAndTools: { wantsToWorkWith: [], exclusions: [] },
        fitCalibration: { excellent: [], good: [], borderline: [], notAFit: [] },
      },
    };

    const score = calculateProfileReadiness(fullProfile);
    expect(score).toBe(100);
    expect(getProfileStrengthLabel(score)).toBe('Exceptional');
  });

  it('returns appropriate labels for score brackets', () => {
    expect(getProfileStrengthLabel(90)).toBe('Exceptional');
    expect(getProfileStrengthLabel(75)).toBe('Strong');
    expect(getProfileStrengthLabel(50)).toBe('Good');
    expect(getProfileStrengthLabel(20)).toBe('Building');
  });

  it('returns structured score breakdown with tips for missing components', () => {
    const partialProfile: Partial<Profile> = {
      skills: ['React', 'TypeScript'],
      extractedSummary: 'Accomplished engineering leader.',
    };

    const breakdown = getProfileScoreBreakdown(partialProfile);
    expect(breakdown).toHaveLength(6);

    const bioDim = breakdown.find((d) => d.id === 'bio');
    expect(bioDim?.score).toBe(20);
    expect(bioDim?.tip).toBeUndefined();

    const skillsDim = breakdown.find((d) => d.id === 'skills');
    expect(skillsDim?.score).toBe(10);
    expect(skillsDim?.tip).toBeDefined();

    const expDim = breakdown.find((d) => d.id === 'experience');
    expect(expDim?.score).toBe(0);
    expect(expDim?.tip).toContain('Add 2 or more verified career milestones');
  });
});
