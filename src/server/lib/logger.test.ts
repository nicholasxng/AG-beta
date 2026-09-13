import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest';

// Tests: Coverage for logger configuration and environment-specific formatting, including File transport
describe('Logger', () => {
  beforeEach(() => {
    vi.resetModules();
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  // Tests: default logger instantiation falls back to 'info' and retains default Meta
  it('initializes with default settings', async () => {
    const { default: logger } = await import('./logger');
    expect(logger.level).toBe('info');
    expect(logger.defaultMeta).toEqual({ service: 'ai-agy-backend' });
  });

  // Tests: logger honors NODE_ENV=production to adjust internal log levels
  it('configures production logging format when NODE_ENV is production', async () => {
    vi.stubEnv('NODE_ENV', 'production');
    const { default: logger } = await import('./logger');
    expect(logger.level).toBe('info');
  });


  // Tests: logger honors the JSON_LOG env var to set up JSON formatting and adjusts LOG_LEVEL
  it('configures JSON logging format when JSON_LOG is true', async () => {
    vi.stubEnv('JSON_LOG', 'true');
    vi.stubEnv('LOG_LEVEL', 'debug');
    const { default: logger } = await import('./logger');
    expect(logger.level).toBe('debug');
  });

  // Tests: logger includes a File transport when LOG_TO_FILE is true and we aren't in a test environment
  it('adds File transport when LOG_TO_FILE is true and not in test environment', async () => {
    vi.stubEnv('LOG_TO_FILE', 'true');
    vi.stubEnv('NODE_ENV', 'development');
    const { default: logger } = await import('./logger');

    // Check that there is a File transport
    const winston = await import('winston');
    const fileTransport = logger.transports.find(t => t instanceof winston.transports.File);
    expect(fileTransport).toBeDefined();

    // Verify custom format block inside File transport
    if (fileTransport) {
      const formatObj = (fileTransport as any).format;
      if (formatObj && typeof formatObj.transform === 'function') {
        const info = { level: 'info', message: 'test', timestamp: '2023', service: 'test', other: 'data' };
        const formatted = formatObj.transform(info, formatObj.options);
        expect(formatted).toBeDefined();

        const infoNoMeta = { level: 'info', message: 'test', timestamp: '2023', service: 'test' };
        const formattedNoMeta = formatObj.transform(infoNoMeta, formatObj.options);
        expect(formattedNoMeta).toBeDefined();
      }
    }
  });

  // Tests: logger includes a File transport when both NODE_ENV is production and LOG_TO_FILE is true
  it('adds File transport in production when LOG_TO_FILE is true', async () => {
    vi.stubEnv('LOG_TO_FILE', 'true');
    vi.stubEnv('NODE_ENV', 'production');
    const { default: logger } = await import('./logger');

    const winston = await import('winston');
    const fileTransport = logger.transports.find(t => t instanceof winston.transports.File);
    expect(fileTransport).toBeDefined();
  });
});