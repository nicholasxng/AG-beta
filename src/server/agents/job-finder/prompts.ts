import { z } from 'zod';
import { CandidateContextSnapshot, ListingCandidate } from './types';

export const ScoredDimensionZodSchema = z.object({
  score: z.number().min(0).max(20),
  rationale: z.string(),
  evidenceFieldRefs: z.array(z.string()).default([]),
});

export type ScoredDimension = z.infer<typeof ScoredDimensionZodSchema>;

export const CompanyMarketContextZodSchema = z.object({
  category: z.string().optional(),
  fundingContext: z.string().optional(),
  hiringSignal: z.string().optional(),
});

export type CompanyMarketContext = z.infer<typeof CompanyMarketContextZodSchema>;

export const ListingEvaluationZodSchema = z.object({
  listingIndex: z.number(),
  dimensions: z.object({
    roleAlignment: ScoredDimensionZodSchema,
    technicalCompetencies: ScoredDimensionZodSchema,
    locationArrangement: ScoredDimensionZodSchema,
    compensationFit: ScoredDimensionZodSchema,
    culturalFit: ScoredDimensionZodSchema,
  }),
  companyMarketContext: CompanyMarketContextZodSchema.optional(),
  advisorTake: z.array(z.string()).optional(),
});

export type ListingEvaluation = z.infer<typeof ListingEvaluationZodSchema>;

export const BatchedEvaluationResponseZodSchema = z.object({
  evaluations: z.array(ListingEvaluationZodSchema),
});

export type BatchedEvaluationResponse = z.infer<typeof BatchedEvaluationResponseZodSchema>;

/**
 * Builds the structured prompt for batched LLM evaluation across 5 dimensions.
 */
