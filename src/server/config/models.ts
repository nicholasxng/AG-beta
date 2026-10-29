/**
 * Model selection constants and resolution — side-effect free.
 *
 * Kept separate from `config/env.ts` because `env.ts` runs `validateEnv()` at
 * import time. Dev tooling (smoke scripts, promptfoo providers) needs the
 * constants and resolver without triggering production env validation — for
 * example `scripts/smoke-job-finder.ts --mock` sets `NODE_ENV=test` only
 * *after* its imports are evaluated.
 */
import logger from '../lib/logger';

export const DEFAULT_GEMINI_PRIMARY_MODEL = 'gemini-3.8-flash';
export const DEFAULT_GEMINI_FALLBACK_MODEL = 'gemini-3.7-flash';
export const DEFAULT_GEMINI_GROUNDING_MODEL = DEFAULT_GEMINI_PRIMARY_MODEL;

// OpenCode Go subscription provider (environment-driven; FR-002)
export const DEFAULT_OPENCODE_BASE_URL = 'https://opencode.ai/inference/go/openai/v1';
export const DEFAULT_OPENCODE_USER_AGENT = 'atlas-agent/1.2.0';
export const DEFAULT_RESUME_MIN_TEXT_CHARS = 150;

/** @deprecated Use `DEFAULT_RESUME_MIN_TEXT_CHARS`; retained for one release. */
export const DEFAULT_RESUME_OCR_MIN_CHARS = DEFAULT_RESUME_MIN_TEXT_CHARS;

export interface LlmModelConfig {
  primary: string;
  fallback: string;
  grounding: string;
}

export type LlmProviderName = 'opencode' | 'gemini';

/**
 * Full resolved provider configuration (data-model.md §1 `CompletionRuntimeConfiguration`).
 * `primary`/`fallback` follow the active provider. Gemini completion backup
 * tiers no longer exist; `grounding` is independent of completion.
 */
export interface LlmProviderConfig {
  provider: LlmProviderName;
  openCodeApiKey?: string;
  openCodeBaseUrl: string;
  openCodeUserAgent: string;
  primary: string;
  fallback: string;
  grounding: string;
  resumeMinTextChars: number;
}

export interface LlmProviderOverrides {
  primary?: string;
  fallback?: string;
  grounding?: string;
}

export interface GroundingConfig {
  apiKey: string;
  model: string;
}

export interface GroundingOverrides {
  model?: string;
}

type ModelEnv = Record<string, string | undefined>;

function parsePositiveInt(raw: string | undefined): number | undefined {
  if (!raw) return undefined;
  const parsed = parseInt(raw, 10);
  return isNaN(parsed) || parsed < 1 ? undefined : parsed;
}

function resolveGroundingModel(env: ModelEnv, override?: string): string {
  return override || env.GEMINI_GROUNDING_MODEL || DEFAULT_GEMINI_GROUNDING_MODEL;
}

let warnedLegacyThreshold = false;

/**
 * Resolves the minimum readable-character threshold for local PDF extraction.
 * `RESUME_MIN_TEXT_CHARS` wins; `RESUME_OCR_MIN_CHARS` is a one-release alias.
 */
export function resolveResumeMinTextChars(env: ModelEnv): number {
  const modern = parsePositiveInt(env.RESUME_MIN_TEXT_CHARS);
  if (modern !== undefined) return modern;

  const legacy = parsePositiveInt(env.RESUME_OCR_MIN_CHARS);
  if (legacy !== undefined) {
    if (!warnedLegacyThreshold) {
      warnedLegacyThreshold = true;
      logger.warn(
        'RESUME_OCR_MIN_CHARS is deprecated and will be removed; use RESUME_MIN_TEXT_CHARS instead.',
      );
    }
    return legacy;
  }

  return DEFAULT_RESUME_MIN_TEXT_CHARS;
}

/**
 * Pure resolver for LLM model selection.
 *
 * Precedence:
 * - legacy Gemini mode: explicit override -> `GEMINI_*` env -> default
 * - OpenCode mode:      explicit override -> `OPENCODE_*` env -> `''` (never a Gemini model)
 * - grounding:          explicit override -> `GEMINI_GROUNDING_MODEL` -> default
 *
 * Grounding is intentionally independent of the completion provider.
 */
export function resolveLlmModels(
  env: ModelEnv,
  overrides: Partial<LlmModelConfig> = {},
): LlmModelConfig {
  const grounding = resolveGroundingModel(env, overrides.grounding);

  if (env.LLM_PROVIDER === 'gemini') {
    return {
      primary: overrides.primary || env.GEMINI_PRIMARY_MODEL || DEFAULT_GEMINI_PRIMARY_MODEL,
      fallback: overrides.fallback || env.GEMINI_FALLBACK_MODEL || DEFAULT_GEMINI_FALLBACK_MODEL,
      grounding,
    };
  }

  const primary = overrides.primary || env.OPENCODE_PRIMARY_MODEL || '';
  return {
    primary,
    fallback: overrides.fallback || env.OPENCODE_FALLBACK_MODEL || primary,
    grounding,
  };
}

