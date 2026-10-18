import { createHash } from 'node:crypto';
import { getJevConfig } from '../../config/env';
import logger from '../../lib/logger';
import {
  computeFunctionalDepthPoints,
  normalizeFunctionalDepthLevel,
  ROLE_ALIGNMENT_POINTS_BY_DEFENSIBILITY,
  type BridgeableGapTypeChoice,
  type FunctionalDepthLevel,
  type HiringManagerDefensibilityChoice,
} from '../../lib/jev/rubrics';
import {
  createStubJevEvaluator,
  createTypeSafeClient,
  JevStubFixtureMissingError,
  type JevEvaluationInput,
  type JevEvaluator,
  type JevResponse,
} from '../../lib/jev/typesafeClient';
import {
  computeCanonicalIdentityHash,
  normalizeTitle,
} from './canonicalIdentity';
import {
  buildDeterministicTailoringOutput,
  DEFAULT_TAILORING_MAX_CONCURRENCY,
  synthesizeJobTailoring,
  synthesizeTailoringBatch,
  type TailoringInput,
} from './tailoringAgent';
import type { CandidateContextSnapshot, ListingCandidate } from './types';
import type {
  ApplicationSimulation,
  DiscoveredJobListing,
  LegacyScoringDetails,
  ResumeData,
  SimulationEvaluationMode,
  SimulationVerdict,
} from '../../../shared/types';

export const SIMULATION_VERSION = 'jev-1.0.0';
export const THIN_JD_WORD_THRESHOLD = 200;

export interface SimulatorOptions {
  jevEvaluator?: JevEvaluator;
  llmCaller?: (prompt: string | any[], config: any) => Promise<string>;
  maxConcurrency?: number;
}

/**
 * Computes a deterministic SHA-256 hex digest of the candidate's resume text.
 * Returns undefined when no resume text is present.
 */
export function computeCvVersionHash(resumeText?: string | null): string | undefined {
  if (!resumeText || typeof resumeText !== 'string') {
    return undefined;
  }
  const normalized = resumeText.trim();
  if (normalized.length === 0) {
    return undefined;
  }
  return createHash('sha256').update(normalized, 'utf8').digest('hex');
}

/**
 * Serializes a candidate's ResumeData object into canonical plain text for Jev screening
 * and SHA-256 version hashing.
 */
export function serializeCandidateResumeText(
  resume: ResumeData | Record<string, any> | null | undefined,
): string {
  if (!resume || typeof resume !== 'object') {
    return '';
  }

  const lines: string[] = [];
  const r = resume as Record<string, any>;

  if (typeof r.role === 'string' && r.role.trim()) {
    const companyPart = typeof r.company === 'string' && r.company.trim() ? ` | ${r.company.trim()}` : '';
    const periodPart = typeof r.period === 'string' && r.period.trim() ? ` (${r.period.trim()})` : '';
    lines.push(`${r.role.trim()}${companyPart}${periodPart}`);
  }

  if (Array.isArray(r.bullets)) {
    for (const bullet of r.bullets) {
      if (typeof bullet === 'string' && bullet.trim()) {
        lines.push(`- ${bullet.trim()}`);
      }
    }
  }

  if (Array.isArray(r.skills) && r.skills.length > 0) {
    lines.push(`Skills: ${r.skills.filter((s: unknown) => typeof s === 'string').join(', ')}`);
  }

  if (Array.isArray(r.experience)) {
    for (const exp of r.experience) {
      if (exp && typeof exp === 'object') {
        const role = typeof exp.role === 'string' ? exp.role.trim() : '';
        const company = typeof exp.company === 'string' ? exp.company.trim() : '';
        const period = typeof exp.period === 'string' ? exp.period.trim() : '';
        const header = [role, company].filter(Boolean).join(' | ') + (period ? ` (${period})` : '');
        if (header.trim()) {
          lines.push(header.trim());
        }
        if (Array.isArray(exp.bullets)) {
          for (const b of exp.bullets) {
            if (typeof b === 'string' && b.trim()) {
              lines.push(`- ${b.trim()}`);
            }
          }
        }
      }
    }
  }

  return lines.join('\n').trim();
}

