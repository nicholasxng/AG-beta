import logger from '../logger';

/**
 * Tracks search provider health, trips instantly on HTTP 429 (rate-limited)
 * or when consecutive failures cross a threshold, and provides per-run
 * latching to prevent stampeding exhausted endpoints.
 */
export class ProviderCircuitBreaker {
  private failures: Map<string, number> = new Map();
  private tripped: Set<string> = new Set();
  private threshold: number;

  constructor(threshold = 2) {
    this.threshold = threshold;
  }

  /**
   * Checks if a search provider is available (not tripped).
   */
  isAvailable(provider: string): boolean {
    return !this.tripped.has(provider);
  }

  /**
   * Records a successful provider request, resetting consecutive failure count.
   * Note: In per-run latching semantics, once tripped, a provider remains tripped
   * until explicitly reset via reset().
   */
  recordSuccess(provider: string): void {
    this.failures.set(provider, 0);
  }

  /**
   * Records a provider failure.
   * Instantly trips the circuit on HTTP 429 or when failures reach the threshold.
   */
  recordFailure(provider: string, status?: number): void {
    const count = (this.failures.get(provider) || 0) + 1;
    this.failures.set(provider, count);
    if (status === 429 || count >= this.threshold) {
      this.tripped.add(provider);
      logger.warn(`[CircuitBreaker] Tripped for provider: ${provider}`, {
        failureCount: count,
        status,
      });
    }
  }

  /**
   * Explicitly untrips and clears failures for a provider or all providers.
   * Useful for cross-run cleanup, testing, or explicit recovery.
   */
  reset(provider?: string): void {
    if (provider) {
      this.failures.delete(provider);
      this.tripped.delete(provider);
    } else {
      this.failures.clear();
      this.tripped.clear();
    }
  }

  /**
   * Diagnostic snapshot of all tracked providers and their availability.
   */
  getStatus(): Record<string, { available: boolean; failureCount: number }> {
    const result: Record<string, { available: boolean; failureCount: number }> = {};
    const allProviders = new Set([
      ...this.failures.keys(),
      ...this.tripped.keys(),
    ]);
    for (const p of allProviders) {
      result[p] = {
        available: !this.tripped.has(p),
        failureCount: this.failures.get(p) || 0,
      };
    }
    return result;
  }
}
