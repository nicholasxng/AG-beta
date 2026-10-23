import { CandidateContextSnapshot, ListingCandidate } from './types';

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

export const HOURS_PER_WORK_YEAR = 2080;
export const MONTHS_PER_YEAR = 12;
export const MIN_PLAUSIBLE_ANNUAL_COMPENSATION = 15_000;

/**
 * Converts a salary figure in a given period ('year' | 'month' | 'hour') into an annualized amount.
 */
export function annualizeCompensation(
  amount: number,
  period: 'year' | 'month' | 'hour' = 'year'
): number {
  if (period === 'hour') return amount * HOURS_PER_WORK_YEAR;
  if (period === 'month') return amount * MONTHS_PER_YEAR;
  return amount;
}

/**
 * Parses a candidate's minimum compensation string or number (e.g. "$180,000", "$180k", "$90/hr", 180000)
 * into a numeric annual compensation floor.
 * Rejects non-compensation numeric phrases (e.g. "2 years experience", "10% bonus") and implausible annual floors (< $15,000).
 */
export function parseMinimumCompensationFloor(raw: unknown): number | null {
  if (typeof raw === 'number') {
    if (Number.isFinite(raw) && raw >= MIN_PLAUSIBLE_ANNUAL_COMPENSATION) {
      return raw;
    }
    return null;
  }
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;

  // Match candidate numbers along with optional leading currency and trailing k / rate period / unit
  const tokenRegex =
    /(?:(\$|usd|eur|gbp|cad|aud|nzd)\s*)?(\d[\d,]*(?:\.\d+)?)\s*(k)?(?:\s*(?:\/\s*(hr|hour|yr|year|mo|month|annum)|per\s+(hour|hr|year|yr|month|mo|annum)|\b(hourly|annually|annual|monthly|years?|yrs?|months?|weeks?|days?|%|percent)\b))?/gi;

  let match: RegExpExecArray | null;
  while ((match = tokenRegex.exec(trimmed)) !== null) {
    const [, , numStr, kSuffix, slashUnit, perUnit, wordUnit] = match;
    const rawUnit = (slashUnit || perUnit || wordUnit || '').toLowerCase();

    // Skip numbers that quantify non-compensation units (e.g., "2 years experience", "15% equity")
    if (
      rawUnit === 'year' ||
      rawUnit === 'years' ||
      rawUnit === 'yr' ||
      rawUnit === 'yrs' ||
      rawUnit === 'month' ||
      rawUnit === 'months' ||
      rawUnit === 'week' ||
      rawUnit === 'weeks' ||
      rawUnit === 'day' ||
      rawUnit === 'days' ||
      rawUnit === '%' ||
      rawUnit === 'percent'
    ) {
      // Only treat 'year'/'yr'/'month'/'mo' as a salary period when preceded by '/' or 'per '
      const isExplicitRate = Boolean(slashUnit || perUnit);
      if (!isExplicitRate) {
        continue;
      }
    }

    const baseNum = parseFloat(numStr.replace(/,/g, ''));
    if (isNaN(baseNum) || baseNum <= 0) continue;

    const scaledNum = kSuffix?.toLowerCase() === 'k' ? baseNum * 1000 : baseNum;

    let period: 'year' | 'month' | 'hour' = 'year';
    if (rawUnit === 'hr' || rawUnit === 'hour' || rawUnit === 'hourly') {
      period = 'hour';
    } else if (rawUnit === 'mo' || rawUnit === 'month' || rawUnit === 'monthly') {
      period = 'month';
    }

    const annualized = annualizeCompensation(scaledNum, period);
    if (annualized >= MIN_PLAUSIBLE_ANNUAL_COMPENSATION) {
      return annualized;
    }
  }

  return null;
}

/**
 * Deterministically evaluates a prospective job listing candidate against candidate
 * search brief exclusions, logistical dealbreakers (location, work arrangement, minimum compensation
 * floor, company blacklists), and high-confidence negative career memories
 * with ZERO LLM cost.
 * Note: Unlisted salary is treated as a neutral indicator (never binary rejected).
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

  // 1. Company Exclusions (Company Blacklists)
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

  // 3. Location & Work Arrangement Dealbreakers (Typed SearchBriefSchema v2)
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

  // 4. Minimum Compensation Floor Dealbreaker (unlisted salary remains neutral)
  const rawMinComp = searchBrief?.compensation?.minimum?.value;
  const minCompFloor = parseMinimumCompensationFloor(rawMinComp);
  if (minCompFloor !== null) {
    dealbreakerVectorApplied.push(`compensation.minimum: ${rawMinComp}`);
    if (candidate.publishedSalary) {
      const period = candidate.publishedSalary.period || 'year';
      const salaryCeiling = candidate.publishedSalary.max ?? candidate.publishedSalary.min;
      if (typeof salaryCeiling === 'number' && salaryCeiling > 0) {
        const annualizedCeiling = annualizeCompensation(salaryCeiling, period);
        if (annualizedCeiling < minCompFloor) {
          violations.push(
            `Listing maximum published compensation (${candidate.publishedSalary.raw || salaryCeiling}) is below candidate minimum compensation floor (${rawMinComp})`
          );
        }
      }
    }
  }

  // 5. Skills & Tools Exclusions
  const skillExclusions = searchBrief?.skillsAndTools?.exclusions || [];
  for (const excl of skillExclusions) {
    if (!excl.text) continue;
    const rule = excl.text.trim();
    dealbreakerVectorApplied.push(`skillsAndTools.exclusions: ${rule}`);
    if (matchesWordOrTerm(titleLower, rule) || matchesWordOrTerm(descLower, rule)) {
      violations.push(`Listing contains excluded skill/technology: ${rule}`);
    }
  }

  // 6. Fit Calibration Not A Fit Signals
  const notAFitSignals = searchBrief?.fitCalibration?.notAFit || [];
  for (const naf of notAFitSignals) {
    if (!naf.text) continue;
    const rule = naf.text.trim();
    dealbreakerVectorApplied.push(`fitCalibration.notAFit: ${rule}`);
    if (descLower.includes(rule.toLowerCase()) || titleLower.includes(rule.toLowerCase())) {
      violations.push(`Listing violates fit calibration criteria: ${rule}`);
    }
  }

  // 7. Mem0 Negative Dealbreaker Memories (Decision A8)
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