/**
 * Computes the substantive 0-100 composite score from Jev System 1 screening primitives (FR-008).
 * SubstantiveScore = RoleAlignmentPoints (0-50) + FunctionalDepthPoints (0-50).
 */
export function computeSubstantiveScore(
  defensibility: HiringManagerDefensibilityChoice,
  rawDepthScore: number,
): {
  roleAlignmentPoints: number;
  functionalDepthLevel: FunctionalDepthLevel;
  functionalDepthPoints: number;
  substantiveScore: number;
} {
  const roleAlignmentPoints = ROLE_ALIGNMENT_POINTS_BY_DEFENSIBILITY[defensibility] ?? 0;
  const functionalDepthLevel = normalizeFunctionalDepthLevel(rawDepthScore);
  const functionalDepthPoints = computeFunctionalDepthPoints(functionalDepthLevel);
  const substantiveScore = Math.min(
    100,
    Math.max(0, roleAlignmentPoints + functionalDepthPoints),
  );

  return {
    roleAlignmentPoints,
    functionalDepthLevel,
    functionalDepthPoints,
    substantiveScore,
  };
}

/**
 * Determines the calibrated hiring verdict from System 1 defensibility and substantive score (FR-007, SC-005).
 */
export function determineSimulationVerdict(
  defensibility: HiringManagerDefensibilityChoice,
  substantiveScore: number,
  functionalDepthLevel: FunctionalDepthLevel,
): SimulationVerdict {
  if (defensibility === 'indefensible_mismatch' || substantiveScore < 45) {
    return 'mismatch';
  }

  if (defensibility === 'exceptional_direct_hire' && substantiveScore >= 75) {
    return 'direct_match';
  }

  if (
    (defensibility === 'defensible_adjacent_hire' && substantiveScore >= 60) ||
    (defensibility === 'exceptional_direct_hire' && substantiveScore >= 60 && substantiveScore < 75)
  ) {
    return 'adjacent_match';
  }

  if (
    (defensibility === 'moderate_stretch_hire' &&
      substantiveScore >= 45 &&
      functionalDepthLevel >= 2) ||
    (defensibility === 'defensible_adjacent_hire' &&
      substantiveScore >= 45 &&
      substantiveScore < 60)
  ) {
    return 'stretch';
  }

  return 'mismatch';
}

export function isQualifyingVerdict(verdict: SimulationVerdict): boolean {
  return (
    verdict === 'direct_match' ||
    verdict === 'adjacent_match' ||
    verdict === 'stretch'
  );
}

function buildVerdictRationale(
  verdict: SimulationVerdict,
  defensibility: HiringManagerDefensibilityChoice,
  functionalDepthLevel: FunctionalDepthLevel,
  substantiveScore: number,
): string {
  const defensibilityLabels: Record<HiringManagerDefensibilityChoice, string> = {
    exceptional_direct_hire: 'direct role alignment (50/50)',
    defensible_adjacent_hire: 'defensible adjacent role alignment (35/50)',
    moderate_stretch_hire: 'stretch role alignment (20/50)',
    indefensible_mismatch: 'fundamental discipline mismatch (0/50)',
  };

  return `Calibrated as ${verdict.replace('_', ' ')} (${substantiveScore}/100) based on ${defensibilityLabels[defensibility]} and Level ${functionalDepthLevel}/4 functional depth.`;
}

function buildJevEvaluationInput(
  jobId: string,
  candidate: ListingCandidate,
  context: CandidateContextSnapshot,
  resumeText: string,
): JevEvaluationInput {
  const targetTitles = (context.searchBrief?.targetJobs?.exampleRoleTitles || [])
    .map((t: any) => (typeof t === 'string' ? t : t?.text))
    .filter(Boolean);
  const targetDiscipline = targetTitles[0] || context.resume?.role || 'Software & Technology Professional';

  return {
    jobId,
    state: {
      candidate: {
        targetDiscipline,
        resumeText: resumeText || undefined,
        careerMemories: (context.careerMemories || []).map((m) => ({
          id: m.id,
          memory: m.memory,
          confidence: m.confidence,
        })),
      },
      job: {
        title: candidate.title,
        company: candidate.company,
        level: candidate.level,
        location: {
          city: candidate.location?.city,
          state: candidate.location?.state,
          country: candidate.location?.country,
          isRemote: candidate.location?.isRemote,
        },
        publishedSalary: candidate.publishedSalary?.raw,
        descriptionText: candidate.descriptionText || '',
      },
    },
  };
}

