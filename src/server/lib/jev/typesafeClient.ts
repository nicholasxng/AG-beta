import { z } from 'zod';
import {
  TypeSafeClient as SDKTypeSafeClient,
  APIError,
  APITimeoutError,
  APIConnectionError,
} from '@typesafe-ai/sdk';
import {
  DEFAULT_JEV_MODEL,
  DEFAULT_JEV_TIMEOUT_MS,
  getJevConfig,
} from '../../config/env';
import {
  UNIVERSAL_JEV_SCREENING_RUBRICS,
  type HiringManagerDefensibilityChoice,
  type BridgeableGapTypeChoice,
  type UniversalJevScreeningQuestions,
} from './rubrics';

export const TYPESAFE_BASE_URL = 'https://api.typesafe.ai';
export const TYPESAFE_SYSTEMONE_ENDPOINT = `${TYPESAFE_BASE_URL}/v1/systemone`;

export interface JevCandidateState {
  targetDiscipline: string;
  location?: {
    city?: string;
    state?: string;
    country?: string;
    isRemote?: boolean;
  };
  compensationExpectations?: {
    target?: number;
    currency?: string;
  };
  resumeText?: string;
  careerMemories?: Array<{
    id: string;
    memory: string;
    confidence?: number;
  }>;
}

export interface JevJobState {
  title: string;
  company: string;
  level?: string;
  location?: {
    city?: string;
    state?: string;
    country?: string;
    isRemote?: boolean;
  };
  publishedSalary?: string;
  descriptionText: string;
}

export interface JevRequestState {
  candidate: JevCandidateState;
  job: JevJobState;
}

export interface JevEvaluationInput {
  jobId?: string;
  state: JevRequestState;
  questions?: UniversalJevScreeningQuestions;
}

export const JevResponseSchema = z.object({
  model: z.string().optional(),
  usage: z
    .object({
      input_tokens: z.number().optional(),
      output_tokens: z.number().optional(),
    })
    .passthrough()
    .optional(),
  answers: z.object({
    hiring_manager_defensibility: z.object({
      type: z.literal('choice'),
      choice: z.enum([
        'exceptional_direct_hire',
        'defensible_adjacent_hire',
        'moderate_stretch_hire',
        'indefensible_mismatch',
      ]),
      confidence: z.number().min(0).max(1),
      probabilities: z.record(z.string(), z.number()).optional(),
    }),
    functional_depth_level: z.object({
      type: z.literal('score'),
      score: z.number().min(0).max(4),
      confidence: z.number().min(0).max(1),
      legend: z.record(z.string(), z.string()).optional(),
      probabilities: z.record(z.string(), z.number()).optional(),
    }),
    ats_keyword_vulnerability: z.object({
      type: z.literal('noul'),
      noul: z.number().min(0).max(1),
    }),
    bridgeable_gap_type: z.object({
      type: z.literal('choice'),
      choice: z.enum([
        'direct_fit_minimal_gap',
        'terminology_or_tooling_only',
        'domain_or_context_adaptation',
        'seniority_or_scope_stretch',
        'unbridgeable_deficit',
      ]),
      confidence: z.number().min(0).max(1),
      probabilities: z.record(z.string(), z.number()).optional(),
    }),
  }),
});

export type JevResponse = z.infer<typeof JevResponseSchema>;

export interface JevEvaluator {
  evaluate(input: JevEvaluationInput): Promise<JevResponse>;
}

export type TypeSafeClient = JevEvaluator;

export class JevTimeoutError extends Error {
  public readonly timeoutMs: number;
  constructor(timeoutMs: number, message?: string) {
    super(message || `TypeSafe AI Jev request timed out after ${timeoutMs}ms`);
    this.name = 'JevTimeoutError';
    this.timeoutMs = timeoutMs;
  }
}

export class JevRequestError extends Error {
  public readonly statusCode?: number;
  constructor(message: string, statusCode?: number) {
    super(message);
    this.name = 'JevRequestError';
    this.statusCode = statusCode;
  }
}

/** Thrown by the stub evaluator when no fixture matches the input job. */
export class JevStubFixtureMissingError extends Error {
  public readonly jobId?: string;
  constructor(jobId?: string) {
    super(
      `No Jev stub fixture registered for job "${jobId ?? '(no jobId)'}". ` +
        'Pass an explicit fixture to createStubJevEvaluator().',
    );
    this.name = 'JevStubFixtureMissingError';
    this.jobId = jobId;
  }
}

const DEFAULT_DEPTH_LEGEND: Record<string, string> = {
  '0': 'Level 0: None / Unrelated',
  '1': 'Level 1: Foundational / Task-Level',
  '2': 'Level 2: Fully Independent Practitioner',
  '3': 'Level 3: Senior / Advanced Lead',
  '4': 'Level 4: Expert / Strategic Leader',
};

