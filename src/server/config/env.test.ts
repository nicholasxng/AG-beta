import { describe, it, expect, vi, afterEach } from 'vitest';
import {
  isMockEnv,
  validateEnv,
  getPhemeConfig,
  getJevConfig,
  getLlmModels,
  getLlmProviderConfig,
  resolveLlmProviderConfig,
  DEFAULT_JEV_MODEL,
  DEFAULT_JEV_TIMEOUT_MS,
  DEFAULT_LINK_CHECKER_TIMEOUT_MS,
  DEFAULT_GEMINI_PRIMARY_MODEL,
  DEFAULT_GEMINI_FALLBACK_MODEL,
  DEFAULT_GEMINI_GROUNDING_MODEL,
  DEFAULT_OPENCODE_BASE_URL,
  DEFAULT_OPENCODE_USER_AGENT,
  DEFAULT_RESUME_MIN_TEXT_CHARS,
  resolveGroundingConfig,
  getGroundingConfig,
  resolveResumeMinTextChars,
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

  it('throws in production when the OpenCode completion pair is missing', async () => {
    vi.stubEnv('NODE_ENV', 'production');
    vi.stubEnv('VITEST', '');
    vi.stubEnv('E2E_MOCK_FIRESTORE', '');
    vi.stubEnv('LLM_PROVIDER', 'opencode');
    delete (process.env as any).OPENCODE_API_KEY;
    delete (process.env as any).OPENCODE_PRIMARY_MODEL;

    vi.resetModules();

    await expect(async () => {
      await import('./env');
    }).rejects.toThrow(/OPENCODE_API_KEY/);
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
    it('resolves OpenCode models when no legacy provider is selected', () => {
      vi.stubEnv('LLM_PROVIDER', 'opencode');
      vi.stubEnv('OPENCODE_PRIMARY_MODEL', 'oc-primary');
      vi.stubEnv('OPENCODE_FALLBACK_MODEL', 'oc-fallback');
      vi.stubEnv('GEMINI_GROUNDING_MODEL', 'grounding-model');

      expect(getLlmModels()).toEqual({
        primary: 'oc-primary',
        fallback: 'oc-fallback',
        grounding: 'grounding-model',
      });
    });

    it('resolves legacy Gemini models only when LLM_PROVIDER=gemini is explicit', () => {
      vi.stubEnv('LLM_PROVIDER', 'gemini');
      vi.stubEnv('GEMINI_PRIMARY_MODEL', 'gem-primary');
      vi.stubEnv('GEMINI_FALLBACK_MODEL', 'gem-fallback');
      vi.stubEnv('GEMINI_GROUNDING_MODEL', 'gem-grounding');

      expect(getLlmModels()).toEqual({
        primary: 'gem-primary',
        fallback: 'gem-fallback',
        grounding: 'gem-grounding',
      });
    });

    it('keeps grounding independent of the legacy Gemini completion vars', () => {
      vi.stubEnv('LLM_PROVIDER', 'opencode');
      vi.stubEnv('OPENCODE_PRIMARY_MODEL', 'oc-primary');
      vi.stubEnv('GEMINI_PRIMARY_MODEL', 'legacy-primary');
      vi.stubEnv('GEMINI_GROUNDING_MODEL', '');

      expect(getLlmModels().grounding).toBe(DEFAULT_GEMINI_GROUNDING_MODEL);
    });

    it('prefers explicit overrides over environment values', () => {
      vi.stubEnv('LLM_PROVIDER', 'opencode');
      vi.stubEnv('OPENCODE_PRIMARY_MODEL', 'env-primary');
      vi.stubEnv('OPENCODE_FALLBACK_MODEL', 'env-fallback');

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

  describe('resolveLlmProviderConfig (completion provider resolution)', () => {
    const openCodeEnv = {
      LLM_PROVIDER: 'opencode',
      OPENCODE_API_KEY: 'oc-test-key',
      OPENCODE_PRIMARY_MODEL: 'deepseek-v4.1-flash',
      OPENCODE_FALLBACK_MODEL: 'glm-5.3-flash',
    };

    it('defaults to OpenCode, never Gemini, when OpenCode vars are unset', () => {
      const config = resolveLlmProviderConfig({});

      expect(config.provider).toBe('opencode');
      expect(config.openCodeApiKey).toBeUndefined();
      expect(config.openCodeBaseUrl).toBe(DEFAULT_OPENCODE_BASE_URL);
      expect(config.openCodeUserAgent).toBe(DEFAULT_OPENCODE_USER_AGENT);
      expect(config.primary).toBe('');
      expect(config.fallback).toBe('');
      expect(config.grounding).toBe(DEFAULT_GEMINI_GROUNDING_MODEL);
      expect(config.resumeMinTextChars).toBe(DEFAULT_RESUME_MIN_TEXT_CHARS);
      expect(config).not.toHaveProperty('geminiBackupPrimary');
      expect(config).not.toHaveProperty('geminiBackupFallback');
    });

    it('activates OpenCode with env-driven models', () => {
      const config = resolveLlmProviderConfig(openCodeEnv);

      expect(config.provider).toBe('opencode');
      expect(config.openCodeApiKey).toBe('oc-test-key');
      expect(config.primary).toBe('deepseek-v4.1-flash');
      expect(config.fallback).toBe('glm-5.3-flash');
      expect(config.grounding).toBe(DEFAULT_GEMINI_GROUNDING_MODEL);
    });

    it('auto-selects OpenCode when LLM_PROVIDER is unset but both OpenCode vars are present', () => {
      const config = resolveLlmProviderConfig({
        OPENCODE_API_KEY: 'oc-test-key',
        OPENCODE_PRIMARY_MODEL: 'deepseek-v4.1-flash',
      });

      expect(config.provider).toBe('opencode');
    });

    it('falls back to the OpenCode primary model when OPENCODE_FALLBACK_MODEL is unset', () => {
      const config = resolveLlmProviderConfig({
        LLM_PROVIDER: 'opencode',
        OPENCODE_API_KEY: 'oc-test-key',
        OPENCODE_PRIMARY_MODEL: 'deepseek-v4.1-flash',
      });

      expect(config.fallback).toBe('deepseek-v4.1-flash');
    });

    it('stays on OpenCode when credentials are missing (no implicit Gemini degrade)', () => {
      const config = resolveLlmProviderConfig({ LLM_PROVIDER: 'opencode' });

      expect(config.provider).toBe('opencode');
      expect(config.primary).toBe('');
      expect(config.fallback).toBe('');
    });

    it('respects explicit LLM_PROVIDER=gemini even when OpenCode vars are configured', () => {
      const config = resolveLlmProviderConfig({ ...openCodeEnv, LLM_PROVIDER: 'gemini' });

      expect(config.provider).toBe('gemini');
      expect(config.primary).toBe(DEFAULT_GEMINI_PRIMARY_MODEL);
      expect(config.fallback).toBe(DEFAULT_GEMINI_FALLBACK_MODEL);
    });

    it('strips trailing slashes from OPENCODE_BASE_URL and honors overrides', () => {
      const config = resolveLlmProviderConfig({
        ...openCodeEnv,
        OPENCODE_BASE_URL: 'https://example.test/v1///',
        OPENCODE_USER_AGENT: 'custom-agent/9.9.9',
        RESUME_MIN_TEXT_CHARS: '250',
      });

      expect(config.openCodeBaseUrl).toBe('https://example.test/v1');
      expect(config.openCodeUserAgent).toBe('custom-agent/9.9.9');
      expect(config.resumeMinTextChars).toBe(250);
    });

    it('prefers RESUME_MIN_TEXT_CHARS and honours the legacy OCR alias', () => {
      expect(
        resolveLlmProviderConfig({ RESUME_MIN_TEXT_CHARS: '220', RESUME_OCR_MIN_CHARS: '300' })
          .resumeMinTextChars,
      ).toBe(220);
      expect(resolveLlmProviderConfig({ RESUME_OCR_MIN_CHARS: '300' }).resumeMinTextChars).toBe(300);
      expect(resolveResumeMinTextChars({ RESUME_OCR_MIN_CHARS: '0' })).toBe(
        DEFAULT_RESUME_MIN_TEXT_CHARS,
      );
      expect(resolveResumeMinTextChars({ RESUME_MIN_TEXT_CHARS: 'abc' })).toBe(
        DEFAULT_RESUME_MIN_TEXT_CHARS,
      );
    });

    it('getGroundingConfig prefers GEMINI_GROUNDING_API_KEY and the grounding model', () => {
      vi.stubEnv('GEMINI_GROUNDING_API_KEY', 'grounding-key');
      vi.stubEnv('GEMINI_GROUNDING_MODEL', 'grounding-model');

      expect(getGroundingConfig()).toEqual({
        apiKey: 'grounding-key',
        model: 'grounding-model',
      });
    });

    it('getGroundingConfig uses the test-mode mock when the key is absent', () => {
      vi.stubEnv('GEMINI_GROUNDING_API_KEY', '');
      vi.stubEnv('NODE_ENV', 'test');

      expect(getGroundingConfig().apiKey).toBe('mock-grounding-key');
    });

    it('getGroundingConfig fails loudly outside test mode', () => {
      expect(() =>
        resolveGroundingConfig({ NODE_ENV: 'production' }, {}, { allowTestMock: false }),
      ).toThrow(/GEMINI_GROUNDING_API_KEY/);
    });

    it('does not let the E2E mock flag bypass grounding in production', () => {
      expect(() =>
        resolveGroundingConfig({ NODE_ENV: 'production', E2E_MOCK_FIRESTORE: 'true' }),
      ).toThrow(/GEMINI_GROUNDING_API_KEY/);
    });

    it('getLlmProviderConfig resolves from the live process environment', () => {
      vi.stubEnv('LLM_PROVIDER', 'opencode');
      vi.stubEnv('OPENCODE_API_KEY', 'oc-live-key');
      vi.stubEnv('OPENCODE_PRIMARY_MODEL', 'oc-live-primary');

      const config = getLlmProviderConfig();
      expect(config.provider).toBe('opencode');
      expect(config.openCodeApiKey).toBe('oc-live-key');
      expect(config.primary).toBe('oc-live-primary');
    });
  });
});