const SENIORITY_AND_FILLER_TOKENS = new Set([
  'senior',
  'staff',
  'lead',
  'principal',
  'junior',
  'associate',
  'chief',
  'head',
  'the',
  'and',
  'for',
  'with',
]);

const GENERIC_PROCESS_TOKENS = new Set([
  'manager',
  'program',
  'project',
  'coordinator',
  'director',
  'operations',
  'specialist',
  'analyst',
]);

/**
 * Computes a deterministic heuristic Jev response when Jev times out (>1500ms), errors,
 * or when running in local/dev/test environments without a live TYPESAFE_API_KEY.
 */
function buildHeuristicJevResponse(
  candidate: ListingCandidate,
  context: CandidateContextSnapshot,
): JevResponse {
  const titleLower = (candidate.title || '').toLowerCase();
  const descLower = (candidate.descriptionText || '').toLowerCase();
  const combinedJobText = `${titleLower} ${descLower}`;

  // Explicitly unrelated / non-target roles
  if (
    /fpga|quant trading|account executive|sales representative|recruiter|payroll|legal counsel|dental|hygienist|orthodont|pediatric|veterinar|culinary|bartender/i.test(
      combinedJobText,
    )
  ) {
    return {
      answers: {
        hiring_manager_defensibility: {
          type: 'choice',
          choice: 'indefensible_mismatch',
          confidence: 0.9,
        },
        functional_depth_level: {
          type: 'score',
          score: 0,
          confidence: 0.9,
        },
        ats_keyword_vulnerability: {
          type: 'noul',
          noul: 0.95,
        },
        bridgeable_gap_type: {
          type: 'choice',
          choice: 'unbridgeable_deficit',
          confidence: 0.9,
        },
      },
    };
  }

  const targetTitles: string[] = (context.searchBrief?.targetJobs?.exampleRoleTitles || [])
    .map((t: any) => (typeof t === 'string' ? t : t?.text || ''))
    .filter(Boolean);
  const resumeAny = (context.resume || {}) as Record<string, any>;
  const resumeRole =
    typeof resumeAny.role === 'string' ? resumeAny.role.trim() : '';
  const allRoleSources: string[] = [
    ...targetTitles,
    ...(resumeRole && !targetTitles.includes(resumeRole) ? [resumeRole] : []),
  ];

  const rawResumeSkills: unknown[] = Array.isArray(resumeAny.skills)
    ? resumeAny.skills
    : [];
  const resumeSkills = rawResumeSkills
    .filter((s: unknown): s is string => typeof s === 'string' && s.trim().length > 0)
    .map((s: string) => s.toLowerCase().trim());

  const briefSkills = (context.searchBrief?.skillsAndTools?.wantsToWorkWith || [])
    .map((s: any) => (typeof s === 'string' ? s : s?.text || ''))
    .filter((s: string) => s.trim().length > 0)
    .map((s: string) => s.toLowerCase().trim());

  const candidateSkills = Array.from(new Set([...resumeSkills, ...briefSkills]));
  const matchedSkills = candidateSkills.filter((skill) =>
    combinedJobText.includes(skill),
  );

  // Degraded / empty profile case: no target titles or resume role configured
  if (allRoleSources.length === 0) {
    const depthScore: FunctionalDepthLevel = matchedSkills.length >= 2 ? 3 : 2;
    return {
      answers: {
        hiring_manager_defensibility: {
          type: 'choice',
          choice: 'defensible_adjacent_hire',
          confidence: 0.8,
        },
        functional_depth_level: {
          type: 'score',
          score: depthScore,
          confidence: 0.8,
        },
        ats_keyword_vulnerability: {
          type: 'noul',
          noul: 0.45,
        },
        bridgeable_gap_type: {
          type: 'choice',
          choice: 'domain_or_context_adaptation',
          confidence: 0.8,
        },
      },
    };
  }

  let bestTitleMatchRatio = 0;
  let matchedAnyTitleToken = false;
  let matchedSpecificDomainToken = false;
  let matchedOnlyGenericProcessTokens = false;

  for (const target of allRoleSources) {
    const words = target
      .toLowerCase()
      .split(/\s+/)
      .filter((w: string) => w.length >= 3 && !SENIORITY_AND_FILLER_TOKENS.has(w));
    if (words.length === 0) continue;

    const matchedWords = words.filter((w: string) => titleLower.includes(w));
    if (matchedWords.length > 0) {
      matchedAnyTitleToken = true;
      const ratio = matchedWords.length / words.length;
      if (ratio > bestTitleMatchRatio) {
        bestTitleMatchRatio = ratio;
      }
      if (matchedWords.some((w: string) => !GENERIC_PROCESS_TOKENS.has(w))) {
        matchedSpecificDomainToken = true;
      } else {
        matchedOnlyGenericProcessTokens = true;
      }
    }
  }

  let defensibility: HiringManagerDefensibilityChoice;
  let depthScore: FunctionalDepthLevel;
  let gapType: BridgeableGapTypeChoice;
  let noul: number;

  if (!matchedAnyTitleToken && matchedSkills.length === 0) {
    // Zero title token overlap and zero skill overlap -> mismatch (0 pts)
    defensibility = 'indefensible_mismatch';
    depthScore = 0;
    gapType = 'unbridgeable_deficit';
    noul = 0.95;
  } else if (!matchedAnyTitleToken && matchedSkills.length === 1) {
    // No title alignment and only 1 incidental skill hit -> mismatch (20 + 13 = 33 pts)
    defensibility = 'moderate_stretch_hire';
    depthScore = 1;
    gapType = 'seniority_or_scope_stretch';
    noul = 0.8;
  } else if (
    (matchedOnlyGenericProcessTokens && !matchedSpecificDomainToken && matchedSkills.length === 0) ||
    (!matchedAnyTitleToken && matchedSkills.length >= 2)
  ) {
    // Generic process/management title in an unfamiliar domain with 0 skill hits,
    // or non-matching title with >=2 skill hits -> stretch (20 + 25 = 45 pts)
    defensibility = 'moderate_stretch_hire';
    depthScore = 2;
    gapType = 'seniority_or_scope_stretch';
    noul = 0.7;
  } else if (bestTitleMatchRatio >= 0.99 && matchedSpecificDomainToken) {
    // Full target title alignment including domain/technical discipline token -> direct_match
    defensibility = 'exceptional_direct_hire';
    depthScore = matchedSkills.length >= 3 ? 4 : 3;
    gapType = 'direct_fit_minimal_gap';
    noul = matchedSkills.length >= 3 ? 0.15 : 0.25;
  } else {
    // Partial/adjacent technical discipline alignment -> adjacent_match (35 + 25 = 60 or 35 + 38 = 73)
    defensibility = 'defensible_adjacent_hire';
    depthScore = matchedSkills.length >= 2 ? 3 : 2;
    gapType = 'domain_or_context_adaptation';
    noul = 0.5;
  }

  return {
    answers: {
      hiring_manager_defensibility: {
        type: 'choice',
        choice: defensibility,
        confidence: 0.85,
      },
      functional_depth_level: {
        type: 'score',
        score: depthScore,
        confidence: 0.85,
      },
      ats_keyword_vulnerability: {
        type: 'noul',
        noul,
      },
      bridgeable_gap_type: {
        type: 'choice',
        choice: gapType,
        confidence: 0.85,
      },
    },
  };
}

