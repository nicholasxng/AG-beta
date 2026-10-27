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
export const DEFAULT_RESUME_OCR_MIN_CHARS = 150;

export interface LlmModelConfig {
  primary: string;
  fallback: string;
  grounding: string;
}

export type LlmProviderName = 'opencode' | 'gemini';

/**
 * Full resolved provider configuration (data-model.md §1 `ProviderConfiguration`).
 * `primary`/`fallback` follow the active provider; Gemini backup models are
 * always resolved for scanned-PDF OCR fallback and last-resort failover.
 */
export interface LlmProviderConfig {
  provider: LlmProviderName;
  openCodeApiKey?: string;
  openCodeBaseUrl: string;
  openCodeUserAgent: string;
  primary: string;
  fallback: string;
  geminiBackupPrimary: string;
  geminiBackupFallback: string;
  grounding: string;
  resumeOcrMinChars: number;
}

export interface LlmProviderOverrides {
  primary?: string;
  fallback?: string;
  grounding?: string;
}

type ModelEnv = Record<string, string | undefined>;

/**
 * Pure resolver for LLM model selection.
 *
 * Precedence:
 * - primary/fallback: explicit override -> env -> default
 * - grounding:        explicit override -> GEMINI_GROUNDING_MODEL -> GEMINI_PRIMARY_MODEL -> default
 */
export function resolveLlmModels(
  env: ModelEnv,
  overrides: Partial<LlmModelConfig> = {},
): LlmModelConfig {
  const primary =
    overrides.primary || env.GEMINI_PRIMARY_MODEL || DEFAULT_GEMINI_PRIMARY_MODEL;
  const fallback =
    overrides.fallback || env.GEMINI_FALLBACK_MODEL || DEFAULT_GEMINI_FALLBACK_MODEL;
  const grounding =
    overrides.grounding ||
    env.GEMINI_GROUNDING_MODEL ||
    env.GEMINI_PRIMARY_MODEL ||
    DEFAULT_GEMINI_GROUNDING_MODEL;

  return { primary, fallback, grounding };
}

/**
 * Resolves the active LLM models from the current process environment.
 *
 * Env vars remain authoritative — `validateEnv()` still requires them in
 * production/development, so this never masks a misconfigured deploy. The
 * defaults are a dev/test safety net so callers never resolve to `undefined`.
 */
export function getLlmModels(overrides: Partial<LlmModelConfig> = {}): LlmModelConfig {
  const config = resolveLlmProviderConfig(process.env as ModelEnv, overrides);
  return { primary: config.primary, fallback: config.fallback, grounding: config.grounding };
}

let warnedMissingOpenCode = false;

/**
 * Pure resolver for the full hybrid provider configuration.
 *
 * Provider auto-selection (spec.md Edge Case 1):
 * - `LLM_PROVIDER='gemini'` forces Gemini regardless of OpenCode variables.
 * - Otherwise `'opencode'` requires BOTH `OPENCODE_API_KEY` and
 *   `OPENCODE_PRIMARY_MODEL`; if they are missing the resolver logs one clear
 *   configuration notice and degrades gracefully to `'gemini'`.
 */
export function resolveLlmProviderConfig(
  env: ModelEnv,
  overrides: LlmProviderOverrides = {},
): LlmProviderConfig {
  const geminiBackupPrimary = env.GEMINI_PRIMARY_MODEL || DEFAULT_GEMINI_PRIMARY_MODEL;
  const geminiBackupFallback = env.GEMINI_FALLBACK_MODEL || DEFAULT_GEMINI_FALLBACK_MODEL;
  const grounding =
    overrides.grounding ||
    env.GEMINI_GROUNDING_MODEL ||
    env.GEMINI_PRIMARY_MODEL ||
    DEFAULT_GEMINI_GROUNDING_MODEL;

  const openCodeApiKey = env.OPENCODE_API_KEY?.trim() || undefined;
  const openCodePrimaryModel = env.OPENCODE_PRIMARY_MODEL?.trim() || undefined;
  const openCodeFallbackModel = env.OPENCODE_FALLBACK_MODEL?.trim() || undefined;
  const hasOpenCodeConfig = Boolean(openCodeApiKey && openCodePrimaryModel);
  const requestedProvider = env.LLM_PROVIDER === 'gemini' || env.LLM_PROVIDER === 'opencode' ? env.LLM_PROVIDER : undefined;

  let provider: LlmProviderName;
  if (requestedProvider === 'gemini') {
    provider = 'gemini';
  } else if (hasOpenCodeConfig) {
    provider = 'opencode';
  } else {
    provider = 'gemini';
    if (!warnedMissingOpenCode) {
      warnedMissingOpenCode = true;
      logger.warn(
        'OpenCode Go provider requested but OPENCODE_API_KEY / OPENCODE_PRIMARY_MODEL are not configured — falling back to Gemini. Set both variables (and LLM_PROVIDER="opencode") to enable the OpenCode Go subscription provider.',
      );
    }
  }

  const primary =
    provider === 'opencode'
      ? overrides.primary || openCodePrimaryModel!
      : overrides.primary || env.GEMINI_PRIMARY_MODEL || DEFAULT_GEMINI_PRIMARY_MODEL;
  const fallback =
    provider === 'opencode'
      ? overrides.fallback || openCodeFallbackModel || openCodePrimaryModel!
      : overrides.fallback || env.GEMINI_FALLBACK_MODEL || DEFAULT_GEMINI_FALLBACK_MODEL;

  const rawMinChars = env.RESUME_OCR_MIN_CHARS ? parseInt(env.RESUME_OCR_MIN_CHARS, 10) : NaN;
  const resumeOcrMinChars =
    isNaN(rawMinChars) || rawMinChars < 1 ? DEFAULT_RESUME_OCR_MIN_CHARS : rawMinChars;

  return {
    provider,
    openCodeApiKey,
    openCodeBaseUrl: (env.OPENCODE_BASE_URL || DEFAULT_OPENCODE_BASE_URL).replace(/\/+$/, ''),
    openCodeUserAgent: env.OPENCODE_USER_AGENT || DEFAULT_OPENCODE_USER_AGENT,
    primary,
    fallback,
    geminiBackupPrimary,
    geminiBackupFallback,
    grounding,
    resumeOcrMinChars,
  };
}

/** Resolves the full hybrid provider config from the current process environment. */
export function getLlmProviderConfig(overrides: LlmProviderOverrides = {}): LlmProviderConfig {
  return resolveLlmProviderConfig(process.env as ModelEnv, overrides);
}
