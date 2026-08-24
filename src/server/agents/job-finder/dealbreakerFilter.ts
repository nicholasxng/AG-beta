import { CandidateContextSnapshot, ListingCandidate } from './types.js';

export interface DealbreakerEvaluationResult {
  isViolated: boolean;
  violations: string[];
  dealbreakerVectorApplied: string[];
}

/**
 * Parses compensation string/number into numeric yearly floor (e.g. "$180,000" -> 180000, "$150k" -> 150000).
 */
function parseSalaryFloor(rawFloor?: string): number | null {
  if (!rawFloor || typeof rawFloor !== 'string') return null;
  const clean = rawFloor.trim().toLowerCase();
  if (!clean) return null;

  // Match e.g. 180k
  const kMatch = clean.match(/(\d+(?:\.\d+)?)\s*k/);
  if (kMatch) {
    return parseFloat(kMatch[1]) * 1000;
  }

  const numMatch = clean.match(/\$?([\d,]+)/);
  if (numMatch) {
    const parsed = parseInt(numMatch[1].replace(/,/g, ''), 10);
    return isNaN(parsed) ? null : parsed;
  }

  return null;
}

/**
 * Deterministically evaluates a prospective job listing candidate against candidate
 * search brief exclusions and high-confidence negative career memories with ZERO LLM cost.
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
    if (rule === 'onsite' && !candidate.location.isRemote && candidate.location.arrangement === 'onsite') {
      violations.push('Listing requires onsite presence violating candidate location exclusion: Onsite');
    } else if (candidate.location.city && candidate.location.city.toLowerCase().includes(rule)) {
      violations.push(`Location "${candidate.location.city}" violates location exclusion: ${excl.text}`);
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

  // 4. Compensation Floor Scalar
  const minFloorRaw = searchBrief?.compensation?.minimum?.value;
  const minFloor = parseSalaryFloor(minFloorRaw);
  if (minFloor !== null) {
    dealbreakerVectorApplied.push(`compensation.minimum: $${minFloor}`);
    if (candidate.publishedSalary?.max && candidate.publishedSalary.max < minFloor) {
      violations.push(
        `Published max salary ($${candidate.publishedSalary.max}) is below required minimum ($${minFloor})`
      );
    }
  }

  // 5. Skills & Tools Exclusions
  const skillExclusions = searchBrief?.skillsAndTools?.exclusions || [];
  for (const excl of skillExclusions) {
    if (!excl.text) continue;
    const rule = excl.text.trim();
    dealbreakerVectorApplied.push(`skillsAndTools.exclusions: ${rule}`);
    const regex = new RegExp(`\\b${rule}\\b`, 'i');
    if (regex.test(titleLower) || regex.test(descLower)) {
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
        .replace(/will not work on|refuses to work at|no|avoid|never/gi, '')
        .split(/[,/]|and|or|\s+/)
        .map((s) => s.trim())
        .filter((s) => s.length > 3);

      for (const kw of keywords) {
        const regex = new RegExp(`\\b${kw}\\b`, 'i');
        if (regex.test(titleLower) || regex.test(descLower) || regex.test(companyLower)) {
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
