// Node-only — validates process.env at server startup; do not import into browser bundles.
import { z } from 'zod';

export function isMockEnv(): boolean {
  return process.env.NODE_ENV === 'test' || process.env.E2E_MOCK_FIRESTORE === 'true';
}

export const DEFAULT_JEV_MODEL = 'jev-latest';
export const DEFAULT_JEV_TIMEOUT_MS = 1500;
export const DEFAULT_LINK_CHECKER_TIMEOUT_MS = 3000;

// Model selection lives in a side-effect-free module so dev tooling (smoke
// scripts, eval providers) can use it without triggering the validateEnv()
// call at the bottom of this file.
export {
  DEFAULT_GEMINI_PRIMARY_MODEL,
  DEFAULT_GEMINI_FALLBACK_MODEL,
  DEFAULT_GEMINI_GROUNDING_MODEL,
  DEFAULT_OPENCODE_BASE_URL,
  DEFAULT_OPENCODE_USER_AGENT,
  DEFAULT_RESUME_MIN_TEXT_CHARS,
  DEFAULT_RESUME_OCR_MIN_CHARS,
  resolveLlmModels,
  getLlmModels,
  resolveLlmProviderConfig,
  getLlmProviderConfig,
  resolveResumeMinTextChars,
  resolveGroundingConfig,
  getGroundingConfig,
} from './models';
export type {
  LlmModelConfig,
  LlmProviderConfig,
  LlmProviderName,
  LlmProviderOverrides,
  GroundingConfig,
  GroundingOverrides,
} from './models';

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  // Completion: OpenCode Go is the only completion runtime. The Gemini
  // completion model vars are optional and only meaningful in legacy/test mode.
  LLM_PROVIDER: z.enum(['opencode', 'gemini']).optional(),
  OPENCODE_API_KEY: z.string().optional(),
  OPENCODE_BASE_URL: z.string().optional(),
  OPENCODE_PRIMARY_MODEL: z.string().optional(),
  OPENCODE_FALLBACK_MODEL: z.string().optional(),
  OPENCODE_USER_AGENT: z.string().optional(),
  GEMINI_PRIMARY_MODEL: z.string().optional(),
  GEMINI_FALLBACK_MODEL: z.string().optional(),
  // Google Search Grounding is the only retained Gemini capability.
  GEMINI_GROUNDING_API_KEY: z.string().optional(),
  GEMINI_GROUNDING_MODEL: z.string().optional(),
  RESUME_MIN_TEXT_CHARS: z.coerce.number().min(1).optional(),
  /** @deprecated Use RESUME_MIN_TEXT_CHARS; retained for one release. */
  RESUME_OCR_MIN_CHARS: z.coerce.number().min(1).optional(),
  MEM0_ATLAS_API_KEY: z.string().optional(),
  PORT: z.string().optional().default('3000'),
  HOST: z.string().optional().default('0.0.0.0'),
  GOOGLE_CLOUD_PROJECT: z.string().optional(),
  E2E_MOCK_FIRESTORE: z.string().optional(),
  // Job Discovery & Trigger Knobs
  JOB_DISCOVERY_DAILY_HOUR_UTC: z.coerce.number().min(0).max(23).default(10),
  JOB_DISCOVERY_MAX_YIELD: z.coerce.number().min(1).max(20).default(10),
  JOB_DISCOVERY_SCORE_THRESHOLD: z.coerce.number().min(0).max(100).default(70),
  SCHEDULER_SECRET: z.string().optional(),
  ADMIN_UID: z.string().optional().default('default-candidate'),
  EXA_API_KEY: z.string().optional(),
  ENABLE_IN_PROCESS_SCHEDULER: z.string().optional(),
  // Pheme Market Intelligence Settings
  ENABLE_PHEME_SCHEDULER: z.string().optional(),
  PHEME_WEEKLY_CADENCE_HOURS: z.coerce.number().min(1).default(168),
  PHEME_MONTHLY_CADENCE_HOURS: z.coerce.number().min(1).default(720),
  PHEME_MAX_SIGNALS_PER_SWEEP: z.coerce.number().min(1).max(20).default(5),
  PHEME_MAX_DOSSIER_AGE_DAYS: z.coerce.number().min(1).default(30),
  // TypeSafe AI Jev Settings
  JEV_API_KEY: z.string().optional(),
  TYPESAFE_API_KEY: z.string().optional(),
  JEV_MODEL: z.string().default(DEFAULT_JEV_MODEL),
  JEV_TIMEOUT_MS: z.coerce.number().min(100).default(DEFAULT_JEV_TIMEOUT_MS),
  LINK_CHECKER_TIMEOUT_MS: z.coerce.number().min(100).default(DEFAULT_LINK_CHECKER_TIMEOUT_MS),
});

export type Env = z.infer<typeof envSchema>;

