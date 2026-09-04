import {
  assertNoPII,
  assertNoPIIOrThrow,
  PiiAssertionError,
} from '../../lib/search/piiGuard';
import type { PiiCandidateContext, PiiAssertionResult } from '../../lib/search/types';
import type { CandidateMarketContext } from './types';

export class PhemePiiAssertionError extends PiiAssertionError {
  constructor(violations: string[]) {
    super(violations);
    this.name = 'PhemePiiAssertionError';
  }
}

export type PhemeQueryContext =
  | (Partial<CandidateMarketContext> & {
      candidateName?: string;
      careerMemories?: Array<{ memory?: string }>;
    })
  | PiiCandidateContext
  | null
  | undefined;

/**
 * Normalizes Pheme candidate context into standard PiiCandidateContext
 */
function normalizeToPiiContext(context?: PhemeQueryContext): PiiCandidateContext | undefined {
  if (!context) return undefined;

  const currentEmployer =
    ('currentEmployer' in context && context.currentEmployer) ||
    ('searchBrief' in context && context.searchBrief?.currentEmployer) ||
    ('resume' in context && context.resume?.company);

  const candidateName =
    ('candidateName' in context && context.candidateName) ||
    ('searchBrief' in context && (context.searchBrief?.candidateName || context.searchBrief?.name)) ||
    ('resume' in context && (context.resume?.candidateName || context.resume?.name));

  const careerMemories =
    ('careerMemories' in context && context.careerMemories) || [];

  return {
    resume: {
      company: currentEmployer || undefined,
      candidateName: candidateName || undefined,
    },
    searchBrief: {
      currentEmployer: currentEmployer || undefined,
      candidateName: candidateName || undefined,
    },
    careerMemories: careerMemories || [],
  };
}

/**
 * Deterministically checks that an outbound Pheme query contains 0 candidate PII
 * (emails, phone numbers, candidate current employer, candidate name, verbatim career memories).
 */
export function assertPhemeQueryNoPII(
  query: string,
  context?: PhemeQueryContext
): PiiAssertionResult {
  const piiContext = normalizeToPiiContext(context);
  return assertNoPII(query, piiContext);
}

/**
 * Asserts outbound search query has zero PII, throwing PhemePiiAssertionError on violation.
 */
export function assertPhemeQueryNoPIIOrThrow(
  query: string,
  context?: PhemeQueryContext
): void {
  const result = assertPhemeQueryNoPII(query, context);
  if (!result.passed) {
    throw new PhemePiiAssertionError(result.violations);
  }
}