function buildJevFixture(params: {
  defensibility: HiringManagerDefensibilityChoice;
  defensibilityConfidence: number;
  depthScore: number;
  depthConfidence: number;
  atsVulnerabilityNoul: number;
  gapType: BridgeableGapTypeChoice;
  gapConfidence: number;
}): JevResponse {
  return {
    answers: {
      hiring_manager_defensibility: {
        type: 'choice',
        choice: params.defensibility,
        confidence: params.defensibilityConfidence,
        probabilities: {
          exceptional_direct_hire: params.defensibility === 'exceptional_direct_hire' ? params.defensibilityConfidence : 0.02,
          defensible_adjacent_hire: params.defensibility === 'defensible_adjacent_hire' ? params.defensibilityConfidence : 0.03,
          moderate_stretch_hire: params.defensibility === 'moderate_stretch_hire' ? params.defensibilityConfidence : 0.02,
          indefensible_mismatch: params.defensibility === 'indefensible_mismatch' ? params.defensibilityConfidence : 0.01,
        },
      },
      functional_depth_level: {
        type: 'score',
        score: params.depthScore,
        confidence: params.depthConfidence,
        legend: DEFAULT_DEPTH_LEGEND,
      },
      ats_keyword_vulnerability: {
        type: 'noul',
        noul: params.atsVulnerabilityNoul,
      },
      bridgeable_gap_type: {
        type: 'choice',
        choice: params.gapType,
        confidence: params.gapConfidence,
      },
    },
  };
}

/**
 * SC-005 Golden Calibration Fixtures per contracts/jev-rubrics.contract.md §3:
 * 1. crusoe-staff-tpm: moderate_stretch_hire (20 pts) + Level 3 (38 pts) = 58 -> stretch
 * 2. nurse-manager-icu: exceptional_direct_hire (50 pts) + Level 4 (50 pts) = 100 -> direct_match
 * 3. industrial-trades-lead: defensible_adjacent_hire (35 pts) + Level 3 (38 pts) = 73 -> adjacent_match
 * 4. unrelated-mismatch: indefensible_mismatch (0 pts) + Level 0 (0 pts) = 0 -> mismatch
 */
export const GOLDEN_JEV_FIXTURES: Record<string, JevResponse> = {
  'crusoe-staff-tpm': buildJevFixture({
    defensibility: 'moderate_stretch_hire',
    defensibilityConfidence: 0.89,
    depthScore: 3,
    depthConfidence: 0.92,
    atsVulnerabilityNoul: 0.76,
    gapType: 'domain_or_context_adaptation',
    gapConfidence: 0.88,
  }),
  'nurse-manager-icu': buildJevFixture({
    defensibility: 'exceptional_direct_hire',
    defensibilityConfidence: 0.96,
    depthScore: 4,
    depthConfidence: 0.98,
    atsVulnerabilityNoul: 0.12,
    gapType: 'direct_fit_minimal_gap',
    gapConfidence: 0.95,
  }),
  'industrial-trades-lead': buildJevFixture({
    defensibility: 'defensible_adjacent_hire',
    defensibilityConfidence: 0.87,
    depthScore: 3,
    depthConfidence: 0.91,
    atsVulnerabilityNoul: 0.64,
    gapType: 'terminology_or_tooling_only',
    gapConfidence: 0.86,
  }),
  'unrelated-mismatch': buildJevFixture({
    defensibility: 'indefensible_mismatch',
    defensibilityConfidence: 0.99,
    depthScore: 0,
    depthConfidence: 0.99,
    atsVulnerabilityNoul: 0.98,
    gapType: 'unbridgeable_deficit',
    gapConfidence: 0.99,
  }),
};

export interface TypeSafeClientOptions {
  apiKey?: string;
  model?: string;
  timeoutMs?: number;
  baseURL?: string;
}

/**
 * Creates a live TypeSafe AI Jev client backed by @typesafe-ai/sdk
 * targeting https://api.typesafe.ai/v1/systemone with strict timeout bounds.
 */