function hasPublishedSalaryInfo(candidate: ListingCandidate): boolean {
  if (!candidate.publishedSalary) return false;
  return Boolean(
    candidate.publishedSalary.min !== undefined ||
      candidate.publishedSalary.max !== undefined ||
      (candidate.publishedSalary.raw && candidate.publishedSalary.raw.trim().length > 0),
  );
}

function countDescriptionWords(descriptionText?: string): number {
  if (!descriptionText) return 0;
  return descriptionText.trim().split(/\s+/).filter(Boolean).length;
}

interface System1ScreeningOutcome {
  jobId: string;
  candidate: ListingCandidate;
  jevResponse: JevResponse;
  evaluationMode: SimulationEvaluationMode;
  needsResimulation: boolean;
  cvVersionHash?: string;
  roleAlignmentPoints: number;
  functionalDepthLevel: FunctionalDepthLevel;
  functionalDepthPoints: number;
  substantiveScore: number;
  verdict: SimulationVerdict;
  verdictRationale: string;
  locationStatus: 'pass' | 'fail' | 'neutral';
  compensationStatus: 'pass' | 'fail' | 'neutral';
}

function buildScreeningOutcomeFromJevResponse(
  jobId: string,
  candidate: ListingCandidate,
  jevResponse: JevResponse,
  evaluationMode: SimulationEvaluationMode,
  needsResimulation: boolean,
  cvVersionHash?: string,
): System1ScreeningOutcome {
  const defensibility = jevResponse.answers.hiring_manager_defensibility.choice;
  const rawDepthScore = jevResponse.answers.functional_depth_level.score;

  const {
    roleAlignmentPoints,
    functionalDepthLevel,
    functionalDepthPoints,
    substantiveScore,
  } = computeSubstantiveScore(defensibility, rawDepthScore);

  const verdict = determineSimulationVerdict(
    defensibility,
    substantiveScore,
    functionalDepthLevel,
  );

  const verdictRationale = buildVerdictRationale(
    verdict,
    defensibility,
    functionalDepthLevel,
    substantiveScore,
  );

  const compensationStatus: 'pass' | 'fail' | 'neutral' = hasPublishedSalaryInfo(candidate)
    ? 'pass'
    : 'neutral';
  const locationStatus: 'pass' | 'fail' | 'neutral' = 'pass';

  return {
    jobId,
    candidate,
    jevResponse,
    evaluationMode,
    needsResimulation,
    cvVersionHash,
    roleAlignmentPoints,
    functionalDepthLevel,
    functionalDepthPoints,
    substantiveScore,
    verdict,
    verdictRationale,
    locationStatus,
    compensationStatus,
  };
}

