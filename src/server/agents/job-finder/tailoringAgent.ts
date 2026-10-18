import { z } from 'zod';
import { callLLM } from '../../lib/llm';
import logger from '../../lib/logger';
import {
  TailoringPunchlistItemSchema,
  type ApplicationSimulation,
  type SimulationVerdict,
  type TailoringPunchlistItem,
} from '../../../shared/types';
import type {
  BridgeableGapTypeChoice,
  FunctionalDepthLevel,
  HiringManagerDefensibilityChoice,
} from '../../lib/jev/rubrics';
import type { CandidateContextSnapshot, ListingCandidate } from './types';

export const DEFAULT_TAILORING_MAX_CONCURRENCY = 5;
export const SYSTEM2_PRIMARY_MODEL = 'gemini-3.8-flash';
export const SYSTEM2_FALLBACK_MODEL = 'gemini-3.7-flash';

export const ATS_TRUTH_GUARDRAIL_NOTICE =
  'Each is on the CV only if it is true of your work; where it is, name it on the line that shows it, because a screen searches the exact word.';

export interface TailoringInput {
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

export interface TailoringOutput {
  jobId: string;
  boardPlacementReason: string;
  atsScreenDiagnosis: ApplicationSimulation['atsScreenDiagnosis'];
  tailoringPunchlist: TailoringPunchlistItem[];
  skippedSystem2: boolean;
}

export interface TailoringAgentOptions {
  maxConcurrency?: number;
  llmCaller?: (prompt: string | any[], config: any) => Promise<string>;
  primaryModel?: string;
  fallbackModel?: string;
}

export const System2TailoringResponseSchema = z.object({
  boardPlacementReason: z.string().min(10),
  atsScreenDiagnosis: z.object({
    isVulnerable: z.boolean(),
    missingKeywords: z.array(z.string()).default([]),
    analogousBridges: z.array(z.string()).optional(),
    guidance: z.string().optional(),
  }),
  tailoringPunchlist: z.array(TailoringPunchlistItemSchema).min(2),
});

/**
 * Builds an empathetic, plain-English boardPlacementReason from System 1 screening signals.
 */
export function buildDeterministicBoardPlacementReason(
  input: Pick<
    TailoringInput,
    'verdict' | 'defensibility' | 'gapType' | 'functionalDepthLevel' | 'candidate'
  >,
): string {
  const { verdict, gapType, candidate } = input;
  const roleLabel = `${candidate.title} at ${candidate.company}`;

  if (verdict === 'mismatch') {
    return `Placed in Mismatch for transparency because ${roleLabel} requires a core functional discipline or specialized track record outside your current target profile.`;
  }

  if (verdict === 'stretch') {
    return 'Put on your board because your profile fits, but your current CV does not make a strong case for this role.';
  }

  if (verdict === 'adjacent_match') {
    if (gapType === 'terminology_or_tooling_only') {
      return 'Put on your board because your core execution depth transfers directly, though your CV currently uses different tooling or domain terminology than this posting.';
    }
    return 'Put on your board because your transferable capabilities and seniority align well with this team, with a bridgeable domain adaptation.';
  }

  return `Put on your board because your verified track record and functional depth directly match the core responsibilities for ${roleLabel}.`;
}

/**
 * Extracts verified facts from the candidate's resume and career memories so fallback
 * punchlist items cite exclusively real candidate history (zero hallucinated companies/metrics).
 */
function extractVerifiedCandidateFacts(context: CandidateContextSnapshot): {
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

  const briefSkills = (context.searchBrief?.skillsAndTools?.wantsToWorkWith || [])
    .map((s: any) => (typeof s === 'string' ? s : s?.text))
    .filter((s): s is string => typeof s === 'string' && s.trim().length > 0);
  const resumeSkills = Array.isArray(resumeAny.skills)
    ? resumeAny.skills.filter((s: unknown): s is string => typeof s === 'string' && s.trim().length > 0)
    : [];

  return {
    primaryCompany,
    primaryRole,
    verifiedBullets,
    verifiedSkills: Array.from(new Set([...briefSkills, ...resumeSkills])),
  };
}

/**
 * Deterministic fallback punchlist grounded strictly in verified candidate context.
 */
export function buildDeterministicPunchlist(
  input: TailoringInput,
): TailoringPunchlistItem[] {
  if (input.verdict === 'mismatch') {
    return [];
  }

  const { primaryCompany, primaryRole, verifiedBullets, verifiedSkills } =
    extractVerifiedCandidateFacts(input.context);

  const firstFact =
    verifiedBullets[0] ||
    `Delivered core ${primaryRole} initiatives at ${primaryCompany}.`;
  const secondFact =
    verifiedBullets[1] ||
    (verifiedSkills.length > 0
      ? `Applied ${verifiedSkills.slice(0, 3).join(', ')} in production environments at ${primaryCompany}.`
      : `Led cross-functional execution as ${primaryRole} at ${primaryCompany}.`);

  return [
    {
      id: `${input.jobId}-punch-1`,
      stepNumber: 1,
      title: `Align top CV headline and summary with ${input.candidate.title}`,
      description: `Anchor your opening summary in your verified work as ${primaryRole} at ${primaryCompany} so the initial screen connects your track record to ${input.candidate.company}.`,
      suggestedContent: `${primaryRole} (${primaryCompany}) — ${firstFact}`,
    },
    {
      id: `${input.jobId}-punch-2`,
      stepNumber: 2,
      title: `Surface verified impact from ${primaryCompany} using exact role terminology`,
      description: `Lead your experience section with your concrete outcome from ${primaryCompany} so both automated keyword screens and the hiring manager see direct evidence.`,
      suggestedContent: secondFact,
    },
  ];
}

function extractMissingKeywordsHeuristic(
  candidate: ListingCandidate,
  context: CandidateContextSnapshot,
): string[] {
  const { verifiedBullets, verifiedSkills, primaryRole, primaryCompany } =
    extractVerifiedCandidateFacts(context);
  const candidateCorpus = [
    primaryRole,
    primaryCompany,
    ...verifiedBullets,
    ...verifiedSkills,
  ]
    .join(' ')
    .toLowerCase();

  const stopWords = new Set([
    'with', 'that', 'this', 'from', 'your', 'have', 'will', 'work', 'team',
    'role', 'years', 'experience', 'looking', 'seeking', 'hiring', 'about',
    'senior', 'staff', 'lead', 'principal', 'manager', 'engineer', 'across',
    'build', 'building', 'strong', 'deep', 'expertise', 'using', 'into',
  ]);

  const tokens = (candidate.descriptionText || '')
    .match(/\b[A-Z][A-Za-z0-9+#.-]{2,}(?:\s+[A-Z][A-Za-z0-9+#.-]{2,})?\b/g) || [];

  const missing: string[] = [];
  for (const raw of tokens) {
    const cleaned = raw.trim();
    const lower = cleaned.toLowerCase();
    if (
      cleaned.length >= 3 &&
      !stopWords.has(lower) &&
      lower !== candidate.company.toLowerCase() &&
      !candidateCorpus.includes(lower) &&
      !missing.includes(cleaned)
    ) {
      missing.push(cleaned);
    }
    if (missing.length >= 4) break;
  }
  return missing;
}

function buildSystem2Prompt(input: TailoringInput): string {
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

  return `You are the Atlas Shift-Left Application Simulator (System 2 Tailoring Engine).
Synthesize an empathetic boardPlacementReason, ATS keyword screen diagnosis, and an actionable tailoring punchlist (>= 2 items) for this candidate and job.

### STRICT RULES
1. Plain English only. NEVER use the word "underwriting" (use "screening" or "vetting").
2. For \`stretch\` roles, \`boardPlacementReason\` MUST empathetically explain why it was placed on the board (e.g., "Put on your board because your profile fits, but your current CV does not make a strong case for this role").
3. Ground every \`tailoringPunchlist\` item and \`suggestedContent\` rewrite EXCLUSIVELY in \`verifiedCandidateHistory\`. Never invent companies, degrees, or metrics not present in \`verifiedCandidateHistory\`.
4. Include at least 2 \`tailoringPunchlist\` items with \`id\`, \`stepNumber\` (1, 2, ...), \`title\`, \`description\`, and \`suggestedContent\`.
5. Set \`atsScreenDiagnosis.guidance\` to the exact string: "${ATS_TRUTH_GUARDRAIL_NOTICE}"

### INPUT CONTEXT
\`\`\`json
${JSON.stringify(payload, null, 2)}
\`\`\`

Respond ONLY with valid JSON matching:
{
  "boardPlacementReason": "...",
  "atsScreenDiagnosis": {
    "isVulnerable": true,
    "missingKeywords": ["..."],
    "analogousBridges": ["..."],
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
}`;
}

/**
 * Synthesizes System 2 tailoring for a single job listing.
 * Roles with verdict === 'mismatch' bypass System 2 completely.
 */
export async function synthesizeJobTailoring(
  input: TailoringInput,
  options?: TailoringAgentOptions,
): Promise<TailoringOutput> {
  const isVulnerableByNoul = input.atsVulnerabilityNoul >= 0.5;

  // Mismatch roles skip System 2 completely (FR-011, FR-014)
  if (input.verdict === 'mismatch') {
    return {
      jobId: input.jobId,
      boardPlacementReason: buildDeterministicBoardPlacementReason(input),
      atsScreenDiagnosis: {
        isVulnerable: isVulnerableByNoul,
        missingKeywords: extractMissingKeywordsHeuristic(input.candidate, input.context),
        analogousBridges: [],
        guidance: ATS_TRUTH_GUARDRAIL_NOTICE,
      },
      tailoringPunchlist: [],
      skippedSystem2: true,
    };
  }

  const llmCaller = options?.llmCaller ?? callLLM;
  const primaryModel =
    options?.primaryModel || process.env.GEMINI_PRIMARY_MODEL || SYSTEM2_PRIMARY_MODEL;
  const fallbackModel =
    options?.fallbackModel || process.env.GEMINI_FALLBACK_MODEL || SYSTEM2_FALLBACK_MODEL;
  const apiKey =
    process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY || 'mock-api-key';

  try {
    const prompt = buildSystem2Prompt(input);
    const rawText = await llmCaller(prompt, {
      geminiApiKey: apiKey,
      primaryModel,
      fallbackModel,
      temperature: 0.2,
      responseMimeType: 'application/json',
    });

    const parsedJson = JSON.parse(rawText);
    const validated = System2TailoringResponseSchema.safeParse(parsedJson);

    if (validated.success) {
      const data = validated.data;
      return {
        jobId: input.jobId,
        boardPlacementReason: data.boardPlacementReason,
        atsScreenDiagnosis: {
          isVulnerable: data.atsScreenDiagnosis.isVulnerable ?? isVulnerableByNoul,
          missingKeywords: data.atsScreenDiagnosis.missingKeywords,
          analogousBridges: data.atsScreenDiagnosis.analogousBridges ?? [],
          guidance: ATS_TRUTH_GUARDRAIL_NOTICE,
        },
        tailoringPunchlist: data.tailoringPunchlist.map((item, idx) => ({
          ...item,
          id: item.id || `${input.jobId}-punch-${idx + 1}`,
          stepNumber: idx + 1,
        })),
        skippedSystem2: false,
      };
    }

    logger.warn('[TailoringAgent] System 2 response did not match schema, using deterministic fallback', {
      jobId: input.jobId,
      issues: validated.error.issues,
    });
  } catch (err: unknown) {
    logger.warn('[TailoringAgent] System 2 LLM call failed, using deterministic fallback', {
      jobId: input.jobId,
      error: (err as { message?: string })?.message ?? String(err),
    });
  }

  const missingKeywords = extractMissingKeywordsHeuristic(input.candidate, input.context);
  return {
    jobId: input.jobId,
    boardPlacementReason: buildDeterministicBoardPlacementReason(input),
    atsScreenDiagnosis: {
      isVulnerable: isVulnerableByNoul || missingKeywords.length > 0,
      missingKeywords,
      analogousBridges: [],
      guidance: ATS_TRUTH_GUARDRAIL_NOTICE,
    },
    tailoringPunchlist: buildDeterministicPunchlist(input),
    skippedSystem2: false,
  };
}

/**
 * Executes System 2 tailoring across a batch of listings with bounded concurrency
 * (`maxConcurrency = 5` by default) and `Promise.allSettled` fault isolation.
 */
/**
 * Builds a complete deterministic TailoringOutput fallback without invoking any LLM.
 */
export function buildDeterministicTailoringOutput(
  input: TailoringInput,
): TailoringOutput {
  const isMismatch = input.verdict === 'mismatch';
  const missingKeywords = extractMissingKeywordsHeuristic(
    input.candidate,
    input.context,
  );
  return {
    jobId: input.jobId,
    boardPlacementReason: buildDeterministicBoardPlacementReason(input),
    atsScreenDiagnosis: {
      isVulnerable:
        input.atsVulnerabilityNoul >= 0.5 || missingKeywords.length > 0,
      missingKeywords,
      analogousBridges: [],
      guidance: ATS_TRUTH_GUARDRAIL_NOTICE,
    },
    tailoringPunchlist: isMismatch ? [] : buildDeterministicPunchlist(input),
    skippedSystem2: isMismatch,
  };
}

export async function synthesizeTailoringBatch(
  inputs: TailoringInput[],
  options?: TailoringAgentOptions,
): Promise<Map<string, TailoringOutput>> {
  const results = new Map<string, TailoringOutput>();
  if (inputs.length === 0) {
    return results;
  }

  const maxConcurrency = Math.max(
    1,
    options?.maxConcurrency ?? DEFAULT_TAILORING_MAX_CONCURRENCY,
  );

  // Separate mismatch items (which require zero LLM concurrency) from qualifying items
  const qualifyingQueue: TailoringInput[] = [];
  for (const input of inputs) {
    if (input.verdict === 'mismatch') {
      const settled = await Promise.allSettled([
        synthesizeJobTailoring(input, options),
      ]);
      const outcome = settled[0];
      if (outcome.status === 'fulfilled') {
        results.set(input.jobId, outcome.value);
      } else {
        results.set(input.jobId, buildDeterministicTailoringOutput(input));
      }
    } else {
      qualifyingQueue.push(input);
    }
  }

  if (qualifyingQueue.length === 0) {
    return results;
  }

  let cursor = 0;
  const workerCount = Math.min(maxConcurrency, qualifyingQueue.length);

  const workers = Array.from({ length: workerCount }, async () => {
    while (cursor < qualifyingQueue.length) {
      const currentIndex = cursor++;
      const item = qualifyingQueue[currentIndex];
      const settled = await Promise.allSettled([synthesizeJobTailoring(item, options)]);
      const outcome = settled[0];
      if (outcome.status === 'fulfilled') {
        results.set(item.jobId, outcome.value);
      } else {
        results.set(item.jobId, buildDeterministicTailoringOutput(item));
      }
    }
  });

  await Promise.allSettled(workers);
  return results;
}