export function buildBatchedScoringPrompt(
  context: CandidateContextSnapshot,
  candidates: ListingCandidate[]
): string {
  const brief = context.searchBrief || {};
  const memories = context.careerMemories || [];
  const resume = context.resume;

  const serializedContext = {
    searchBrief: {
      targetJobs: {
        exampleRoleTitles: (brief.targetJobs?.exampleRoleTitles || []).map((s: any) =>
          typeof s === 'string' ? s : s.text
        ),
        levelFloor: brief.targetJobs?.levelFloor?.value || '',
        exclusions: (brief.targetJobs?.exclusions || []).map((s: any) =>
          typeof s === 'string' ? s : s.text
        ),
      },
      skillsAndTools: {
        wantsToWorkWith: (brief.skillsAndTools?.wantsToWorkWith || []).map((s: any) =>
          typeof s === 'string' ? s : s.text
        ),
        exclusions: (brief.skillsAndTools?.exclusions || []).map((s: any) =>
          typeof s === 'string' ? s : s.text
        ),
      },
      location: {
        mustHave: (brief.location?.mustHave || []).map((s: any) =>
          typeof s === 'string' ? s : s.text
        ),
        wouldLike: (brief.location?.wouldLike || []).map((s: any) =>
          typeof s === 'string' ? s : s.text
        ),
        exclusions: (brief.location?.exclusions || []).map((s: any) =>
          typeof s === 'string' ? s : s.text
        ),
      },
      compensation: {
        minimum: brief.compensation?.minimum?.value || '',
        expected: (brief.compensation?.expected || []).map((s: any) =>
          typeof s === 'string' ? s : s.text
        ),
      },
      fitCalibration: {
        excellent: (brief.fitCalibration?.excellent || []).map((s: any) =>
          typeof s === 'string' ? s : s.text
        ),
        good: (brief.fitCalibration?.good || []).map((s: any) =>
          typeof s === 'string' ? s : s.text
        ),
        borderline: (brief.fitCalibration?.borderline || []).map((s: any) =>
          typeof s === 'string' ? s : s.text
        ),
        notAFit: (brief.fitCalibration?.notAFit || []).map((s: any) =>
          typeof s === 'string' ? s : s.text
        ),
      },
    },
    careerMemories: memories.map((m) => ({
      id: m.id,
      memory: m.memory,
      category: m.category,
      sentiment: m.sentiment,
    })),
    resume: resume
      ? {
          role: resume.role,
          company: resume.company,
          period: resume.period,
          bullets: resume.bullets || [],
        }
      : null,
  };

  const serializedListings = candidates.map((c, idx) => {
    const hasPublishedSalary = Boolean(
      c.publishedSalary &&
        (c.publishedSalary.min !== undefined ||
          c.publishedSalary.max !== undefined ||
          (c.publishedSalary.raw && c.publishedSalary.raw.trim().length > 0))
    );

    return {
      listingIndex: idx,
      title: c.title,
      normalizedTitle: c.normalizedTitle,
      company: c.company,
      level: c.level,
      location: c.location,
      hasPublishedSalary,
      publishedSalary: hasPublishedSalary ? c.publishedSalary : null,
      descriptionSnippet: c.descriptionText ? c.descriptionText.slice(0, 1000) : '',
    };
  });

  return `You are the Atlas Job Evaluation Scoring Engine.
Evaluate each of the following job listings against the candidate's profile context.

### CANDIDATE CONTEXT SNAPSHOT
\`\`\`json
${JSON.stringify(serializedContext, null, 2)}
\`\`\`

### CANDIDATE LISTINGS TO EVALUATE (${candidates.length} total)
\`\`\`json
${JSON.stringify(serializedListings, null, 2)}
\`\`\`

### SCORING INSTRUCTIONS (5 Equal-Weight Dimensions, 0-20 Points Each):
1. **roleAlignment** (0-20): Closeness of fit with target roles and seniority levels.
   - Reference field: \`targetJobs.exampleRoleTitles\` or \`targetJobs.levelFloor\`.
2. **technicalCompetencies** (0-20): Overlap of required vs. demonstrated technical skills.
   - Reference field: \`skillsAndTools.wantsToWorkWith\` or \`resume.bullets\`.
3. **locationArrangement** (0-20): Alignment with remote/hybrid/location preferences.
   - Reference field: \`location.mustHave\` or \`location.wouldLike\`.
4. **compensationFit** (0-20): Alignment with candidate salary minimum and expectations when published.
   - If \`hasPublishedSalary\` is true: Evaluate against \`compensation.minimum\` and cite \`compensation.minimum\`.
   - If \`hasPublishedSalary\` is false (salary omitted by employer): Assign score 0 with empty \`evidenceFieldRefs: []\` (the scoring engine will proportionally drop and renormalize this dimension per A8).
5. **culturalFit** (0-20): Alignment with candidate career trajectory and working styles from career memories.
   - If \`careerMemories\` are present: Evaluate and cite \`careerMemories\`.
   - If \`careerMemories\` are absent/empty: Assign score 0 with empty \`evidenceFieldRefs: []\` (the scoring engine will proportionally drop and renormalize this dimension per A8).

### MARKET INTELLIGENCE & ADVISOR TAKE INSTRUCTIONS:
6. **companyMarketContext** (optional object):
   - \`category\`: Business sector / industry vertical (e.g. "AI Cloud / GPU Compute", "Enterprise Security", "FinTech Infrastructure").
   - \`fundingContext\`: Funding round, valuation, or public/bootstrapped status extracted from listing text or employer knowledge (e.g. "Raised $305M Series B ($3.3B valuation)").
   - \`hiringSignal\`: Key organizational growth indicator (e.g. "Scaling out compute cluster engineering post-round").
7. **advisorTake** (optional array of exactly 3 strings):
   - 3 concise, highly personalized strategic take-aways for the candidate.
   - Compare candidate's career memories / resume directly to this specific company and role.
   - Highlight leverage points, risks, or interview positioning themes.

### RESPONSE FORMAT
Respond ONLY with a valid JSON object matching this schema:
\`\`\`json
{
  "evaluations": [
    {
      "listingIndex": 0,
      "dimensions": {
        "roleAlignment": {
          "score": 18,
          "rationale": "Direct match with target Staff Platform Engineer role.",
          "evidenceFieldRefs": ["targetJobs.exampleRoleTitles"]
        },
        "technicalCompetencies": {
          "score": 19,
          "rationale": "Strong overlap with TypeScript and backend distributed systems.",
          "evidenceFieldRefs": ["skillsAndTools.wantsToWorkWith", "resume.skills"]
        },
        "locationArrangement": {
          "score": 20,
          "rationale": "Remote work arrangement perfectly aligns with candidate preference.",
          "evidenceFieldRefs": ["location.mustHave"]
        },
        "compensationFit": {
          "score": 18,
          "rationale": "Published salary meets candidate floor.",
          "evidenceFieldRefs": ["compensation.minimum"]
        },
        "culturalFit": {
          "score": 17,
          "rationale": "Autonomous culture aligns with career memories.",
          "evidenceFieldRefs": ["careerMemories"]
        }
      },
      "companyMarketContext": {
        "category": "AI Cloud / GPU Compute",
        "fundingContext": "Raised $305M Series B ($3.3B valuation)",
        "hiringSignal": "Scaling out compute cluster engineering post-round"
      },
      "advisorTake": [
        "Your prior track record scaling distributed compute directly matches their post-Series B buildout.",
        "The team's growth pace provides strong scope for technical leadership and architectural autonomy.",
        "Highlight your experience navigating vendor reliability and multi-datacenter latency in early chats."
      ]
    }
  ]
}
\`\`\`
`;
}