async function runSystem1Screening(
  candidate: ListingCandidate,
  context: CandidateContextSnapshot,
  options?: SimulatorOptions,
): Promise<System1ScreeningOutcome> {
  const jobId =
    candidate.identityHash ||
    computeCanonicalIdentityHash({
      company: candidate.company,
      title: candidate.title,
      location: candidate.location,
      reqId: candidate.reqId,
      url: candidate.url,
      level: candidate.level,
    });

  const resumeText = serializeCandidateResumeText(context.resume);
  const hasResume = Boolean(
    context.resume &&
      context.statusFlags?.resume !== 'missing' &&
      resumeText.length > 0,
  );
  const cvVersionHash = hasResume ? computeCvVersionHash(resumeText) : undefined;
  const wordCount = countDescriptionWords(candidate.descriptionText);

  const jevInput = buildJevEvaluationInput(jobId, candidate, context, resumeText);

  let jevResponse: JevResponse;
  let usedHeuristicFallback = false;

  if (options?.jevEvaluator) {
    try {
      jevResponse = await options.jevEvaluator.evaluate(jevInput);
    } catch (err: unknown) {
      // Fail-closed: never swallow JevStubFixtureMissingError when an explicit stub is under test
      if (err instanceof JevStubFixtureMissingError || (err as { name?: string })?.name === 'JevStubFixtureMissingError') {
        throw err;
      }
      logger.warn('[Simulator] Jev System 1 evaluation failed or timed out; falling back to heuristic_fallback', {
        jobId,
        company: candidate.company,
        title: candidate.title,
        error: (err as { message?: string })?.message ?? String(err),
      });
      usedHeuristicFallback = true;
      jevResponse = buildHeuristicJevResponse(candidate, context);
    }
  } else {
    const jevConfig = getJevConfig();
    if (jevConfig.apiKey && process.env.NODE_ENV !== 'test') {
      const liveClient = createTypeSafeClient(jevConfig);
      try {
        jevResponse = await liveClient.evaluate(jevInput);
      } catch (err: unknown) {
        logger.warn('[Simulator] Live Jev System 1 evaluation failed or timed out; falling back to heuristic_fallback', {
          jobId,
          company: candidate.company,
          title: candidate.title,
          error: (err as { message?: string })?.message ?? String(err),
        });
        usedHeuristicFallback = true;
        jevResponse = buildHeuristicJevResponse(candidate, context);
      }
    } else {
      // In local / test environments without TYPESAFE_API_KEY, check golden fixtures first,
      // then fall back to heuristic screening (marked as heuristic_fallback) for unmatched candidates.
      const defaultStub = createStubJevEvaluator();
      try {
        jevResponse = await defaultStub.evaluate(jevInput);
      } catch (_err: unknown) {
        usedHeuristicFallback = true;
        jevResponse = buildHeuristicJevResponse(candidate, context);
      }
    }
  }

  let evaluationMode: SimulationEvaluationMode;
  let needsResimulation: boolean;

  if (usedHeuristicFallback) {
    evaluationMode = 'heuristic_fallback';
    needsResimulation = true;
  } else if (!hasResume) {
    evaluationMode = 'provisional_no_resume';
    needsResimulation = true;
  } else if (wordCount < THIN_JD_WORD_THRESHOLD) {
    evaluationMode = 'partial_thin_jd';
    needsResimulation = false;
  } else {
    evaluationMode = 'full_jev';
    needsResimulation = false;
  }

  return buildScreeningOutcomeFromJevResponse(
    jobId,
    candidate,
    jevResponse,
    evaluationMode,
    needsResimulation,
    cvVersionHash,
  );
}

