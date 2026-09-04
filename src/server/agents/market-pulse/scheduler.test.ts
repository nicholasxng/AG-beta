import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { MarketPulseScheduler } from './scheduler';
import * as marketPulseRunner from './marketPulseRunner';

vi.mock('./marketPulseRunner', () => {
  return {
    runMarketPulseSweep: vi.fn().mockResolvedValue({
      status: 'SUCCESS',
      cadence: 'weekly',
      evaluatedCount: 2,
      passedGateCount: 1,
      persistedCount: 1,
      signals: [],
    }),
  };
});

describe('MarketPulseScheduler (T017)', () => {
  let scheduler: MarketPulseScheduler;

  beforeEach(() => {
    vi.clearAllMocks();
    vi.useFakeTimers();
  });

  afterEach(() => {
    if (scheduler) {
      scheduler.stop();
    }
    vi.useRealTimers();
  });

  it('does not register interval timers when enableScheduler is false', () => {
    scheduler = new MarketPulseScheduler({
      enableScheduler: false,
      weeklyCadenceHours: 168,
      monthlyCadenceHours: 720,
      adminUid: 'user-admin',
    });

    scheduler.start();
    expect(scheduler.isRunning()).toBe(false);

    vi.advanceTimersByTime(168 * 3600 * 1000);
    expect(marketPulseRunner.runMarketPulseSweep).not.toHaveBeenCalled();
  });

  it('starts weekly and monthly intervals when enableScheduler is true', () => {
    scheduler = new MarketPulseScheduler({
      enableScheduler: true,
      weeklyCadenceHours: 1, // 1 hour for testing
      monthlyCadenceHours: 5, // 5 hours for testing
      adminUid: 'user-admin',
    });

    scheduler.start();
    expect(scheduler.isRunning()).toBe(true);

    // Fast-forward 1 hour -> weekly sweep triggered
    vi.advanceTimersByTime(1 * 3600 * 1000);
    expect(marketPulseRunner.runMarketPulseSweep).toHaveBeenCalledWith('user-admin', { cadence: 'weekly' });

    // Fast-forward another 4 hours (total 5 hours) -> monthly sweep triggered
    vi.advanceTimersByTime(4 * 3600 * 1000);
    expect(marketPulseRunner.runMarketPulseSweep).toHaveBeenCalledWith('user-admin', { cadence: 'monthly' });
  });

  it('allows manual immediate sweeps via triggerImmediateSweep', async () => {
    scheduler = new MarketPulseScheduler({
      enableScheduler: false,
      adminUid: 'user-admin',
    });

    const res = await scheduler.triggerImmediateSweep('cand-custom', 'weekly');
    expect(marketPulseRunner.runMarketPulseSweep).toHaveBeenCalledWith('cand-custom', { cadence: 'weekly' });
    expect(res.status).toBe('SUCCESS');
  });

  it('stops running timers cleanly', () => {
    scheduler = new MarketPulseScheduler({
      enableScheduler: true,
      weeklyCadenceHours: 1,
      adminUid: 'user-admin',
    });

    scheduler.start();
    expect(scheduler.isRunning()).toBe(true);

    scheduler.stop();
    expect(scheduler.isRunning()).toBe(false);

    vi.advanceTimersByTime(10 * 3600 * 1000);
    expect(marketPulseRunner.runMarketPulseSweep).not.toHaveBeenCalled();
  });
});
