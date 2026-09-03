import {
  assertNoPII as sharedAssertNoPII,
  assertNoPIIOrThrow as sharedAssertNoPIIOrThrow,
  PiiAssertionError,
  type PiiAssertionResult,
} from '../../lib/search';
import type { CandidateContextSnapshot } from './types';

export { PiiAssertionError, type PiiAssertionResult };

/**
 * Deterministically verifies that an outbound search query contains strictly sanitized
 * search parameters and ZERO candidate PII (generic emails, phone numbers, candidate current
 * employer from resume, or verbatim private career memories) per FR-008, SC-005, and Decision A5.
 *
 * Delegates to the canonical search PII guard in src/server/lib/search.
 */
export function assertNoPII(
  query: string,
  snapshot: CandidateContextSnapshot
): PiiAssertionResult {
  return sharedAssertNoPII(query, snapshot);
}

/**
 * Validates outbound search query and throws PiiAssertionError if any PII is detected.
 *
 * Delegates to the canonical search PII guard in src/server/lib/search.
 */
export function assertNoPIIOrThrow(
  query: string,
  snapshot: CandidateContextSnapshot
): void {
  sharedAssertNoPIIOrThrow(query, snapshot);
}
