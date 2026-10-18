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
import {
  ATS_TRUTH_GUARDRAIL_NOTICE,
  AtsScreenDiagnosisZodSchema,
  System2TailoringResponseSchema,
  System2TailoringResponseZodSchema,
  buildSystem2TailoringPrompt,
  extractVerifiedCandidateFacts,
  type System2TailoringPromptInput,
} from './prompts';

export {
  ATS_TRUTH_GUARDRAIL_NOTICE,
  AtsScreenDiagnosisZodSchema,
  System2TailoringResponseSchema,
  System2TailoringResponseZodSchema,
};
export const buildSystem2Prompt = buildSystem2TailoringPrompt;

export const DEFAULT_TAILORING_MAX_CONCURRENCY = 5;
export const SYSTEM2_PRIMARY_MODEL = 'gemini-3.8-flash';
export const SYSTEM2_FALLBACK_MODEL = 'gemini-3.7-flash';

export interface TailoringInput extends System2TailoringPromptInput {}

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

/**
 * Checks if a corpus contains a term using strict word-boundary matching so that:
 * - 'java' does NOT match inside 'javascript'
 * - 'go' does NOT match inside 'governance' or 'algorithms'
 * - 'aws' does NOT match inside 'laws' or 'flaws'
 */
export function candidateCorpusContainsTerm(corpus: string, term: string): boolean {
  const trimmed = term.trim();
  if (!trimmed) return false;
  const escaped = trimmed.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const leadingBoundary = /^\w/.test(trimmed) ? '\\b' : '(?:^|\\s)';
  const trailingBoundary = /\w$/.test(trimmed) ? '\\b' : '(?=$|\\s|[.,;:!?])';
  const regex = new RegExp(`${leadingBoundary}${escaped}${trailingBoundary}`, 'i');
  return regex.test(corpus);
}

const STOP_WORDS = new Set([
  'a', 'about', 'above', 'across', 'after', 'again', 'against', 'all', 'almost',
  'also', 'am', 'an', 'and', 'any', 'apply', 'are', 'aren', 'as', 'at', 'be',
  'because', 'been', 'being', 'below', 'between', 'both', 'build', 'building',
  'but', 'by', 'can', 'cannot', 'candidate', 'company', 'could', 'couldn',
  'deep', 'degree', 'demonstrated', 'did', 'didn', 'do', 'does', 'doesn',
  'doing', 'don', 'down', 'due', 'during', 'duties', 'each', 'engineer',
  'etc', 'every', 'experience', 'expertise', 'familiarity', 'few', 'for',
  'from', 'further', 'had', 'hadn', 'has', 'hasn', 'have', 'haven', 'having',
  'he', 'her', 'here', 'hers', 'herself', 'him', 'himself', 'hiring', 'his',
  'how', 'i', 'if', 'in', 'into', 'is', 'isn', 'it', 'its', 'itself', 'job',
  'join', 'just', 'knowledge', 'lead', 'looking', 'manager', 'me', 'might',
  'more', 'most', 'must', 'my', 'myself', 'no', 'nor', 'not', 'of', 'off',
  'on', 'once', 'only', 'opportunity', 'or', 'other', 'our', 'ours',
  'ourselves', 'out', 'over', 'own', 'plus', 'position', 'preferred',
  'principal', 'proficiency', 'proficient', 'proven', 'qualifications',
  'record', 'requirements', 'responsibilities', 'role', 'same', 'seeking',
  'senior', 'should', 'shouldn', 'skills', 'so', 'some', 'staff', 'strong',
  'such', 'team', 'than', 'that', 'the', 'their', 'theirs', 'them',
  'themselves', 'then', 'there', 'these', 'they', 'this', 'those', 'through',
  'to', 'too', 'track', 'under', 'understanding', 'until', 'up', 'using',
  'very', 'was', 'wasn', 'we', 'were', 'weren', 'what', 'when', 'where',
  'which', 'while', 'who', 'whom', 'why', 'will', 'with', 'would', 'wouldn',
  'year', 'years', 'you', 'your', 'yours', 'yourself', 'yourselves',
]);

