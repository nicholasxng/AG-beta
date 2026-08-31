import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest';

// Tests: Coverage for logger configuration and environment-specific formatting
describe('Logger', () => {
  beforeEach(() => {
    vi.resetModules();
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('initializes with default settings', async () => {
    const { default: logger } = await import('./logger');
    expect(logger.level).toBe('info');
    expect(logger.defaultMeta).toEqual({ service: 'ai-agy-backend' });
  });

  it('configures production logging format when NODE_ENV is production', async () => {
    vi.stubEnv('NODE_ENV', 'production');
    const { default: logger } = await import('./logger');
    expect(logger.level).toBe('info');
  });

  it('configures JSON logging format when JSON_LOG is true', async () => {
    vi.stubEnv('JSON_LOG', 'true');
    vi.stubEnv('LOG_LEVEL', 'debug');
    const { default: logger } = await import('./logger');
    expect(logger.level).toBe('debug');
  });
});
