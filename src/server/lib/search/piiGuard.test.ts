import { describe, it, expect } from 'vitest';
import { assertNoPII, assertNoPIIOrThrow, PiiAssertionError } from './piiGuard';
import type { PiiCandidateContext } from './types';

describe('piiGuard', () => {
  const createMockContext = (): PiiCandidateContext => ({
    resume: {
      company: 'LegacyCorp Technologies',
      name: 'Alexander Hamilton',
    },
    searchBrief: {
      currentEmployer: 'LegacyCorp Technologies',
      candidateName: 'Alexander Hamilton',
    },
    careerMemories: [
      {
        memory: 'Confidential project Apollo launch details and private salary grievances',
      },
    ],
  });

  it('passes clean role-based search queries with zero PII', () => {
    const context = createMockContext();
    const query = '(site:greenhouse.io OR site:lever.co) ("Senior Software Engineer") ("TypeScript") ("Remote")';

    const result = assertNoPII(query, context);
    expect(result.passed).toBe(true);
    expect(result.violations).toHaveLength(0);
    expect(() => assertNoPIIOrThrow(query, context)).not.toThrow();
  });

  it('handles empty, whitespace, or non-string queries gracefully without violations', () => {
    const context = createMockContext();
    expect(assertNoPII('', context)).toEqual({ passed: true, violations: [] });
    expect(assertNoPII('   ', context)).toEqual({ passed: true, violations: [] });
    expect(assertNoPII(null as any, context)).toEqual({ passed: true, violations: [] });
  });

  it('detects and rejects email addresses in queries', () => {
    const context = createMockContext();
    const query = 'software engineer openings contact jane.doe@example.com';

    const result = assertNoPII(query, context);
    expect(result.passed).toBe(false);
    expect(result.violations.some((v) => v.toLowerCase().includes('email'))).toBe(true);
    expect(() => assertNoPIIOrThrow(query, context)).toThrow(PiiAssertionError);
  });

  it('detects and rejects telephone numbers in queries', () => {
    const context = createMockContext();
    const query = 'developer jobs 555-867-5309 remote';

    const result = assertNoPII(query, context);
    expect(result.passed).toBe(false);
    expect(result.violations.some((v) => v.toLowerCase().includes('phone'))).toBe(true);
  });

  it('detects and rejects current employer name from resume or brief', () => {
    const context = createMockContext();
    const query = 'jobs matching experience at LegacyCorp Technologies';

    const result = assertNoPII(query, context);
    expect(result.passed).toBe(false);
    expect(result.violations.some((v) => v.includes('LegacyCorp Technologies'))).toBe(true);
  });

  it('detects and rejects verbatim private memory phrases', () => {
    const context = createMockContext();
    const query = 'jobs avoiding Confidential project Apollo launch details and private salary grievances';

    const result = assertNoPII(query, context);
    expect(result.passed).toBe(false);
    expect(result.violations.some((v) => v.toLowerCase().includes('memory'))).toBe(true);
  });

  it('detects and rejects candidate full name and name parts', () => {
    const context = createMockContext();

    const query = 'engineering roles suited for Alexander Hamilton';
    const result = assertNoPII(query, context);
    expect(result.passed).toBe(false);
    expect(result.violations.some((v) => v.includes('Alexander Hamilton'))).toBe(true);

    const partQuery = 'openings matching Hamilton background';
    const partResult = assertNoPII(partQuery, context);
    expect(partResult.passed).toBe(false);
    expect(partResult.violations.some((v) => v.includes('Hamilton'))).toBe(true);
  });

  it('safely handles empty queries and null/undefined contexts', () => {
    expect(assertNoPII('', null).passed).toBe(true);
    expect(assertNoPII('Software Engineer Remote', null).passed).toBe(true);

    // If query has email without context, still flags email
    const emailResult = assertNoPII('contact user@test.com', null);
    expect(emailResult.passed).toBe(false);
  });
});
