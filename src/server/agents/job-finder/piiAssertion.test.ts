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
      bullets: [
        'Jane Doe leading platform engineering team',
        'Contact: jane.doe@example.com, phone: (555) 867-5309',
      ],
      name: 'Jane Doe',
      email: 'jane.doe@example.com',
      phone: '(555) 867-5309',
    } as any,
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

  it('detects and rejects candidate full name or name tokens', () => {
    const snapshot = createMockSnapshot();
    const query = 'jobs for Jane Doe Senior Software Engineer';

    const result = assertNoPII(query, snapshot);
    expect(result.passed).toBe(false);
    expect(result.violations.some((v) => v.includes('Jane Doe'))).toBe(true);
    expect(() => assertNoPIIOrThrow(query, snapshot)).toThrow(PiiAssertionError);
  });

  it('detects and rejects candidate email addresses or arbitrary email patterns', () => {
    const snapshot = createMockSnapshot();
    const query = 'software engineer openings contact jane.doe@example.com';

    const result = assertNoPII(query, snapshot);
    expect(result.passed).toBe(false);
    expect(result.violations.some((v) => v.toLowerCase().includes('email'))).toBe(true);
  });

  it('detects and rejects candidate phone numbers or phone number patterns', () => {
    const snapshot = createMockSnapshot();
    const query = 'developer jobs 555-867-5309 remote';

    const result = assertNoPII(query, snapshot);
    expect(result.passed).toBe(false);
    expect(result.violations.some((v) => v.toLowerCase().includes('phone'))).toBe(true);
  });

  it('detects and rejects current employer name', () => {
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
});