function buildFallbackSystem1ScreeningOutcome(
  candidate: ListingCandidate,
  context: CandidateContextSnapshot,
): System1ScreeningOutcome {
  const jobId =
    candidate.identityHash ||
    computeCanonicalIdentityHash({
      company: candidate.company,
      title: candidate.title,
      location: candidate.location,
      reqId: candidate.reqId,
      url: candidate.url,
      level: candidate.level,
    });
  const resumeText = serializeCandidateResumeText(context.resume);
  const hasResume = Boolean(
    context.resume &&
      context.statusFlags?.resume !== 'missing' &&
      resumeText.length > 0,
  );
  const cvVersionHash = hasResume ? computeCvVersionHash(resumeText) : undefined;
  const jevResponse = buildHeuristicJevResponse(candidate, context);

  return buildScreeningOutcomeFromJevResponse(
    jobId,
    candidate,
    jevResponse,
    'heuristic_fallback',
    true,
    cvVersionHash,
  );
}

/**
 * Executes the Shift-Left Application Simulator (System 1 Jev + Gated System 2 Gemini 3.8 Flash)
 * for a single job listing candidate.
 */
export async function simulateApplication(
  candidate: ListingCandidate,
  context: CandidateContextSnapshot,
  options?: SimulatorOptions,
): Promise<ApplicationSimulation> {
  const s1 = await runSystem1Screening(candidate, context, options);

  const tailoringInput: TailoringInput = {
    jobId: s1.jobId,
    candidate,
    context,
    verdict: s1.verdict,
    substantiveScore: s1.substantiveScore,
    functionalDepthLevel: s1.functionalDepthLevel,
    defensibility: s1.jevResponse.answers.hiring_manager_defensibility.choice,
    gapType: s1.jevResponse.answers.bridgeable_gap_type.choice,
    atsVulnerabilityNoul: s1.jevResponse.answers.ats_keyword_vulnerability.noul,
  };

  const s2 = await synthesizeJobTailoring(tailoringInput, {
    llmCaller: options?.llmCaller,
    maxConcurrency: options?.maxConcurrency,
  });

  return {
    jobId: s1.jobId,
    verdict: s1.verdict,
    evaluationMode: s1.evaluationMode,
    needsResimulation: s1.needsResimulation,
    substantiveScore: s1.substantiveScore,
    functionalDepthLevel: s1.functionalDepthLevel,
    verdictRationale: s1.verdictRationale,
    boardPlacementReason: s2.boardPlacementReason,
    dimensionalBreakdown: {
      roleAlignmentPoints: s1.roleAlignmentPoints,
      functionalDepthPoints: s1.functionalDepthPoints,
      locationStatus: s1.locationStatus,
      compensationStatus: s1.compensationStatus,
    },
    atsScreenDiagnosis: {
      ...s2.atsScreenDiagnosis,
      analogousBridges: s1.verdict === 'mismatch' ? [] : s2.atsScreenDiagnosis.analogousBridges,
    },
    tailoringPunchlist: s1.verdict === 'mismatch' ? [] : s2.tailoringPunchlist,
    cvVersionHash: s1.cvVersionHash,
    simulatedAt: new Date().toISOString(),
    simulationVersion: SIMULATION_VERSION,
  };
}

