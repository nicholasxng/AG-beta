/**
 * Model selection constants and resolution — side-effect free.
 *
 * Kept separate from `config/env.ts` because `env.ts` runs `validateEnv()` at
 * import time. Dev tooling (smoke scripts, promptfoo providers) needs the
 * constants and resolver without triggering production env validation — for
 * example `scripts/smoke-job-finder.ts --mock` sets `NODE_ENV=test` only
 * *after* its imports are evaluated.
 */

export const DEFAULT_GEMINI_PRIMARY_MODEL = 'gemini-3.8-flash';
export const DEFAULT_GEMINI_FALLBACK_MODEL = 'gemini-3.7-flash';
export const DEFAULT_GEMINI_GROUNDING_MODEL = DEFAULT_GEMINI_PRIMARY_MODEL;

export interface LlmModelConfig {
  primary: string;
  fallback: string;
  grounding: string;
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
  return resolveLlmModels(process.env as ModelEnv, overrides);
}
