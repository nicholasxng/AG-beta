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

  it('detects current employer from searchBrief when resume.company is undefined', () => {
    // Tests: searchBrief.currentEmployer fallback branch when context.resume.company is absent
    const context: PiiCandidateContext = {
      searchBrief: {
        currentEmployer: 'Acme Security Corp',
      },
    };
    const query = 'engineering roles at Acme Security Corp';

    const result = assertNoPII(query, context);
    expect(result.passed).toBe(false);
    expect(result.violations.some((v) => v.includes('Acme Security Corp'))).toBe(true);
  });

  it('detects candidate name from resume.candidateName when resume.name is absent', () => {
    // Tests: resume.candidateName branch when resume.name is absent
    const context: PiiCandidateContext = {
      resume: {
        candidateName: 'Eleanor Vance',
      },
    };
    const query = 'roles for Eleanor Vance';

    const result = assertNoPII(query, context);
    expect(result.passed).toBe(false);
    expect(result.violations.some((v) => v.includes('Eleanor Vance'))).toBe(true);
  });

  it('detects candidate name from searchBrief.candidateName when resume is absent', () => {
    // Tests: searchBrief.candidateName fallback branch when resume is absent
    const context: PiiCandidateContext = {
      searchBrief: {
        candidateName: 'Benjamin Franklin',
      },
    };
    const query = 'roles for Benjamin Franklin';

    const result = assertNoPII(query, context);
    expect(result.passed).toBe(false);
    expect(result.violations.some((v) => v.includes('Benjamin Franklin'))).toBe(true);
  });

  it('detects candidate name from searchBrief.name when other name fields are absent', () => {
    // Tests: searchBrief.name fallback branch when other candidate name fields are absent
    const context: PiiCandidateContext = {
      searchBrief: {
        name: 'Charlotte Bronte',
      },
    };
    const query = 'roles for Charlotte Bronte';

    const result = assertNoPII(query, context);
    expect(result.passed).toBe(false);
    expect(result.violations.some((v) => v.includes('Charlotte Bronte'))).toBe(true);
  });

  it('passes query when query contains no candidate name or candidate name parts', () => {
    // Tests: candidate name parts loop with zero matches branch
    const context: PiiCandidateContext = {
      resume: {
        name: 'Leonardo DaVinci',
      },
    };
    const query = 'Software Engineer Remote TypeScript';

    const result = assertNoPII(query, context);
    expect(result.passed).toBe(true);
    expect(result.violations).toHaveLength(0);
  });

  it('handles context without careerMemories property without throwing', () => {
    // Tests: context.careerMemories || [] fallback branch
    const context: PiiCandidateContext = {
      searchBrief: {
        candidateName: 'Samwise Gamgee',
      },
    };
    const query = 'Senior Staff Engineer Remote';

    const result = assertNoPII(query, context);
    expect(result.passed).toBe(true);
  });

  it('ignores long career memories that do not appear in the query', () => {
    // Tests: memText.length >= 20 but query does not include memory branch
    const context: PiiCandidateContext = {
      careerMemories: [
        {
          memory: 'Confidential project Apollo launch details and private salary grievances',
        },
      ],
    };
    const query = 'Principal Systems Engineer Distributed Architecture';

    const result = assertNoPII(query, context);
    expect(result.passed).toBe(true);
  });

  it('ignores career memory objects with empty memory string', () => {
    // Tests: !mem.memory branch with empty string
    const context: PiiCandidateContext = {
      careerMemories: [
        {
          memory: '',
        },
      ],
    };
    const query = 'Engineering Leader Frontend';

    const result = assertNoPII(query, context);
    expect(result.passed).toBe(true);
  });
});