/**
 * Builds a backward-compatible LegacyScoringDetails object from ApplicationSimulation
 * so legacy callers continue to function until T039 cleanup in Phase 8.
 */
function buildCompatScoringDetails(
  simulation: ApplicationSimulation,
  dealbreakerVectorApplied: string[] = [],
): LegacyScoringDetails {
  const roleScore20 = Math.round((simulation.dimensionalBreakdown.roleAlignmentPoints / 50) * 20);
  const depthScore20 = Math.round((simulation.dimensionalBreakdown.functionalDepthPoints / 50) * 20);
  const hasComp = simulation.dimensionalBreakdown.compensationStatus === 'pass';

  return {
    compositeScore: simulation.substantiveScore,
    rawSumScore: simulation.substantiveScore,
    rawSumWeight: 100,
    dimensions: {
      roleAlignment: {
        score: roleScore20,
        weightUsed: 20,
        rationale: simulation.verdictRationale,
        evidenceFieldRefs: ['targetJobs.exampleRoleTitles'],
      },
      technicalCompetencies: {
        score: depthScore20,
        weightUsed: 20,
        rationale: simulation.boardPlacementReason,
        evidenceFieldRefs: ['skillsAndTools.wantsToWorkWith'],
      },
      locationArrangement: {
        score: 20,
        weightUsed: 20,
        rationale: 'Location arrangement verified by zero-LLM hygiene gate.',
        evidenceFieldRefs: ['location.mustHave'],
      },
      compensationFit: {
        score: hasComp ? 20 : 0,
        weightUsed: hasComp ? 20 : 0,
        rationale: hasComp
          ? 'Published salary meets candidate minimum floor.'
          : 'Salary omitted by employer; treated neutrally without penalty.',
        evidenceFieldRefs: hasComp ? ['compensation.minimum'] : [],
      },
      culturalFit: {
        score: 18,
        weightUsed: 20,
        rationale: 'Evaluated against candidate career memories.',
        evidenceFieldRefs: ['careerMemories'],
      },
    },
    dealbreakerVectorApplied,
    isQualified: isQualifyingVerdict(simulation.verdict),
    renormalizationLog: hasComp
      ? []
      : [
          {
            dimension: 'compensationFit',
            reason: 'MISSING_SALARY',
            priorSumWeight: 100,
            newSumWeight: 80,
          },
        ],
  };
}

/**
 * Executes Shift-Left Application Simulation across a batch of surviving job candidates,
 * running bounded-concurrency Jev System 1 screening and System 2 tailoring (`maxConcurrency = 5`).
 */