/**
 * Resolves the active LLM models from the current process environment.
 *
 * Env vars remain authoritative — `validateEnv()` requires the OpenCode pair
 * in production, so this never masks a misconfigured deploy.
 */
export function getLlmModels(overrides: Partial<LlmModelConfig> = {}): LlmModelConfig {
  const config = resolveLlmProviderConfig(process.env as ModelEnv, overrides);
  return { primary: config.primary, fallback: config.fallback, grounding: config.grounding };
}

let warnedMissingOpenCode = false;
let warnedLegacyGemini = false;

/**
 * Resolves the grounding credential and model.
 *
 * - key: `GEMINI_GROUNDING_API_KEY` -> test-mode mock -> clear error
 * - model: `GEMINI_GROUNDING_MODEL` -> default
 *
 * This is the only Gemini credential in production. Completion code must never
 * source a key from here, and grounding must never borrow a completion key.
 */
export function resolveGroundingConfig(
  env: ModelEnv,
  overrides: GroundingOverrides = {},
  options: { allowTestMock?: boolean } = {},
): GroundingConfig {
  const apiKey = env.GEMINI_GROUNDING_API_KEY?.trim();
  const allowTestMock =
    options.allowTestMock ??
    (env.NODE_ENV === 'test' ||
      (env.NODE_ENV !== 'production' && env.E2E_MOCK_FIRESTORE === 'true'));

  if (!apiKey && !allowTestMock) {
    throw new Error('Grounding is not configured: set GEMINI_GROUNDING_API_KEY');
  }

  return {
    apiKey: apiKey || 'mock-grounding-key',
    model: resolveGroundingModel(env, overrides.model),
  };
}

/** Resolves the grounding configuration from the live process environment. */
export function getGroundingConfig(overrides: GroundingOverrides = {}): GroundingConfig {
  return resolveGroundingConfig(process.env as ModelEnv, overrides);
}

/**
 * Pure resolver for the full completion provider configuration.
 *
 * Provider selection (FR-016):
 * - `LLM_PROVIDER='gemini'` explicitly selects the legacy/test two-tier Gemini
 *   shape and logs a deprecation warning outside tests.
 * - Every other value (including unset) selects OpenCode. Missing OpenCode
 *   configuration never degrades to Gemini; it logs one actionable warning and
 *   leaves `primary` empty so the call boundary raises a clear error.
 */
export function resolveLlmProviderConfig(
  env: ModelEnv,
  overrides: LlmProviderOverrides = {},
): LlmProviderConfig {
  const legacyGemini = env.LLM_PROVIDER === 'gemini';

  const openCodeApiKey = env.OPENCODE_API_KEY?.trim() || undefined;
  const openCodePrimaryModel = env.OPENCODE_PRIMARY_MODEL?.trim() || undefined;
  const openCodeFallbackModel = env.OPENCODE_FALLBACK_MODEL?.trim() || undefined;

  if (
    !legacyGemini &&
    (!openCodeApiKey || !openCodePrimaryModel) &&
    !warnedMissingOpenCode
  ) {
    warnedMissingOpenCode = true;
    logger.warn(
      'OpenCode Go is the completion runtime but OPENCODE_API_KEY / OPENCODE_PRIMARY_MODEL are not configured. Completion calls will fail until both are set; Gemini is not used as a completion fallback.',
    );
  }

  if (legacyGemini && env.NODE_ENV !== 'test' && !warnedLegacyGemini) {
    warnedLegacyGemini = true;
    logger.warn(
      'LLM_PROVIDER=gemini is a test-harness/legacy mode. Production completion runs on OpenCode Go, and no Gemini completion credential is read from the environment.',
    );
  }

  const primary = legacyGemini
    ? overrides.primary || env.GEMINI_PRIMARY_MODEL || DEFAULT_GEMINI_PRIMARY_MODEL
    : overrides.primary || openCodePrimaryModel || '';

  const fallback = legacyGemini
    ? overrides.fallback || env.GEMINI_FALLBACK_MODEL || DEFAULT_GEMINI_FALLBACK_MODEL
    : overrides.fallback || openCodeFallbackModel || primary;

  return {
    provider: legacyGemini ? 'gemini' : 'opencode',
    openCodeApiKey,
    openCodeBaseUrl: (env.OPENCODE_BASE_URL || DEFAULT_OPENCODE_BASE_URL).replace(/\/+$/, ''),
    openCodeUserAgent: env.OPENCODE_USER_AGENT || DEFAULT_OPENCODE_USER_AGENT,
    primary,
    fallback,
    grounding: resolveGroundingModel(env, overrides.grounding),
    resumeMinTextChars: resolveResumeMinTextChars(env),
  };
}

/** Resolves the full completion provider config from the current process environment. */
export function getLlmProviderConfig(overrides: LlmProviderOverrides = {}): LlmProviderConfig {
  return resolveLlmProviderConfig(process.env as ModelEnv, overrides);
}
