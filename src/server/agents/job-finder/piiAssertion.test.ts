import { describe, it, expect } from 'vitest';
import { assertNoPII, assertNoPIIOrThrow, PiiAssertionError } from './piiAssertion.js';
import { CandidateContextSnapshot } from './types.js';

describe('Outbound Search Query PII Pre-Flight Assertion Validator (T044 / US5 / AGY-153)', () => {
  const createMockSnapshot = (): CandidateContextSnapshot => ({
    candidateId: 'test-candidate-001',
    snapshotTimestamp: '2026-08-24T12:00:00.000Z',
    searchBrief: {
      schemaVersion: 2,
      targetSectors: { ideal: [], openTo: [], exclusions: [] },
      targetCompanies: { similarTo: [], wouldLike: [], exclusions: [] },
      targetJobs: { exampleRoleTitles: [{ text: 'Senior Software Engineer', provenance: 'user' }], exclusions: [] },
      location: { mustHave: [{ text: 'Remote', provenance: 'user' }], wouldLike: [], exclusions: [] },
      compensation: { expected: [] },
      skillsAndTools: { wantsToWorkWith: [{ text: 'TypeScript', provenance: 'user' }], exclusions: [] },
      fitCalibration: { excellent: [], good: [], borderline: [], notAFit: [] },
    },
    careerMemories: [
      {
        id: 'mem-1',
        memory: 'Confidential project Apollo launch details and private salary grievances',
        category: 'PrivateNote',
        sentiment: 'negative',
      },
    ],
    resume: {
      role: 'Staff Engineer',
      company: 'LegacyCorp Technologies',
      period: '2022-Present',
      bullets: ['Leading platform engineering team'],
    },
    statusFlags: {
      searchBrief: 'present',
      memories: 'present',
      resume: 'present',
    },
  });

  it('passes clean role-based search queries with zero PII', () => {
    const snapshot = createMockSnapshot();
    const query = '(site:greenhouse.io OR site:lever.co) ("Senior Software Engineer") ("TypeScript") ("Remote")';

    const result = assertNoPII(query, snapshot);
    expect(result.passed).toBe(true);
    expect(result.violations).toHaveLength(0);
    expect(() => assertNoPIIOrThrow(query, snapshot)).not.toThrow();
  });

  it('detects and rejects email addresses or arbitrary email patterns', () => {
    const snapshot = createMockSnapshot();
    const query = 'software engineer openings contact jane.doe@example.com';

    const result = assertNoPII(query, snapshot);
    expect(result.passed).toBe(false);
    expect(result.violations.some((v) => v.toLowerCase().includes('email'))).toBe(true);
    expect(() => assertNoPIIOrThrow(query, snapshot)).toThrow(PiiAssertionError);
  });

  it('detects and rejects phone numbers or phone number patterns', () => {
    const snapshot = createMockSnapshot();
    const query = 'developer jobs 555-867-5309 remote';

    const result = assertNoPII(query, snapshot);
    expect(result.passed).toBe(false);
    expect(result.violations.some((v) => v.toLowerCase().includes('phone'))).toBe(true);
  });

  it('detects and rejects current employer name from resume', () => {
    const snapshot = createMockSnapshot();
    const query = 'jobs matching experience at LegacyCorp Technologies';

    const result = assertNoPII(query, snapshot);
    expect(result.passed).toBe(false);
    expect(result.violations.some((v) => v.includes('LegacyCorp Technologies'))).toBe(true);
  });

  it('detects and rejects verbatim private memory phrases', () => {
    const snapshot = createMockSnapshot();
    const query = 'jobs avoiding Confidential project Apollo launch details and private salary grievances';

    const result = assertNoPII(query, snapshot);
    expect(result.passed).toBe(false);
    expect(result.violations.some((v) => v.toLowerCase().includes('memory'))).toBe(true);
  });

  it('detects and rejects candidate name from resume or search brief', () => {
    const snapshot = createMockSnapshot();
    (snapshot.resume as any).candidateName = 'Alexander Hamilton';

    const query = 'engineering roles suited for Alexander Hamilton';
    const result = assertNoPII(query, snapshot);
    expect(result.passed).toBe(false);
    expect(result.violations.some((v) => v.includes('Alexander Hamilton'))).toBe(true);

    const partQuery = 'openings matching Hamilton background';
    const partResult = assertNoPII(partQuery, snapshot);
    expect(partResult.passed).toBe(false);
    expect(partResult.violations.some((v) => v.includes('Hamilton'))).toBe(true);
  });
});
