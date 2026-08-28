import { CandidateContextSnapshot, ListingCandidate } from './types.js';

export interface DealbreakerEvaluationResult {
  isViolated: boolean;
  violations: string[];
  dealbreakerVectorApplied: string[];
}

/**
 * Safely escapes characters that have special meaning in regular expressions.
 */
export function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Checks if a search term matches as a discrete word or token within text,
 * properly supporting terms that begin or end with punctuation/symbols (e.g. "C++", ".NET", "C#").
 */
export function matchesWordOrTerm(text: string, term: string): boolean {
  if (!text || !term) return false;
  const trimmed = term.trim();
  if (!trimmed) return false;

  const escaped = escapeRegExp(trimmed);
  // Match if term is bounded by start/end of string, whitespace, or standard punctuation
  const pattern = `(?:^|[\\s,.;:!?/()[\\]{}<>"'\\-])${escaped}(?=[\\s,.;:!?/()[\\]{}<>"'\\-]|$)`;
  try {
    return new RegExp(pattern, 'i').test(text);
  } catch {
    return text.toLowerCase().includes(trimmed.toLowerCase());
  }
}

export const MEMORY_STOPWORDS = new Set([
  'want', 'wants', 'work', 'worked', 'working', 'teams', 'team', 'company',
  'companies', 'role', 'roles', 'like', 'likes', 'with', 'from', 'have',
  'that', 'this', 'will', 'must', 'need', 'needs', 'prefer', 'prefers',
  'would', 'could', 'should', 'about', 'more', 'less', 'than', 'very',
  'much', 'only', 'also', 'into', 'over', 'such', 'some', 'good', 'well',
]);

/**
 * Deterministically evaluates a prospective job listing candidate against candidate
 * search brief exclusions and high-confidence negative career memories with ZERO LLM cost.
 * Note: Salary is a soft signal evaluated in scoringEngine (compensationFit), not a hard dealbreaker.
 */
export function evaluateDealbreakers(
  candidate: ListingCandidate,
  snapshot: CandidateContextSnapshot
): DealbreakerEvaluationResult {
  const violations: string[] = [];
  const dealbreakerVectorApplied: string[] = [];

  const searchBrief = snapshot.searchBrief;
  const companyLower = candidate.company.trim().toLowerCase();
  const titleLower = candidate.title.trim().toLowerCase();
  const descLower = (candidate.descriptionText || '').toLowerCase();

  // 1. Company Exclusions
  const companyExclusions = searchBrief?.targetCompanies?.exclusions || [];
  for (const excl of companyExclusions) {
    if (!excl.text) continue;
    const rule = excl.text.trim();
    dealbreakerVectorApplied.push(`targetCompanies.exclusions: ${rule}`);
    if (companyLower.includes(rule.toLowerCase())) {
      violations.push(`Company "${candidate.company}" violates exclusion rule: ${rule}`);
    }
  }

  // 2. Role / Title Exclusions
  const jobExclusions = searchBrief?.targetJobs?.exclusions || [];
  for (const excl of jobExclusions) {
    if (!excl.text) continue;
    const rule = excl.text.trim();
    dealbreakerVectorApplied.push(`targetJobs.exclusions: ${rule}`);
    if (titleLower.includes(rule.toLowerCase())) {
      violations.push(`Title "${candidate.title}" violates exclusion rule: ${rule}`);
    }
  }

  // 3. Location & Arrangement Dealbreakers
  const locExclusions = searchBrief?.location?.exclusions || [];
  for (const excl of locExclusions) {
    if (!excl.text) continue;
    const rule = excl.text.trim().toLowerCase();
    dealbreakerVectorApplied.push(`location.exclusions: ${excl.text}`);
    const candidateCity = (candidate.location.city || '').trim().toLowerCase();
    const candidateFullLoc = [candidate.location.city, candidate.location.state, candidate.location.country]
      .filter(Boolean)
      .join(', ')
      .toLowerCase();

    if (
      (rule === 'onsite' || rule === 'in-office requirement') &&
      !candidate.location.isRemote &&
      (candidate.location.arrangement === 'onsite' || candidate.location.arrangement === 'hybrid')
    ) {
      violations.push('Listing requires onsite presence violating candidate location exclusion: Onsite');
    } else if (
      (candidateCity && (candidateCity.includes(rule) || rule.includes(candidateCity))) ||
      (candidateFullLoc && (candidateFullLoc.includes(rule) || rule.includes(candidateFullLoc)))
    ) {
      violations.push(`Location "${candidate.location.city || candidateFullLoc}" violates location exclusion: ${excl.text}`);
    }
  }


  // If candidate strictly requires Remote and listing is Onsite
  const locMustHaves = searchBrief?.location?.mustHave || [];
  const remoteOnly =
    locMustHaves.length > 0 &&
    locMustHaves.every((m) => m.text && m.text.toLowerCase().includes('remote'));

  if (remoteOnly) {
    dealbreakerVectorApplied.push('location.mustHave: Remote only');
    if (!candidate.location.isRemote && candidate.location.arrangement === 'onsite') {
      violations.push('Listing is onsite but candidate requires 100% remote work');
    }
  }

  // 4. Skills & Tools Exclusions
  const skillExclusions = searchBrief?.skillsAndTools?.exclusions || [];
  for (const excl of skillExclusions) {
    if (!excl.text) continue;
    const rule = excl.text.trim();
    dealbreakerVectorApplied.push(`skillsAndTools.exclusions: ${rule}`);
    if (matchesWordOrTerm(titleLower, rule) || matchesWordOrTerm(descLower, rule)) {
      violations.push(`Listing contains excluded skill/technology: ${rule}`);
    }
  }

  // 5. Fit Calibration Not A Fit Signals
  const notAFitSignals = searchBrief?.fitCalibration?.notAFit || [];
  for (const naf of notAFitSignals) {
    if (!naf.text) continue;
    const rule = naf.text.trim();
    dealbreakerVectorApplied.push(`fitCalibration.notAFit: ${rule}`);
    if (descLower.includes(rule.toLowerCase()) || titleLower.includes(rule.toLowerCase())) {
      violations.push(`Listing violates fit calibration criteria: ${rule}`);
    }
  }

  // 6. Mem0 Negative Dealbreaker Memories (Decision A8)
  const memories = snapshot.careerMemories || [];
  for (const mem of memories) {
    if (
      mem.category === 'Dealbreaker' &&
      mem.sentiment === 'negative' &&
      (mem.confidence === undefined || mem.confidence >= 0.7)
    ) {
      dealbreakerVectorApplied.push(`memory.dealbreaker: ${mem.memory}`);
      const memText = mem.memory.toLowerCase();

      // Extract subject keywords (e.g. "cryptocurrency", "web3", "gambling", "crypto", "blockchain")
      const keywords = memText
        .replace(/will not work on|refuses to work at|do not want|no|avoid|never/gi, '')
        .split(/[,/]|and|or|\s+/)
        .map((s) => s.trim())
        .filter((s) => s.length > 2 && !MEMORY_STOPWORDS.has(s.toLowerCase()));

      for (const kw of keywords) {
        if (
          matchesWordOrTerm(titleLower, kw) ||
          matchesWordOrTerm(descLower, kw) ||
          matchesWordOrTerm(companyLower, kw)
        ) {
          violations.push(
            `Listing matches negative career memory dealbreaker "${mem.memory}" (matched keyword: ${kw})`
          );
          break;
        }
      }
    }
  }

  return {
    isViolated: violations.length > 0,
    violations,
    dealbreakerVectorApplied,
  };
}
