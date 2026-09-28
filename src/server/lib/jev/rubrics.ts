/**
 * Universal Role-Agnostic Job Underwriting Rubrics for TypeSafe AI Jev (System 1).
 *
 * Evaluates candidate-to-requisition fit across ANY profession (clinical, trades,
 * creative, financial, engineering, executive) without role-specific hardcoding.
 */

export const UNIVERSAL_JOB_UNDERWRITING_QUESTIONS = {
  hiring_manager_defensibility: {
    type: 'choice',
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
        'Indefensible mismatch: The candidate background fundamentally does not match the functional discipline, profession, or core requirements of this role (e.g. mismatched career field, severe lack of required qualifications, or completely unrelated function).',
    },
  },

  transferable_competency_depth: {
    type: 'score',
    instructions:
      'Rate the candidate functional competency depth and mastery against the core responsibilities and professional requirements specified in this job posting. Score based on verified track record, ownership, and scope demonstrated in their experience bullets, ignoring self-proclaimed skill keyword lists.',
    criteria: [
      'Level 0: None / Unrelated. The candidate shows no demonstrated track record or capability in the primary functional competencies required by this role.',
      'Level 1: Foundational / Task-Level. The candidate has basic exposure, junior experience, or task-oriented execution under close direction in the required competencies, but lacks independent end-to-end ownership.',
      'Level 2: Fully Independent Practitioner. The candidate demonstrates solid, independent competence executing core day-to-day responsibilities of this role with standard complexity and minimal supervision.',
      'Level 3: Senior / Advanced Lead. The candidate demonstrates advanced mastery, complex problem-solving, high-impact outcomes, and cross-functional leadership or mentorship in the competencies required by this role.',
      'Level 4: Expert / Strategic Leader. The candidate demonstrates top-tier mastery, organizational impact, strategic direction, or deep specialized authority in the domain of this role.',
    ],
  },

  ats_keyword_vulnerability: {
    type: 'noul',
    instructions:
      'Will standard applicant tracking systems (ATS) or initial recruiter keyword screens likely downrank or filter out this candidate for this role due to missing explicit title matches, exact industry jargon, or specific credential/tool keywords mentioned in the job description?',
  },

  bridgeable_gap_type: {
    type: 'choice',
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
  },

  cultural_alignment: {
    type: 'score',
    instructions:
      'Based on the candidate career memories, working style preferences, and values, rate their cultural and environmental alignment with this company and role. (If memories are empty, default to Level 2).',
    criteria: [
      'Level 0: Active misalignment (contradicts candidate stated preferences or working style).',
      'Level 1: Minor friction or potential cultural mismatch.',
      'Level 2: Neutral / Standard alignment with typical professional expectations.',
      'Level 3: Strong positive alignment with candidate preferred operating style.',
      'Level 4: Exceptional alignment with candidate articulated career trajectory and values.',
    ],
  },
} as const;
