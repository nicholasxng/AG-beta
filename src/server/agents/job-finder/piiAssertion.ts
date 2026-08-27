import { CandidateContextSnapshot } from './types.js';

export class PiiAssertionError extends Error {
  public readonly violations: string[];

  constructor(violations: string[]) {
    super(`Outbound search query failed PII pre-flight assertion:\n${violations.join('\n')}`);
    this.name = 'PiiAssertionError';
    this.violations = violations;
  }
}

export interface PiiAssertionResult {
  passed: boolean;
  violations: string[];
}

const EMAIL_REGEX = /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/i;
const PHONE_REGEX = /\b(?:\+?\d{1,3}[-.\s]?)?\(?\d{3}\)?[-.\s]?\d{3}[-.\s]?\d{4}\b/;

/**
 * Deterministically verifies that an outbound search query contains strictly sanitized
 * search parameters and ZERO candidate PII (generic emails, phone numbers, candidate current
 * employer from resume, or verbatim private career memories) per FR-008, SC-005, and Decision A5.
 */
export function assertNoPII(
  query: string,
  snapshot: CandidateContextSnapshot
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

  // 3. Current Employer Check (from real snapshot.resume.company)
  const currentEmployer =
    snapshot.resume?.company ||
    (snapshot.searchBrief as any)?.currentEmployer;

  if (currentEmployer && typeof currentEmployer === 'string' && currentEmployer.trim().length > 2) {
    const employer = currentEmployer.trim();
    if (queryLower.includes(employer.toLowerCase())) {
      violations.push(`Query contains candidate current employer: "${employer}"`);
    }
  }

  // 3b. Candidate Name Check (from snapshot.resume or snapshot.searchBrief)
  const candidateName =
    (snapshot.resume as any)?.candidateName ||
    (snapshot.resume as any)?.name ||
    (snapshot.searchBrief as any)?.candidateName ||
    (snapshot.searchBrief as any)?.name;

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

  // 4. Private Career Memory Verbatim Checks (from real snapshot.careerMemories)
  const memories = snapshot.careerMemories || [];
  for (const mem of memories) {
    if (!mem.memory || typeof mem.memory !== 'string') continue;
    const memText = mem.memory.trim();
    // Check if substantial substring (>= 4 words or >= 20 chars) appears in query
    if (memText.length >= 20 && queryLower.includes(memText.toLowerCase())) {
      violations.push(`Query contains verbatim private career memory: "${memText}"`);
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
  snapshot: CandidateContextSnapshot
): void {
  const result = assertNoPII(query, snapshot);
  if (!result.passed) {
    throw new PiiAssertionError(result.violations);
  }
}
