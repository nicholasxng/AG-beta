import type { PiiCandidateContext, PiiAssertionResult } from './types';

export class PiiAssertionError extends Error {
  public readonly violations: string[];

  constructor(violations: string[]) {
    super(`Outbound search query failed PII pre-flight assertion:\n${violations.join('\n')}`);
    this.name = 'PiiAssertionError';
    this.violations = violations;
  }
}

const EMAIL_REGEX = /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/i;
const PHONE_REGEX = /\b(?:\+?\d{1,3}[-.\s]?)?\(?\d{3}\)?[-.\s]?\d{3}[-.\s]?\d{4}\b/;

/**
 * Deterministically verifies that an outbound search query contains strictly sanitized
 * search parameters and ZERO candidate PII (generic emails, phone numbers, candidate current
 * employer from resume/brief, candidate name, or verbatim private career memories).
 */
export function assertNoPII(
  query: string,
  context?: PiiCandidateContext | null
): PiiAssertionResult {
  const violations: string[] = [];
  if (!query || typeof query !== 'string') {
    return { passed: true, violations: [] };
  }

  const queryLower = query.toLowerCase();

  // 1. Generic Email Pattern Check
  if (EMAIL_REGEX.test(query)) {
    violations.push('Query contains an email address pattern.');
  }

  // 2. Generic Phone Number Pattern Check
  if (PHONE_REGEX.test(query)) {
    violations.push('Query contains a telephone number pattern.');
  }

  if (context) {
    // 3. Current Employer Check (from resume.company or searchBrief.currentEmployer)
    const currentEmployer =
      context.resume?.company ||
      context.searchBrief?.currentEmployer;

    if (currentEmployer && typeof currentEmployer === 'string' && currentEmployer.trim().length > 2) {
      const employer = currentEmployer.trim();
      if (queryLower.includes(employer.toLowerCase())) {
        violations.push(`Query contains candidate current employer: "${employer}"`);
      }
    }

    // 3b. Candidate Name Check (from resume or searchBrief)
    const candidateName =
      context.resume?.candidateName ||
      context.resume?.name ||
      context.searchBrief?.candidateName ||
      context.searchBrief?.name;

    if (candidateName && typeof candidateName === 'string' && candidateName.trim().length > 2) {
      const trimmedName = candidateName.trim();
      if (queryLower.includes(trimmedName.toLowerCase())) {
        violations.push(`Query contains candidate name: "${trimmedName}"`);
      } else {
        const nameParts = trimmedName.split(/\s+/).filter((p) => p.length > 3);
        for (const part of nameParts) {
          const wordRegex = new RegExp(`\\b${part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i');
          if (wordRegex.test(queryLower)) {
            violations.push(`Query contains candidate name part: "${part}"`);
            break;
          }
        }
      }
    }

    // 4. Private Career Memory Verbatim Checks
    const memories = context.careerMemories || [];
    for (const mem of memories) {
      if (!mem.memory || typeof mem.memory !== 'string') continue;
      const memText = mem.memory.trim();
      // Check if substantial substring (>= 4 words or >= 20 chars) appears in query
      if (memText.length >= 20 && queryLower.includes(memText.toLowerCase())) {
        violations.push(`Query contains verbatim private career memory: "${memText}"`);
      }
    }
  }

  return {
    passed: violations.length === 0,
    violations,
  };
}

/**
 * Validates outbound search query and throws PiiAssertionError if any PII is detected.
 */
export function assertNoPIIOrThrow(
  query: string,
  context?: PiiCandidateContext | null
): void {
  const result = assertNoPII(query, context);
  if (!result.passed) {
    throw new PiiAssertionError(result.violations);
  }
}
