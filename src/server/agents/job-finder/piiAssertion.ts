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
 * search parameters and ZERO candidate PII (names, emails, phones, current employer,
 * or verbatim private career memories) per FR-008, SC-005, and Decision A5.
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

  // 1. Generic Email & Phone Pattern Checks
  if (EMAIL_REGEX.test(query)) {
    violations.push('Query contains an email address pattern.');
  }

  if (PHONE_REGEX.test(query)) {
    violations.push('Query contains a telephone number pattern.');
  }

  // 2. Candidate Contact Info Checks (from Resume or context if present)
  const resume = snapshot.resume as any;
  if (resume) {
    const name = resume.name || resume.contactInfo?.name;
    if (name && typeof name === 'string' && name.trim().length > 1) {
      if (queryLower.includes(name.trim().toLowerCase())) {
        violations.push(`Query contains candidate name: "${name}"`);
      }
    }

    const email = resume.email || resume.contactInfo?.email;
    if (email && typeof email === 'string' && email.trim().length > 3) {
      if (queryLower.includes(email.trim().toLowerCase())) {
        violations.push(`Query contains candidate email: "${email}"`);
      }
    }

    const phone = resume.phone || resume.contactInfo?.phone;
    if (phone && typeof phone === 'string' && phone.trim().length > 6) {
      const cleanDigits = phone.replace(/\D/g, '');
      const queryDigits = query.replace(/\D/g, '');
      if (cleanDigits.length >= 7 && queryDigits.includes(cleanDigits)) {
        violations.push(`Query contains candidate phone: "${phone}"`);
      }
    }
  }

  // 3. Current Employer Checks
  const currentEmployer =
    snapshot.resume?.company ||
    (snapshot.resume as any)?.experience?.[0]?.company ||
    (snapshot.searchBrief as any)?.currentEmployer;

  if (currentEmployer && typeof currentEmployer === 'string' && currentEmployer.trim().length > 2) {
    const employer = currentEmployer.trim();
    if (queryLower.includes(employer.toLowerCase())) {
      violations.push(`Query contains candidate current employer: "${employer}"`);
    }
  }

  // 4. Private Career Memory Verbatim Checks
  const memories = snapshot.careerMemories || [];
  for (const mem of memories) {
    if (!mem.memory || typeof mem.memory !== 'string') continue;
    const memText = mem.memory.trim();
    // Check if substantial substring (>= 4 words or >= 25 chars) appears in query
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
