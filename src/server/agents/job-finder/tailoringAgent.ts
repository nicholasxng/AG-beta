import { z } from 'zod';
import { callLLM } from '../../lib/llm';
import {
  getLlmModels,
  DEFAULT_GEMINI_PRIMARY_MODEL,
  DEFAULT_GEMINI_FALLBACK_MODEL,
} from '../../config/env';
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
export const SYSTEM2_PRIMARY_MODEL = DEFAULT_GEMINI_PRIMARY_MODEL;
export const SYSTEM2_FALLBACK_MODEL = DEFAULT_GEMINI_FALLBACK_MODEL;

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

// Boilerplate all-caps tokens that are never credentials, certifications, or tools.
const ACRONYM_BOILERPLATE = new Set([
  'EEO', 'EOE', 'EEOC', 'ADA', 'FMLA', 'PDF', 'US', 'USA', 'USD', 'EUR', 'GBP',
  'AM', 'PM', 'PST', 'EST', 'PTO', 'FT', 'PT', 'HR', 'LLC', 'INC', 'LTD', 'CV', 'ID',
  'AND', 'THE', 'FOR', 'WITH', 'NOT', 'ALL', 'YOU', 'OUR', 'ETC', 'AN', 'OR', 'TO',
  'OF', 'IN', 'IS', 'BE', 'BY', 'IT', 'AT', 'AS', 'DO', 'IF', 'NO', 'ON', 'UP', 'WE',
  'MY', 'SO',
]);

const ACRONYM_PATTERN = /\b[A-Z]{2,6}\b/g;
const MAX_DETERMINISTIC_KEYWORDS = 6;
const UPPERCASE_POSTING_RATIO = 0.6;

/**
 * A posting that is mostly capital letters (headline-style or shouty ads) cannot be told apart
 * from role titles and section headings by capitalisation alone, so the deterministic path
 * reports nothing for it rather than guessing.
 */
function isMostlyUppercase(text: string): boolean {
  const letters = text.replace(/[^A-Za-z]/g, '');
  if (letters.length < 20) return false;
  const upper = letters.replace(/[^A-Z]/g, '').length;
  return upper / letters.length > UPPERCASE_POSTING_RATIO;
}

// Full roman numeral grammar (I to MMMCMXCIX), so numbered levels such as "XIV" or "XV" are not credentials.
const ROMAN_NUMERAL_PATTERN = /^M{0,3}(?:CM|CD|D?C{0,3})(?:XC|XL|L?X{0,3})(?:IX|IV|V?I{0,3})$/;

function isCredentialAcronym(token: string): boolean {
  if (ACRONYM_BOILERPLATE.has(token)) return false;
  if (ROMAN_NUMERAL_PATTERN.test(token)) return false;
  return true;
}

/**
 * Deterministic, domain-neutral missing-keyword extraction (fallback and mismatch paths only).
 *
 * Admits only all-caps acronyms of two to six letters: credentials, certifications, licences
 * and tools (BSN, ACLS, PRAXIS, CSCP, WMS). Acronyms are recognised by shape, not by a
 * per-domain vocabulary, so the same rule applies to nursing, teaching, legal and logistics
 * postings. It deliberately under-reports: prose with no acronyms yields nothing, which the
 * card surfaces through needsResimulation rather than through invented chips.
 */
function extractMissingKeywordsHeuristic(
  candidate: ListingCandidate,
  context: CandidateContextSnapshot,
): string[] {
  const text = candidate.descriptionText || '';
  if (isMostlyUppercase(text)) return [];

  const { verifiedBullets, verifiedSkills, primaryRole, primaryCompany } =
    extractVerifiedCandidateFacts(context);
  const candidateCorpus = [
    primaryRole,
    primaryCompany,
    ...verifiedBullets,
    ...verifiedSkills,
  ].join(' ');
  // Employer's own name words (e.g. "NHS" in "NHS England") are never candidate credentials.
  const companyWords = new Set(
    candidate.company
      .toLowerCase()
      .split(/[^a-z0-9]+/)
      .filter(Boolean),
  );

  const missing: string[] = [];
  for (const token of text.match(ACRONYM_PATTERN) || []) {
    if (!isCredentialAcronym(token)) continue;
    if (companyWords.has(token.toLowerCase())) continue;
    if (candidateCorpusContainsTerm(candidateCorpus, token)) continue;
    if (missing.includes(token)) continue;
    missing.push(token);
    if (missing.length >= MAX_DETERMINISTIC_KEYWORDS) break;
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
  const { primary: primaryModel, fallback: fallbackModel } = getLlmModels({
    primary: options?.primaryModel,
    fallback: options?.fallbackModel,
  });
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
      const deterministicPunchlist = buildDeterministicPunchlist(input);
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
        tailoringPunchlist: data.tailoringPunchlist.map((item, idx) => {
          // Repair a blank draft per-card so one weak field costs one card, not the whole
          // System 2 response. Strict 1:1 positional fallback only: the deterministic list
          // has exactly two drafts (headline, impact), so cards beyond that index omit their
          // draft rather than receiving one that answers a different question.
          const fallbackItem = deterministicPunchlist[idx];
          const trimmedContent =
            typeof item.suggestedContent === 'string' ? item.suggestedContent.trim() : '';
          return {
            id: item.id || `${input.jobId}-punch-${idx + 1}`,
            stepNumber: idx + 1,
            title: item.title,
            description: item.description,
            suggestedContent: trimmedContent || fallbackItem?.suggestedContent,
          };
        }),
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