// ---------------------------------------------------------------------------
// System 2 Generative Tailoring Engine (US3, US4 / AGY-235, AGY-236)
// ---------------------------------------------------------------------------

import { TailoringPunchlistItemSchema, type SimulationVerdict } from '../../../shared/types';
import type {
  BridgeableGapTypeChoice,
  FunctionalDepthLevel,
  HiringManagerDefensibilityChoice,
} from '../../lib/jev/rubrics';

export const ATS_TRUTH_GUARDRAIL_NOTICE =
  'Each is on the CV only if it is true of your work; where it is, name it on the line that shows it, because a screen searches the exact word.';

export const AtsScreenDiagnosisZodSchema = z.object({
  isVulnerable: z.boolean(),
  missingKeywords: z.array(z.string()).default([]),
  analogousBridges: z.array(z.string()).default([]),
  guidance: z.string().optional(),
});
export type AtsScreenDiagnosisResponse = z.infer<typeof AtsScreenDiagnosisZodSchema>;

export const System2TailoringResponseZodSchema = z.object({
  boardPlacementReason: z.string().min(10),
  atsScreenDiagnosis: AtsScreenDiagnosisZodSchema,
  tailoringPunchlist: z.array(TailoringPunchlistItemSchema).min(2),
});
export type System2TailoringResponse = z.infer<typeof System2TailoringResponseZodSchema>;
export const System2TailoringResponseSchema = System2TailoringResponseZodSchema;

export interface System2TailoringPromptInput {
  jobId: string;
  candidate: ListingCandidate;
  context: CandidateContextSnapshot;
  verdict: SimulationVerdict;
  substantiveScore: number;
  functionalDepthLevel: FunctionalDepthLevel;
  defensibility: HiringManagerDefensibilityChoice;
  gapType: BridgeableGapTypeChoice;
  atsVulnerabilityNoul: number;
}

/**
 * Extracts verified facts from candidate resume and long-term career memories so
 * prompts and tailoring cards cite exclusively real candidate history.
 */
export function extractVerifiedCandidateFacts(context: CandidateContextSnapshot): {
  primaryCompany: string;
  primaryRole: string;
  verifiedBullets: string[];
  verifiedSkills: string[];
} {
  const resumeAny = (context.resume || {}) as Record<string, any>;
  const expFirst = Array.isArray(resumeAny.experience) ? resumeAny.experience[0] : undefined;

  const primaryCompany =
    (typeof resumeAny.company === 'string' && resumeAny.company.trim()) ||
    (typeof expFirst?.company === 'string' && expFirst.company.trim()) ||
    'your prior organization';

  const primaryRole =
    (typeof resumeAny.role === 'string' && resumeAny.role.trim()) ||
    (typeof expFirst?.role === 'string' && expFirst.role.trim()) ||
    context.searchBrief?.targetJobs?.exampleRoleTitles?.[0]?.text ||
    'your current role';

  const resumeBullets: string[] = Array.isArray(resumeAny.bullets)
    ? resumeAny.bullets.filter((b: unknown): b is string => typeof b === 'string' && b.trim().length > 0)
    : [];
  const memoryBullets: string[] = (context.careerMemories || [])
    .map((m) => m.memory)
    .filter((m): m is string => typeof m === 'string' && m.trim().length > 0);

  const verifiedBullets = [...resumeBullets, ...memoryBullets];

  const resumeSkills: string[] = Array.isArray(resumeAny.skills)
    ? resumeAny.skills.filter((s: unknown): s is string => typeof s === 'string' && s.trim().length > 0)
    : [];
  const expSkills: string[] = Array.isArray(resumeAny.experience)
    ? resumeAny.experience.flatMap((e: any) =>
        Array.isArray(e?.skills)
          ? e.skills.filter((s: unknown): s is string => typeof s === 'string' && s.trim().length > 0)
          : [],
      )
    : [];

  return {
    primaryCompany,
    primaryRole,
    verifiedBullets,
    verifiedSkills: Array.from(new Set([...resumeSkills, ...expSkills])),
  };
}