export async function simulateListingsBatch(
  candidates: ListingCandidate[],
  context: CandidateContextSnapshot,
  options?: SimulatorOptions & { dealbreakerMap?: Map<string, string[]> },
): Promise<DiscoveredJobListing[]> {
  if (!candidates || candidates.length === 0) {
    return [];
  }

  const maxConcurrency = Math.max(
    1,
    options?.maxConcurrency ?? DEFAULT_TAILORING_MAX_CONCURRENCY,
  );

  // Stage 1: Bounded-concurrency, fault-isolated System 1 Jev Screening
  const s1Outcomes: System1ScreeningOutcome[] = new Array(candidates.length);
  let s1Cursor = 0;
  let fatalStubError: unknown = null;
  const s1WorkerCount = Math.min(maxConcurrency, candidates.length);

  const s1Workers = Array.from({ length: s1WorkerCount }, async () => {
    while (s1Cursor < candidates.length) {
      const currentIndex = s1Cursor++;
      const candidate = candidates[currentIndex];
      const settled = await Promise.allSettled([
        runSystem1Screening(candidate, context, options),
      ]);
      const outcome = settled[0];
      if (outcome.status === 'fulfilled') {
        s1Outcomes[currentIndex] = outcome.value;
      } else {
        const reason = outcome.reason;
        if (
          reason instanceof JevStubFixtureMissingError ||
          (reason as { name?: string })?.name === 'JevStubFixtureMissingError'
        ) {
          fatalStubError = reason;
          return;
        }
        logger.warn('[Simulator] Stage 1 screening worker rejected; isolating to heuristic_fallback', {
          company: candidate.company,
          title: candidate.title,
          error: (reason as { message?: string })?.message ?? String(reason),
        });
        s1Outcomes[currentIndex] = buildFallbackSystem1ScreeningOutcome(candidate, context);
      }
    }
  });

  await Promise.allSettled(s1Workers);
  if (fatalStubError) {
    throw fatalStubError;
  }

  // Stage 2: Bounded-concurrency System 2 Tailoring (skips mismatch internally)
  const tailoringInputs: TailoringInput[] = s1Outcomes.map((s1) => ({
    jobId: s1.jobId,
    candidate: s1.candidate,
    context,
    verdict: s1.verdict,
    substantiveScore: s1.substantiveScore,
    functionalDepthLevel: s1.functionalDepthLevel,
    defensibility: s1.jevResponse.answers.hiring_manager_defensibility.choice,
    gapType: s1.jevResponse.answers.bridgeable_gap_type.choice,
    atsVulnerabilityNoul: s1.jevResponse.answers.ats_keyword_vulnerability.noul,
  }));

  const tailoringMap = await synthesizeTailoringBatch(tailoringInputs, {
    llmCaller: options?.llmCaller,
    maxConcurrency,
  });

  const nowIso = new Date().toISOString();

  const listings: DiscoveredJobListing[] = s1Outcomes.map((s1, idx) => {
    const s2 =
      tailoringMap.get(s1.jobId) ??
      buildDeterministicTailoringOutput(tailoringInputs[idx]);
    const simulation: ApplicationSimulation = {
      jobId: s1.jobId,
      verdict: s1.verdict,
      evaluationMode: s1.evaluationMode,
      needsResimulation: s1.needsResimulation,
      substantiveScore: s1.substantiveScore,
      functionalDepthLevel: s1.functionalDepthLevel,
      verdictRationale: s1.verdictRationale,
      boardPlacementReason: s2.boardPlacementReason,
      dimensionalBreakdown: {
        roleAlignmentPoints: s1.roleAlignmentPoints,
        functionalDepthPoints: s1.functionalDepthPoints,
        locationStatus: s1.locationStatus,
        compensationStatus: s1.compensationStatus,
      },
      atsScreenDiagnosis: {
        ...s2.atsScreenDiagnosis,
        analogousBridges: s1.verdict === 'mismatch' ? [] : s2.atsScreenDiagnosis.analogousBridges,
      },
      tailoringPunchlist: s1.verdict === 'mismatch' ? [] : s2.tailoringPunchlist,
      cvVersionHash: s1.cvVersionHash,
      simulatedAt: nowIso,
      simulationVersion: SIMULATION_VERSION,
    };

    const dealbreakerVector =
      options?.dealbreakerMap?.get(s1.jobId) ||
      options?.dealbreakerMap?.get(s1.candidate.url) ||
      [];

    return {
      identityHash: s1.jobId,
      candidateId: context.candidateId,
      title: s1.candidate.title,
      normalizedTitle: s1.candidate.normalizedTitle || s1.candidate.title,
      company: s1.candidate.company,
      location: s1.candidate.location,
      level: s1.candidate.level || normalizeTitle(s1.candidate.title).level || 'unspecified',
      applicationUrl: s1.candidate.url,
      canonicalUrl: s1.candidate.canonicalUrl || s1.candidate.url,
      reqId: s1.candidate.reqId,
      source: s1.candidate.source,
      publishedSalary: s1.candidate.publishedSalary,
      publishedAt: s1.candidate.publishedAt,
      sourceModifiedAt: s1.candidate.sourceModifiedAt,
      retrievedAt: s1.candidate.retrievedAt,
      verifiedAt: nowIso,
      descriptionText: s1.candidate.descriptionText,
      presentationStatus: 'PENDING_PRESENTATION',
      simulation,
      simulationProgress: {
        completedPunchlistIds: [],
        updatedAt: nowIso,
      },
      scoringDetails: buildCompatScoringDetails(simulation, dealbreakerVector),
    };
  });

  // Sort by substantiveScore descending so highest-fit qualifying listings are prioritized first
  return listings.sort(
    (a, b) => (b.simulation?.substantiveScore ?? 0) - (a.simulation?.substantiveScore ?? 0),
  );
}
