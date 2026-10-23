/**
 * Universal TypeSafe AI Jev System 1 Screening Rubrics
 *
 * Implements the 4 universal, domain-agnostic screening rubrics per
 * specs/AGY-231-shift-left-application-simulator/contracts/jev-rubrics.contract.md:
 *   1. hiring_manager_defensibility (choice)
 *   2. functional_depth_level (score 0-4)
 *   3. ats_keyword_vulnerability (noul 0.0-1.0)
 *   4. bridgeable_gap_type (choice)
 */

export type HiringManagerDefensibilityChoice =
  | 'exceptional_direct_hire'
  | 'defensible_adjacent_hire'
  | 'moderate_stretch_hire'
  | 'indefensible_mismatch';

export type BridgeableGapTypeChoice =
  | 'direct_fit_minimal_gap'
  | 'terminology_or_tooling_only'
  | 'domain_or_context_adaptation'
  | 'seniority_or_scope_stretch'
  | 'unbridgeable_deficit';

export type FunctionalDepthLevel = 0 | 1 | 2 | 3 | 4;

export interface JevChoiceQuestion<TCriteria extends Record<string, string> = Record<string, string>> {
  type: 'choice';
  instructions: string;
  criteria: TCriteria;
}

export interface JevScoreQuestion {
  type: 'score';
  instructions: string;
  criteria: readonly string[];
}

export interface JevNoulQuestion {
  type: 'noul';
  instructions: string;
}

export type JevQuestion = JevChoiceQuestion | JevScoreQuestion | JevNoulQuestion;

export const HIRING_MANAGER_DEFENSIBILITY_RUBRIC = {
  type: 'choice' as const,
  instructions:
    'Evaluate candidate fit for this specific job posting. How defensible would hiring this candidate be to the hiring manager and committee for THIS specific role?',
  criteria: {
    exceptional_direct_hire:
      'Direct match: The candidate background, functional discipline, and seniority directly satisfy the primary responsibilities and core qualifications of this specific job posting.',
    defensible_adjacent_hire:
      'Defensible adjacent hire: The candidate has strong transferable skills, relevant domain capabilities, or equivalent operational depth in an adjacent area, making them a viable, defensible candidate with manageable onboarding or domain adaptation.',
    moderate_stretch_hire:
      'Moderate stretch: The candidate has some relevant foundational skills, but possesses significant gaps in seniority, core competencies, or required domain track record for this specific role.',
    indefensible_mismatch:
      'Indefensible mismatch: The candidate background fundamentally does not match the functional discipline, profession, or core requirements of this role.',
  },
} satisfies JevChoiceQuestion<Record<HiringManagerDefensibilityChoice, string>>;

export const FUNCTIONAL_DEPTH_LEVEL_RUBRIC = {
  type: 'score' as const,
  instructions:
    'Rate the candidate functional competency depth and mastery against the core responsibilities and professional requirements specified in this job posting. Score based on verified track record, ownership, and scope demonstrated in their experience bullets, ignoring self-proclaimed skill keyword lists. When torn between two levels, pick the lower.',
  criteria: [
    'Level 0: None / Unrelated. The candidate shows no demonstrated track record or capability in the primary functional competencies required by this role.',
    'Level 1: Foundational / Task-Level. The candidate has basic exposure, junior experience, or task-oriented execution under close direction in the required competencies, but lacks independent end-to-end ownership.',
    'Level 2: Fully Independent Practitioner. The candidate demonstrates solid, independent competence executing core day-to-day responsibilities of this role with standard complexity and minimal supervision.',
    'Level 3: Senior / Advanced Lead. The candidate demonstrates advanced mastery, complex problem-solving, high-impact outcomes, and cross-functional leadership or mentorship in the competencies required by this role.',
    'Level 4: Expert / Strategic Leader. The candidate demonstrates top-tier mastery, organizational impact, strategic direction, or deep specialized authority in the domain of this role.',
  ] as const,
} satisfies JevScoreQuestion;

export const ATS_KEYWORD_VULNERABILITY_RUBRIC = {
  type: 'noul' as const,
  instructions:
    'Will standard applicant tracking systems (ATS) or initial recruiter keyword screens likely downrank or filter out this candidate for this role due to missing explicit title matches, exact industry jargon, or specific credential/tool keywords mentioned in the job description?',
} satisfies JevNoulQuestion;

export const BRIDGEABLE_GAP_TYPE_RUBRIC = {
  type: 'choice' as const,
  instructions:
    'What is the primary nature of the gap between the candidate background and this specific job requirements?',
  criteria: {
    direct_fit_minimal_gap:
      'Background and terminology align directly; candidate meets or exceeds core expectations.',
    terminology_or_tooling_only:
      'Core functional competence and execution depth transfer cleanly; gap is purely specific internal tools, software packages, or domain-specific terminology.',
    domain_or_context_adaptation:
      'Core professional skills transfer directly, but candidate must adapt to a new industry vertical, business model, or operating environment.',
    seniority_or_scope_stretch:
      'Relevant functional domain, but the role requires significantly larger scope, team size, budget, or strategic authority than candidate has previously owned.',
    unbridgeable_deficit:
      'Fundamental mismatch in core discipline, required licenses/accreditations, or basic functional capability.',
  },
} satisfies JevChoiceQuestion<Record<BridgeableGapTypeChoice, string>>;

export const UNIVERSAL_JEV_SCREENING_RUBRICS = {
  hiring_manager_defensibility: HIRING_MANAGER_DEFENSIBILITY_RUBRIC,
  functional_depth_level: FUNCTIONAL_DEPTH_LEVEL_RUBRIC,
  ats_keyword_vulnerability: ATS_KEYWORD_VULNERABILITY_RUBRIC,
  bridgeable_gap_type: BRIDGEABLE_GAP_TYPE_RUBRIC,
} as const;

export type UniversalJevScreeningQuestions = typeof UNIVERSAL_JEV_SCREENING_RUBRICS;

/**
 * Role Alignment Defensibility points mapping (max 50 pts) per FR-008.
 */
export const ROLE_ALIGNMENT_POINTS_BY_DEFENSIBILITY: Record<HiringManagerDefensibilityChoice, number> = {
  exceptional_direct_hire: 50,
  defensible_adjacent_hire: 35,
  moderate_stretch_hire: 20,
  indefensible_mismatch: 0,
};

/**
 * Normalizes a Jev functional_depth_level score (0.0-4.0) to a discrete level (0-4).
 */
export function normalizeFunctionalDepthLevel(rawScore: number): FunctionalDepthLevel {
  const clamped = Math.max(0, Math.min(4, Math.round(rawScore)));
  return clamped as FunctionalDepthLevel;
}

/**
 * Computes Functional Competency Depth points (max 50 pts) per FR-008:
 * round((level / 4.0) * 50) -> Level 0 = 0, Level 1 = 13, Level 2 = 25, Level 3 = 38, Level 4 = 50.
 */
export function computeFunctionalDepthPoints(level: FunctionalDepthLevel | number): number {
  const discreteLevel = normalizeFunctionalDepthLevel(level);
  return Math.round((discreteLevel / 4.0) * 50);
}
