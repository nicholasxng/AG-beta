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

  it('PiiAssertionError initializes correctly', () => {
    // Tests: PiiAssertionError initialization branch
    const err = new PiiAssertionError(['Violation A', 'Violation B']);
    expect(err.name).toBe('PiiAssertionError');
    expect(err.violations).toEqual(['Violation A', 'Violation B']);
    expect(err.message).toContain('Outbound search query failed PII pre-flight assertion:\nViolation A\nViolation B');
  });

  it('bypasses checks for short employer names', () => {
    // Tests: currentEmployer length <= 2 branch
    const context = createMockContext();
    context.resume!.company = 'A ';
    context.searchBrief!.currentEmployer = ' A';
    const query = 'jobs at A';

    const result = assertNoPII(query, context);
    expect(result.passed).toBe(true);
  });

  it('bypasses checks for short candidate names', () => {
    // Tests: candidateName length <= 2 branch
    const context = createMockContext();
    context.resume!.name = 'Al';
    context.searchBrief!.candidateName = 'Al';
    const query = 'engineering roles suited for Al';

    const result = assertNoPII(query, context);
    expect(result.passed).toBe(true);
  });

  it('bypasses checks for short career memory phrases', () => {
    // Tests: memText.length < 20 branch
    const context = createMockContext();
    context.careerMemories = [
      {
        memory: 'short memory phrase', // length 19
      },
    ];
    const query = 'short memory phrase';

    const result = assertNoPII(query, context);
    expect(result.passed).toBe(true);
  });

  it('ignores career memories without a valid string memory property', () => {
    // Tests: !mem.memory || typeof mem.memory !== "string" branch
    const context = createMockContext();
    context.careerMemories = [
      {
        notMemory: 'something else',
      },
      {
        memory: 12345, // Not a string
      } as any,
    ];
    const query = '12345 something else';

    const result = assertNoPII(query, context);
    expect(result.passed).toBe(true);
  });
});
