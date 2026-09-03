import { describe, it, expect, beforeEach } from 'vitest';
import { ProviderCircuitBreaker } from './circuitBreaker';

describe('ProviderCircuitBreaker', () => {
  let breaker: ProviderCircuitBreaker;

  beforeEach(() => {
    breaker = new ProviderCircuitBreaker(2);
  });

  it('reports provider as available initially', () => {
    expect(breaker.isAvailable('exa')).toBe(true);
    expect(breaker.isAvailable('googleSearch')).toBe(true);
  });

  it('trips circuit when consecutive failures hit threshold', () => {
    breaker.recordFailure('exa');
    expect(breaker.isAvailable('exa')).toBe(true);

    breaker.recordFailure('exa');
    expect(breaker.isAvailable('exa')).toBe(false);
  });

  it('instantly trips circuit on HTTP 429 status regardless of threshold', () => {
    breaker.recordFailure('exa', 429);
    expect(breaker.isAvailable('exa')).toBe(false);
  });

  it('resets failure count on success when not tripped', () => {
    breaker.recordFailure('exa'); // count: 1
    breaker.recordSuccess('exa'); // count: 0

    breaker.recordFailure('exa'); // count: 1 (not tripped yet)
    expect(breaker.isAvailable('exa')).toBe(true);
  });

  it('maintains per-run latching once tripped (recordSuccess does not untrip)', () => {
    breaker.recordFailure('exa', 429);
    expect(breaker.isAvailable('exa')).toBe(false);

    breaker.recordSuccess('exa');
    // Per-run latch invariant: remains tripped
    expect(breaker.isAvailable('exa')).toBe(false);
  });

  it('resets a specific provider via reset(provider)', () => {
    breaker.recordFailure('exa', 429);
    breaker.recordFailure('googleSearch', 429);
    expect(breaker.isAvailable('exa')).toBe(false);
    expect(breaker.isAvailable('googleSearch')).toBe(false);

    breaker.reset('exa');
    expect(breaker.isAvailable('exa')).toBe(true);
    expect(breaker.isAvailable('googleSearch')).toBe(false);
  });

  it('resets all providers via reset()', () => {
    breaker.recordFailure('exa', 429);
    breaker.recordFailure('googleSearch', 429);

    breaker.reset();
    expect(breaker.isAvailable('exa')).toBe(true);
    expect(breaker.isAvailable('googleSearch')).toBe(true);
  });

  it('provides diagnostic status via getStatus()', () => {
    breaker.recordFailure('exa');
    const status = breaker.getStatus();
    expect(status.exa).toEqual({ failureCount: 1, available: true });

    breaker.recordFailure('exa');
    const statusAfterTrip = breaker.getStatus();
    expect(statusAfterTrip.exa).toEqual({ failureCount: 2, available: false });
  });
});