function isValidKeywordTerm(term: string): boolean {
  const words = term.toLowerCase().split(/\s+/).filter(Boolean);
  if (words.length === 0) return false;

  // Filter out terms where all words are stopwords or pure digits/symbols (e.g. "5+", "years", "we are")
  const nonStopWords = words.filter(
    (w) => !STOP_WORDS.has(w) && !/^[\d+.-]+$/.test(w) && w.length >= 2,
  );
  if (nonStopWords.length === 0) return false;

  // Reject phrases whose leading or trailing word is a stopword (e.g. "looking for", "we are", "with java")
  if (STOP_WORDS.has(words[0]) || STOP_WORDS.has(words[words.length - 1])) {
    return false;
  }

  // Reject purely numeric/year indicators
  if (/^[\d+\s\w.-]*years?[\d+\s\w.-]*$/i.test(term)) {
    return false;
  }

  return true;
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
  ].join(' ');

  const candidateTokens: string[] = [];
  const text = candidate.descriptionText || '';

  // 1. Requirement triggers (e.g. experience with X, proficient in Y, requirements: Z)
  const reqMatches = text.matchAll(
    /(?:experience with|proficient in|knowledge of|requirements?:?|qualifications?:?|skills?:?|must have|certified in|certification in)\s+([^,.;:\n]+)/gi,
  );
  for (const m of reqMatches) {
    if (m[1]) {
      const items = m[1].split(/\s+(?:and|or)\s+|\s*\/\s*/i);
      for (const item of items) {
        candidateTokens.push(item.trim());
      }
    }
  }

  // 2. Acronyms & technical / domain proper tokens (e.g. BSN, ACLS, AWS, GCP, Java, Flink, Kafka)
  const tokenMatches = text.match(/\b[A-Z][A-Za-z0-9+#.-]{1,}(?:\s+[A-Z][A-Za-z0-9+#.-]{1,})*\b/g) || [];
  candidateTokens.push(...tokenMatches);

  const missing: string[] = [];
  for (const raw of candidateTokens) {
    const cleaned = raw.replace(/^[^a-zA-Z0-9+#]+|[^a-zA-Z0-9+#]+$/g, '').trim();
    if (!isValidKeywordTerm(cleaned)) continue;
    const lower = cleaned.toLowerCase();
    if (
      lower !== candidate.company.toLowerCase() &&
      !candidateCorpusContainsTerm(candidateCorpus, cleaned) &&
      !missing.some((m) => m.toLowerCase() === lower)
    ) {
      missing.push(cleaned);
    }
    if (missing.length >= 4) break;
  }
  return missing;
}

/**
 * Heuristically identifies analogous competency bridges.
 * To prevent asserting unearned cross-domain bridges (e.g. software or cloud bridges on nursing candidates),
 * transferable competency bridges are synthesized exclusively by System 2 Generative Tailoring (Gemini 3.8 Flash)
 * using the candidate's verified profile against the job description.
 * Deterministic and fallback paths return [] rather than asserting unearned bridges.
 */
export function extractAnalogousBridgesHeuristic(
  _candidate: ListingCandidate,
  _context: CandidateContextSnapshot,
  _gapType?: BridgeableGapTypeChoice,
): string[] {
  return [];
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

  // Mismatch roles skip System 2 completely (FR-011, FR-014) and never assert bridges to the role
  if (input.verdict === 'mismatch') {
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
    const prompt = buildSystem2TailoringPrompt(input);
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
      const missingKeywords = Array.from(
        new Set((data.atsScreenDiagnosis.missingKeywords || []).map((k) => k.trim()).filter(Boolean)),
      );
      const isVulnerable =
        isVulnerableByNoul ||
        Boolean(data.atsScreenDiagnosis.isVulnerable) ||
        missingKeywords.length > 0;
      return {
        jobId: input.jobId,
        boardPlacementReason: data.boardPlacementReason,
        atsScreenDiagnosis: {
          isVulnerable,
          missingKeywords,
          analogousBridges: Array.from(
            new Set((data.atsScreenDiagnosis.analogousBridges || []).map((b) => b.trim()).filter(Boolean)),
          ),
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
  const analogousBridges = extractAnalogousBridgesHeuristic(
    input.candidate,
    input.context,
    input.gapType,
  );
  return {
    jobId: input.jobId,
    boardPlacementReason: buildDeterministicBoardPlacementReason(input),
    atsScreenDiagnosis: {
      isVulnerable: isVulnerableByNoul || missingKeywords.length > 0,
      missingKeywords,
      analogousBridges,
      guidance: ATS_TRUTH_GUARDRAIL_NOTICE,
    },
    tailoringPunchlist: buildDeterministicPunchlist(input),
    skippedSystem2: false,
  };
}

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
  const analogousBridges = isMismatch
    ? []
    : extractAnalogousBridgesHeuristic(
        input.candidate,
        input.context,
        input.gapType,
      );
  return {
    jobId: input.jobId,
    boardPlacementReason: buildDeterministicBoardPlacementReason(input),
    atsScreenDiagnosis: {
      isVulnerable:
        input.atsVulnerabilityNoul >= 0.5 || missingKeywords.length > 0,
      missingKeywords,
      analogousBridges,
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

