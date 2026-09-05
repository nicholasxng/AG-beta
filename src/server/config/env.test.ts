import { describe, it, expect, vi, afterEach } from 'vitest';
import { isMockEnv, validateEnv, getPhemeConfig } from './env';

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
});