/**
 * Builds the structured prompt for System 2 Generative Tailoring with comprehensive
 * ATS screen diagnosis (missingKeywords, analogousBridges, verbatim truth guardrail).
 */
export function buildSystem2TailoringPrompt(input: System2TailoringPromptInput): string {
  const { primaryCompany, primaryRole, verifiedBullets, verifiedSkills } =
    extractVerifiedCandidateFacts(input.context);

  const payload = {
    job: {
      title: input.candidate.title,
      company: input.candidate.company,
      level: input.candidate.level,
      descriptionSnippet: (input.candidate.descriptionText || '').slice(0, 2000),
    },
    screeningResult: {
      verdict: input.verdict,
      substantiveScore: input.substantiveScore,
      functionalDepthLevel: input.functionalDepthLevel,
      defensibility: input.defensibility,
      gapType: input.gapType,
      atsVulnerabilityNoul: input.atsVulnerabilityNoul,
    },
    verifiedCandidateHistory: {
      primaryRole,
      primaryCompany,
      verifiedBullets,
      verifiedSkills,
    },
  };

  return `You are the Atlas Shift-Left Application Simulator (System 2 Generative Tailoring Engine).
Synthesize an empathetic boardPlacementReason, a comprehensive ATS keyword screen diagnosis, and an actionable tailoring punchlist (>= 2 checkable cards) for this candidate and job.

### STRICT RULES & GUIDELINES:
1. **Tone & Terminology**: Plain English only. NEVER use the word "underwriting" (use "screening" or "vetting").
2. **Empathetic Rationale**: For \`stretch\` roles, \`boardPlacementReason\` MUST empathetically explain why the listing was placed on the board (e.g., "Put on your board because your profile fits, but your current CV does not make a strong case for this role"). For other verdicts, provide a clear, positive explanation connecting their verified experience or search brief to the role.
3. **ATS Keyword Screen Diagnosis (US3)**:
   - **missingKeywords**: Compare the job description requirements against \`verifiedCandidateHistory\`. Identify exact high-priority screening keywords, certifications, tools, methodologies, or domain terms explicitly demanded by the job description that do not appear in \`verifiedCandidateHistory\`. Return ONLY terms directly mentioned in the job description that the candidate lacks. If the candidate already satisfies all required terms, return [].
   - **analogousBridges**: If the candidate has verified equivalent competencies under different domain tooling, systems, or standards, provide an explicit bridge explaining the direct functional translation. Ground both sides strictly in \`verifiedCandidateHistory\` and the job requirements. If no direct analogous translation applies, return [].
   - **isVulnerable**: Set to true if \`atsVulnerabilityNoul\` >= 0.5 OR if there are critical required keywords missing that would cause an initial ATS filter or recruiter keyword search to downrank or reject the candidate.
   - **guidance**: MUST be set to the exact verbatim guardrail notice: "${ATS_TRUTH_GUARDRAIL_NOTICE}"
4. **Tailoring Punchlist (US4)**:
   - Ground every item and \`suggestedContent\` rewrite EXCLUSIVELY in \`verifiedCandidateHistory\`. NEVER invent companies, degrees, metrics, or technologies not present in \`verifiedCandidateHistory\`.
   - Provide at least 2 checkable punchlist items with \`id\`, \`stepNumber\` (1, 2, ...), \`title\`, \`description\`, and \`suggestedContent\`.

### INPUT CONTEXT:
\`\`\`json
${JSON.stringify(payload, null, 2)}
\`\`\`

### REQUIRED RESPONSE FORMAT:
Respond ONLY with a valid JSON object matching:
\`\`\`json
{
  "boardPlacementReason": "Put on your board because...",
  "atsScreenDiagnosis": {
    "isVulnerable": false,
    "missingKeywords": [],
    "analogousBridges": [],
    "guidance": "${ATS_TRUTH_GUARDRAIL_NOTICE}"
  },
  "tailoringPunchlist": [
    {
      "id": "step-1",
      "stepNumber": 1,
      "title": "...",
      "description": "...",
      "suggestedContent": "..."
    },
    {
      "id": "step-2",
      "stepNumber": 2,
      "title": "...",
      "description": "...",
      "suggestedContent": "..."
    }
  ]
}
\`\`\`
`;
}

