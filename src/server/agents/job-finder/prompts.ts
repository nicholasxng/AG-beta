import { z } from 'zod';
import type { CandidateContextSnapshot, ListingCandidate } from './types';

// ---------------------------------------------------------------------------
// Job-finder prompts
//
// The batched LLM scoring prompt, its 5-dimension schemas, and the optional
// advisorTake / companyMarketContext prose were deleted with ADR 009. Job
// scoring is Jev's (`src/server/lib/jev`, `simulator.ts`); what remains here is
// the System 2 tailoring / ATS-diagnosis prompt surface.
// ---------------------------------------------------------------------------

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

