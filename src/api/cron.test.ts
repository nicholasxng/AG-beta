import { describe, it, expect, vi, afterEach } from 'vitest';
import * as cron from './cron.js';

// Tests: Background job scheduler entry point and error handling
describe('cron', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('logs when background jobs are triggered', async () => {
    const consoleLogSpy = vi.spyOn(console, 'log').mockImplementation(() => {});

    await cron.runBackgroundJobs();

    expect(consoleLogSpy).toHaveBeenCalledWith('[Cron] Running background jobs trigger...');
    consoleLogSpy.mockRestore();
  });
});
