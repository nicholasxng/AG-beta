import { describe, it, expect, vi, afterEach } from 'vitest';
import { isMockEnv, validateEnv } from './env';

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
});
