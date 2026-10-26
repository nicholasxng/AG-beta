import { describe, it, expect, vi, afterEach } from 'vitest';
import {
  isMockEnv,
  validateEnv,
  getPhemeConfig,
  getJevConfig,
  getLlmModels,
  DEFAULT_JEV_MODEL,
  DEFAULT_JEV_TIMEOUT_MS,
  DEFAULT_LINK_CHECKER_TIMEOUT_MS,
  DEFAULT_GEMINI_PRIMARY_MODEL,
  DEFAULT_GEMINI_FALLBACK_MODEL,
} from './env';

describe('Environment Validator', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  it('returns true for isMockEnv in test mode', () => {
    expect(isMockEnv()).toBe(true);
  });

  it('returns null in test mode (NODE_ENV=test)', () => {
    const result = validateEnv();
    expect(result).toBeNull();
  });

  it('throws in production when required environment variables are missing', async () => {
    vi.stubEnv('NODE_ENV', 'production');
    vi.stubEnv('VITEST', '');
    vi.stubEnv('E2E_MOCK_FIRESTORE', '');
    delete (process.env as any).GEMINI_API_KEY;
    delete (process.env as any).GEMINI_PRIMARY_MODEL;
    delete (process.env as any).GEMINI_FALLBACK_MODEL;

    vi.resetModules();

    await expect(async () => {
      await import('./env');
    }).rejects.toThrow(/Environment validation failed/);
  });

  describe('getPhemeConfig (T004 / HIGH-4)', () => {
    it('returns default operational settings when env vars are unset', () => {
      delete (process.env as any).ENABLE_PHEME_SCHEDULER;
      delete (process.env as any).PHEME_WEEKLY_CADENCE_HOURS;
      delete (process.env as any).PHEME_MONTHLY_CADENCE_HOURS;
      delete (process.env as any).PHEME_MAX_SIGNALS_PER_SWEEP;
      delete (process.env as any).PHEME_MAX_DOSSIER_AGE_DAYS;

      const config = getPhemeConfig();
      expect(config.enableScheduler).toBe(false);
      expect(config.weeklyCadenceHours).toBe(168);
      expect(config.monthlyCadenceHours).toBe(720);
      expect(config.maxSignalsPerSweep).toBe(5);
      expect(config.maxDossierAgeDays).toBe(30);
    });

    it('respects environment overrides when configured', () => {
      vi.stubEnv('ENABLE_PHEME_SCHEDULER', 'true');
      vi.stubEnv('PHEME_WEEKLY_CADENCE_HOURS', '24');
      vi.stubEnv('PHEME_MONTHLY_CADENCE_HOURS', '100');
      vi.stubEnv('PHEME_MAX_SIGNALS_PER_SWEEP', '10');
      vi.stubEnv('PHEME_MAX_DOSSIER_AGE_DAYS', '14');

      const config = getPhemeConfig();
      expect(config.enableScheduler).toBe(true);
      expect(config.weeklyCadenceHours).toBe(24);
      expect(config.monthlyCadenceHours).toBe(100);
      expect(config.maxSignalsPerSweep).toBe(10);
      expect(config.maxDossierAgeDays).toBe(14);
    });
  });

  describe('getJevConfig (T001 / AGY-239 & T046 / AGY-294)', () => {
    it('exports expected default constants', () => {
      expect(DEFAULT_JEV_MODEL).toBe('jev-latest');
      expect(DEFAULT_JEV_TIMEOUT_MS).toBe(1500);
      expect(DEFAULT_LINK_CHECKER_TIMEOUT_MS).toBe(3000);
    });

    it('returns default Jev settings when env vars are unset', () => {
      delete (process.env as any).JEV_API_KEY;
      delete (process.env as any).TYPESAFE_API_KEY;
      delete (process.env as any).JEV_MODEL;
      delete (process.env as any).JEV_TIMEOUT_MS;

      const config = getJevConfig();
      expect(config.apiKey).toBeUndefined();
      expect(config.apiKeySource).toBe('none');
      expect(config.model).toBe('jev-latest');
      expect(config.timeoutMs).toBe(1500);
    });

    it('reads primary JEV_API_KEY and sets apiKeySource to JEV_API_KEY', () => {
      delete (process.env as any).TYPESAFE_API_KEY;
      vi.stubEnv('JEV_API_KEY', 'jev-primary-secret-key');
      vi.stubEnv('JEV_MODEL', 'jev-fast');
      vi.stubEnv('JEV_TIMEOUT_MS', '2000');

      const config = getJevConfig();
      expect(config.apiKey).toBe('jev-primary-secret-key');
      expect(config.apiKeySource).toBe('JEV_API_KEY');
      expect(config.model).toBe('jev-fast');
      expect(config.timeoutMs).toBe(2000);
    });

    it('falls back to deprecated TYPESAFE_API_KEY when JEV_API_KEY is unset', () => {
      delete (process.env as any).JEV_API_KEY;
      vi.stubEnv('TYPESAFE_API_KEY', 'ts-fallback-secret-key');

      const config = getJevConfig();
      expect(config.apiKey).toBe('ts-fallback-secret-key');
      expect(config.apiKeySource).toBe('TYPESAFE_API_KEY');
    });

    it('prefers JEV_API_KEY when both JEV_API_KEY and TYPESAFE_API_KEY are set', () => {
      vi.stubEnv('JEV_API_KEY', 'jev-primary-winner');
      vi.stubEnv('TYPESAFE_API_KEY', 'ts-fallback-loser');

      const config = getJevConfig();
      expect(config.apiKey).toBe('jev-primary-winner');
      expect(config.apiKeySource).toBe('JEV_API_KEY');
    });
  });

  describe('getLlmModels (model selection single source of truth)', () => {
    it('falls back to the centralized defaults when env vars are unset', () => {
      vi.stubEnv('GEMINI_PRIMARY_MODEL', '');
      vi.stubEnv('GEMINI_FALLBACK_MODEL', '');
      vi.stubEnv('GEMINI_GROUNDING_MODEL', '');

      expect(getLlmModels()).toEqual({
        primary: DEFAULT_GEMINI_PRIMARY_MODEL,
        fallback: DEFAULT_GEMINI_FALLBACK_MODEL,
        grounding: DEFAULT_GEMINI_PRIMARY_MODEL,
      });
    });

    it('reads model selection from the environment', () => {
      vi.stubEnv('GEMINI_PRIMARY_MODEL', 'env-primary');
      vi.stubEnv('GEMINI_FALLBACK_MODEL', 'env-fallback');
      vi.stubEnv('GEMINI_GROUNDING_MODEL', 'env-grounding');

      expect(getLlmModels()).toEqual({
        primary: 'env-primary',
        fallback: 'env-fallback',
        grounding: 'env-grounding',
      });
    });

    it('derives grounding from the primary model when GEMINI_GROUNDING_MODEL is unset', () => {
      vi.stubEnv('GEMINI_PRIMARY_MODEL', 'env-primary');
      vi.stubEnv('GEMINI_GROUNDING_MODEL', '');

      expect(getLlmModels().grounding).toBe('env-primary');
    });

    it('prefers explicit overrides over environment values', () => {
      vi.stubEnv('GEMINI_PRIMARY_MODEL', 'env-primary');
      vi.stubEnv('GEMINI_FALLBACK_MODEL', 'env-fallback');

      expect(
        getLlmModels({
          primary: 'override-primary',
          fallback: 'override-fallback',
          grounding: 'override-grounding',
        }),
      ).toEqual({
        primary: 'override-primary',
        fallback: 'override-fallback',
        grounding: 'override-grounding',
      });
    });
  });
});
