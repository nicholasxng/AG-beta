import { describe, it, expect } from 'vitest';
import {
  calculateProfileReadiness,
  getProfileStrengthLabel,
  getProfileScoreBreakdown,
} from './profileScorer';
import { Profile } from '../types';

// Tests: README "Relevance Rating" feature and profile readiness completeness requirements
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

  // Tests: Profile null handling to ensure graceful fallback.
  it('returns default breakdown when profile is null or undefined', () => {
    const breakdown = getProfileScoreBreakdown(null);
    expect(breakdown).toHaveLength(6);
    expect(breakdown.every((dim) => dim.score === 0)).toBe(true);
  });

  // Tests: Partial experience scoring for users with only 1 milestone.
  it('calculates points when experience is an array of length 1', () => {
    const profile = { experience: [{ id: '1', role: 'Dev', company: 'Inc', period: '2023 - 2024' }] };
    expect(calculateProfileReadiness(profile)).toBe(15);
    const breakdown = getProfileScoreBreakdown(profile);
    const expDim = breakdown.find((d) => d.id === 'experience');
    expect(expDim?.score).toBe(15);
  });

  // Tests: Fallback scoring when experience is provided as a free-text string.
  it('calculates points when experience is a string', () => {
    const profile = { experience: '5 years of backend development' } as any;
    expect(calculateProfileReadiness(profile)).toBe(15);
    const breakdown = getProfileScoreBreakdown(profile);
    const expDim = breakdown.find((d) => d.id === 'experience');
    expect(expDim?.score).toBe(15);
  });

  // Tests: Mid-tier skills scoring for users with 3-4 skills.
  it('calculates points when skills length is 3', () => {
    const profile = { skills: ['React', 'Node', 'Go'] };
    expect(calculateProfileReadiness(profile)).toBe(15);
    const breakdown = getProfileScoreBreakdown(profile);
    const skillsDim = breakdown.find((d) => d.id === 'skills');
    expect(skillsDim?.score).toBe(15);
  });

  // Tests: Location scoring based on 'wouldLike' preferences.
  it('calculates points when searchBrief.location.wouldLike is populated', () => {
    const profile = {
      searchBrief: {
        schemaVersion: 2,
        location: { mustHave: [], wouldLike: [{ text: 'NY', provenance: 'user' }], exclusions: [] },
      }
    } as any;
    expect(calculateProfileReadiness(profile)).toBe(10);
    const breakdown = getProfileScoreBreakdown(profile);
    const locDim = breakdown.find((d) => d.id === 'location');
    expect(locDim?.score).toBe(10);
  });

  // Tests: Location scoring based on free-text narrative.
  it('calculates points when searchBrief.location.narrative.text is populated', () => {
    const profile = {
      searchBrief: {
        schemaVersion: 2,
        location: { mustHave: [], wouldLike: [], exclusions: [], narrative: { text: 'Remote anywhere', provenance: 'user' } },
      }
    } as any;
    expect(calculateProfileReadiness(profile)).toBe(10);
    const breakdown = getProfileScoreBreakdown(profile);
    const locDim = breakdown.find((d) => d.id === 'location');
    expect(locDim?.score).toBe(10);
  });

  // Tests: Compensation scoring based on expected ranges.
  it('calculates points when searchBrief.compensation.expected is populated', () => {
    const profile = {
      searchBrief: {
        schemaVersion: 2,
        compensation: { expected: [{ value: '150k', provenance: 'user' }] },
      }
    } as any;
    expect(calculateProfileReadiness(profile)).toBe(10);
    const breakdown = getProfileScoreBreakdown(profile);
    const compDim = breakdown.find((d) => d.id === 'compensation');
    expect(compDim?.score).toBe(10);
  });

  // Tests: Target roles scoring falling back to simple nextRole string.
  it('calculates points when nextRole is populated', () => {
    const profile = {
      nextRole: 'Staff Engineer',
    };
    expect(calculateProfileReadiness(profile)).toBe(15);
    const breakdown = getProfileScoreBreakdown(profile);
    const rolesDim = breakdown.find((d) => d.id === 'roles');
    expect(rolesDim?.score).toBe(15);
  });

  // Tests: Location scoring based on mustHave preferences.
  it('calculates points when searchBrief.location.mustHave is populated', () => {
    const profile = {
      searchBrief: {
        schemaVersion: 2,
        location: { mustHave: [{ text: 'NY', provenance: 'user' }], wouldLike: [], exclusions: [] },
      }
    } as any;
    expect(calculateProfileReadiness(profile)).toBe(10);
    const breakdown = getProfileScoreBreakdown(profile);
    const locDim = breakdown.find((d) => d.id === 'location');
    expect(locDim?.score).toBe(10);
  });

  // Tests: Skill scoring based on skills length being 5 or greater.
  it('calculates points when skills length is 5 or greater', () => {
    const profile = { skills: ['React', 'Node', 'Go', 'TS', 'AWS'] };
    expect(calculateProfileReadiness(profile)).toBe(20);
    const breakdown = getProfileScoreBreakdown(profile);
    const skillsDim = breakdown.find((d) => d.id === 'skills');
    expect(skillsDim?.score).toBe(20);
  });

  // Tests: Skill scoring based on skills length being 1 or 2.
  it('calculates points when skills length is 1 or 2', () => {
    const profile = { skills: ['React'] };
    expect(calculateProfileReadiness(profile)).toBe(10);
    const breakdown = getProfileScoreBreakdown(profile);
    const skillsDim = breakdown.find((d) => d.id === 'skills');
    expect(skillsDim?.score).toBe(10);
  });

  // Tests: Experience scoring when array length is greater than or equal to 2.
  it('calculates points when experience array length is greater than or equal to 2', () => {
    const profile = { experience: [
      { id: '1', role: 'Dev', company: 'A', period: '2023 - 2024' },
      { id: '2', role: 'Dev', company: 'B', period: '2022 - 2023' }
    ] };
    const breakdown = getProfileScoreBreakdown(profile as any);
    const expDim = breakdown.find((d) => d.id === 'experience');
    expect(expDim?.score).toBe(25);
  });

  // Tests: Location scoring handles empty mustHave/wouldLike correctly
  it('handles empty mustHave/wouldLike correctly', () => {
    const profile = {
      searchBrief: {
        schemaVersion: 2,
        location: { mustHave: [], wouldLike: [], exclusions: [] },
      }
    } as any;
    expect(calculateProfileReadiness(profile)).toBe(0);
  });

  // Tests: Skill scoring handles empty skills correctly
  it('calculates points when skills length is 0', () => {
    const profile = { skills: [] };
    expect(calculateProfileReadiness(profile)).toBe(0);
  });

  // Tests: Experience scoring handles empty experience correctly
  it('calculates score breakdown when experience length is 0', () => {
    const profile = { experience: [] };
    const breakdown = getProfileScoreBreakdown(profile as any);
    const expDim = breakdown.find((d) => d.id === 'experience');
    expect(expDim?.score).toBe(0);
  });

  // Tests: Skill scoring handles empty skills correctly in breakdown
  it('calculates score breakdown when skills length is 0', () => {
    const profile = { skills: [] };
    const breakdown = getProfileScoreBreakdown(profile as any);
    const skillsDim = breakdown.find((d) => d.id === 'skills');
    expect(skillsDim?.score).toBe(0);
  });

  // Tests: Bio scoring handles overview text not being a string
  it('calculates score when overview text is not a string', () => {
    const profile = {
      searchBrief: {
        schemaVersion: 2,
        overview: { text: null as any, provenance: 'ai' },
      }
    } as any;
    expect(calculateProfileReadiness(profile)).toBe(0);
  });

  // Tests: Roles scoring handles targetJobs exampleRoleTitles being undefined
  it('calculates score breakdown when targetJobs exampleRoleTitles is undefined', () => {
    const profile = {
      searchBrief: {
        schemaVersion: 2,
        targetJobs: { exampleRoleTitles: undefined as any, levelFloor: undefined, exclusions: [] },
      }
    } as any;
    const breakdown = getProfileScoreBreakdown(profile as any);
    const rolesDim = breakdown.find((d) => d.id === 'roles');
    expect(rolesDim?.score).toBe(0);
  });

  // Tests: Experience scoring handles array of length 1 specifically.
  it('calculates score when experience length is 1', () => {
    const profile = { experience: [{ id: '1', role: 'Dev', company: 'A', period: '2023' }] };
    expect(calculateProfileReadiness(profile)).toBe(15);
  });

  // Tests: Experience scoring handles array of length 1 specifically.
  it('calculates score breakdown when experience length is 1', () => {
    const profile = { experience: [{ id: '1', role: 'Dev', company: 'A', period: '2023' }] };
    const breakdown = getProfileScoreBreakdown(profile as any);
    const expDim = breakdown.find((d) => d.id === 'experience');
    expect(expDim?.score).toBe(15);
  });

  // Tests: Bio scoring handles valid string searchBrief overview.
  it('calculates points when searchBrief.overview.text is a valid string', () => {
    const profile = {
      searchBrief: {
        schemaVersion: 2,
        overview: { text: 'Great PM', provenance: 'ai' },
      }
    } as any;
    expect(calculateProfileReadiness(profile)).toBe(20);
  });

  // Tests: Roles scoring handles valid targetJobs exampleRoleTitles.
  it('calculates points when targetJobs exampleRoleTitles has elements', () => {
    const profile = {
      searchBrief: {
        schemaVersion: 2,
        targetJobs: { exampleRoleTitles: [{ text: 'CEO', provenance: 'user' }], levelFloor: undefined, exclusions: [] },
      }
    } as any;
    expect(calculateProfileReadiness(profile)).toBe(15);
  });
});