export function validateEnv(): Env | null {
  // Skip strict validation in test environments where keys might be mocked or injected dynamically
  if (isMockEnv() || process.env.VITEST === 'true') {
    return null;
  }

  const result = envSchema.safeParse(process.env);
  if (!result.success) {
    console.error('❌ Invalid environment variables:\n', result.error.format());
    throw new Error(`Environment validation failed: ${JSON.stringify(result.error.flatten().fieldErrors)}`);
  }

  const legacyGemini = process.env.LLM_PROVIDER === 'gemini';
  if (legacyGemini) {
    console.warn(
      '⚠️  LLM_PROVIDER=gemini is a test-harness/legacy mode. Production completion runs on OpenCode Go; set LLM_PROVIDER=opencode (or unset it) for normal operation.',
    );
    return result.data;
  }

  // OpenCode Go is the sole completion runtime (FR-001/FR-003). Fail fast in
  // production rather than booting healthy and failing every turn.
  const missingCompletionVars = [
    !process.env.OPENCODE_API_KEY?.trim() ? 'OPENCODE_API_KEY' : undefined,
    !process.env.OPENCODE_PRIMARY_MODEL?.trim() ? 'OPENCODE_PRIMARY_MODEL' : undefined,
  ].filter(Boolean);

  if (missingCompletionVars.length > 0 && process.env.NODE_ENV === 'production') {
    throw new Error(
      `Environment validation failed: ${missingCompletionVars.join(', ')} required for the OpenCode Go completion runtime`,
    );
  }

  return result.data;
}

export function getJobDiscoveryConfig() {
  const dailyHourUtc = process.env.JOB_DISCOVERY_DAILY_HOUR_UTC
    ? parseInt(process.env.JOB_DISCOVERY_DAILY_HOUR_UTC, 10)
    : 10;
  const maxYield = process.env.JOB_DISCOVERY_MAX_YIELD
    ? parseInt(process.env.JOB_DISCOVERY_MAX_YIELD, 10)
    : 10;
  const scoreThreshold = process.env.JOB_DISCOVERY_SCORE_THRESHOLD
    ? parseInt(process.env.JOB_DISCOVERY_SCORE_THRESHOLD, 10)
    : 70;
  return {
    dailyHourUtc: isNaN(dailyHourUtc) ? 10 : dailyHourUtc,
    maxYield: isNaN(maxYield) ? 10 : maxYield,
    scoreThreshold: isNaN(scoreThreshold) ? 70 : scoreThreshold,
    schedulerSecret: process.env.SCHEDULER_SECRET,
    adminUid: process.env.ADMIN_UID || 'default-candidate',
    enableInProcessScheduler:
      process.env.ENABLE_IN_PROCESS_SCHEDULER === 'true' ||
      process.env.ENABLE_DEV_BOOT_SWEEP === 'true',
    enableDevBootSweep:
      process.env.ENABLE_IN_PROCESS_SCHEDULER === 'true' ||
      process.env.ENABLE_DEV_BOOT_SWEEP === 'true',
  };
}

export function getPhemeConfig() {
  return {
    enableScheduler:
      process.env.ENABLE_IN_PROCESS_SCHEDULER === 'true' ||
      process.env.ENABLE_PHEME_SCHEDULER === 'true',
    weeklyCadenceHours: process.env.PHEME_WEEKLY_CADENCE_HOURS
      ? parseInt(process.env.PHEME_WEEKLY_CADENCE_HOURS, 10) || 168
      : 168,
    monthlyCadenceHours: process.env.PHEME_MONTHLY_CADENCE_HOURS
      ? parseInt(process.env.PHEME_MONTHLY_CADENCE_HOURS, 10) || 720
      : 720,
    maxSignalsPerSweep: process.env.PHEME_MAX_SIGNALS_PER_SWEEP
      ? parseInt(process.env.PHEME_MAX_SIGNALS_PER_SWEEP, 10) || 5
      : 5,
    maxDossierAgeDays: process.env.PHEME_MAX_DOSSIER_AGE_DAYS
      ? parseInt(process.env.PHEME_MAX_DOSSIER_AGE_DAYS, 10) || 30
      : 30,
    adminUid: process.env.ADMIN_UID || 'default-candidate',
  };
}

const jevConfigSchema = envSchema.pick({
  JEV_API_KEY: true,
  TYPESAFE_API_KEY: true,
  JEV_MODEL: true,
  JEV_TIMEOUT_MS: true,
});

export type JevApiKeySource = 'JEV_API_KEY' | 'TYPESAFE_API_KEY' | 'none';

export function getJevConfig() {
  const primaryKey = process.env.JEV_API_KEY?.trim();
  const fallbackKey = process.env.TYPESAFE_API_KEY?.trim();
  const apiKeySource: JevApiKeySource = primaryKey
    ? 'JEV_API_KEY'
    : fallbackKey
      ? 'TYPESAFE_API_KEY'
      : 'none';
  const resolvedKey = primaryKey || fallbackKey || undefined;

  const parsed = jevConfigSchema.safeParse(process.env);
  if (parsed.success) {
    return {
      apiKey: resolvedKey,
      apiKeySource,
      model: parsed.data.JEV_MODEL || DEFAULT_JEV_MODEL,
      timeoutMs: parsed.data.JEV_TIMEOUT_MS,
    };
  }
  return {
    apiKey: resolvedKey,
    apiKeySource,
    model: process.env.JEV_MODEL || DEFAULT_JEV_MODEL,
    timeoutMs: DEFAULT_JEV_TIMEOUT_MS,
  };
}

export function getLinkCheckerTimeoutMs(): number {
  const raw = process.env.LINK_CHECKER_TIMEOUT_MS;
  if (!raw) return DEFAULT_LINK_CHECKER_TIMEOUT_MS;
  const parsed = parseInt(raw, 10);
  return isNaN(parsed) || parsed < 10 ? DEFAULT_LINK_CHECKER_TIMEOUT_MS : parsed;
}

// Automatically validate on module import in non-test envs
validateEnv();

