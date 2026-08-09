import { describe, it, expect, vi, afterEach } from 'vitest';
import { runBackgroundJobs } from './cron';

// Tests: Background jobs execution
describe('runBackgroundJobs', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('runs without throwing errors and logs the starting message', async () => {
    const consoleSpy = vi.spyOn(console, 'log').mockImplementation(() => {});
    const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    await runBackgroundJobs();

    expect(consoleSpy).toHaveBeenCalledWith('[Cron] Running background jobs trigger...');
    expect(consoleErrorSpy).not.toHaveBeenCalled();

    consoleSpy.mockRestore();
    consoleErrorSpy.mockRestore();
  });
});