export function createTypeSafeClient(
  optionsOrApiKey?: TypeSafeClientOptions | string,
  modelArg?: string,
  timeoutMsArg?: number,
): TypeSafeClient {
  const envConfig = getJevConfig();
  const opts: TypeSafeClientOptions =
    typeof optionsOrApiKey === 'string'
      ? { apiKey: optionsOrApiKey, model: modelArg, timeoutMs: timeoutMsArg }
      : optionsOrApiKey || {};

  const apiKey = (opts.apiKey ?? envConfig.apiKey ?? '').trim();
  const model = opts.model || envConfig.model || DEFAULT_JEV_MODEL;
  const timeoutMs = opts.timeoutMs ?? envConfig.timeoutMs ?? DEFAULT_JEV_TIMEOUT_MS;
  const baseURL = opts.baseURL || TYPESAFE_BASE_URL;

  return {
    async evaluate(input: JevEvaluationInput): Promise<JevResponse> {
      if (!apiKey) {
        throw new JevRequestError(
          'JEV_API_KEY is required for TypeSafe AI Jev evaluation',
          401,
        );
      }

      const questions = input.questions ?? UNIVERSAL_JEV_SCREENING_RUBRICS;
      const sdkClient = new SDKTypeSafeClient({
        apiKey,
        baseURL,
        defaultModel: model,
        timeout: timeoutMs,
        retry: { maxRetries: 0 },
        logLevel: 'off',
        dangerouslyAllowBrowser: process.env.NODE_ENV === 'test',
      });

      let rawResult: unknown;
      try {
        rawResult = await sdkClient.systemOne({
          model,
          state: input.state as unknown as Record<string, any>,
          questions: questions as any,
        });
      } catch (err: unknown) {
        if (
          err instanceof APITimeoutError ||
          (err as { name?: string })?.name === 'APITimeoutError'
        ) {
          throw new JevTimeoutError(timeoutMs);
        }

        if (
          err instanceof APIError ||
          typeof (err as { status?: unknown })?.status === 'number'
        ) {
          const status = (err as APIError).status;
          const message = (err as Error).message || `HTTP ${status}`;
          throw new JevRequestError(`TypeSafe AI Jev HTTP ${status}: ${message}`, status);
        }

        const errName = (err as { name?: string })?.name ?? '';
        const errMessage = (err as { message?: string })?.message ?? String(err);
        if (
          errName === 'TimeoutError' ||
          errName === 'AbortError' ||
          errMessage.toLowerCase().includes('timed out') ||
          errMessage.toLowerCase().includes('timeout')
        ) {
          throw new JevTimeoutError(timeoutMs);
        }

        if (err instanceof APIConnectionError) {
          throw new JevRequestError(`TypeSafe AI Jev network failure: ${errMessage}`);
        }

        throw new JevRequestError(`TypeSafe AI Jev network failure: ${errMessage}`);
      }

      const parsed = JevResponseSchema.safeParse(rawResult);
      if (!parsed.success) {
        throw new JevRequestError(
          `Invalid TypeSafe AI Jev response schema: ${JSON.stringify(parsed.error.flatten().fieldErrors)}`,
          422,
        );
      }

      return parsed.data;
    },
  };
}

/**
 * Creates a deterministic stub JevEvaluator pre-seeded with the 4 SC-005 golden
 * calibration fixtures for offline Vitest execution and local mock environments.
 */
export function createStubJevEvaluator(
  fixtures?: Map<string, JevResponse> | Record<string, JevResponse>,
): JevEvaluator {
  const fixtureMap = new Map<string, JevResponse>(Object.entries(GOLDEN_JEV_FIXTURES));
  if (fixtures) {
    if (fixtures instanceof Map) {
      for (const [k, v] of fixtures.entries()) {
        fixtureMap.set(k, v);
      }
    } else {
      for (const [k, v] of Object.entries(fixtures)) {
        fixtureMap.set(k, v);
      }
    }
  }

  return {
    async evaluate(input: JevEvaluationInput): Promise<JevResponse> {
      if (input.jobId && fixtureMap.has(input.jobId)) {
        return fixtureMap.get(input.jobId)!;
      }

      const combinedText = `${input.state.job.company} ${input.state.job.title} ${input.state.job.descriptionText}`.toLowerCase();
      if (combinedText.includes('crusoe') || combinedText.includes('data center')) {
        return fixtureMap.get('crusoe-staff-tpm')!;
      }
      if (combinedText.includes('nurse') || combinedText.includes('icu') || combinedText.includes('critical care')) {
        return fixtureMap.get('nurse-manager-icu')!;
      }
      if (combinedText.includes('instrumentation') || combinedText.includes('pacific power') || combinedText.includes('trades')) {
        return fixtureMap.get('industrial-trades-lead')!;
      }
      if (combinedText.includes('fpga') || combinedText.includes('quant trading') || combinedText.includes('unrelated')) {
        return fixtureMap.get('unrelated-mismatch')!;
      }

      // Fail closed: never fabricate a verdict for an unregistered job. Callers must
      // register an explicit fixture (by jobId) so verdict tests cannot pass by accident.
      throw new JevStubFixtureMissingError(input.jobId);
    },
  };
}
