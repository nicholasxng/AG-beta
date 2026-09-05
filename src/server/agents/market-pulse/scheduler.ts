import { getPhemeConfig } from '../../config/env';
import { runMarketPulseSweep, type MarketPulseSweepResult } from './marketPulseRunner';
import logger from '../../lib/logger';

export interface MarketPulseSchedulerConfig {
  enableScheduler?: boolean;
  weeklyCadenceHours?: number;
  monthlyCadenceHours?: number;
  adminUid?: string;
}

export class MarketPulseScheduler {
  private config: MarketPulseSchedulerConfig;
  private weeklyTimer: NodeJS.Timeout | null = null;
  private monthlyTimer: NodeJS.Timeout | null = null;
  private running = false;

  constructor(customConfig?: MarketPulseSchedulerConfig) {
    const envConfig = getPhemeConfig();
    this.config = {
      enableScheduler: customConfig?.enableScheduler ?? envConfig.enableScheduler,
      weeklyCadenceHours: customConfig?.weeklyCadenceHours ?? envConfig.weeklyCadenceHours,
      monthlyCadenceHours: customConfig?.monthlyCadenceHours ?? envConfig.monthlyCadenceHours,
      adminUid: customConfig?.adminUid ?? envConfig.adminUid,
    };
  }

  /**
   * Starts background recurring sweep timers if enabled by configuration.
   */
  start(): void {
    if (this.running) {
      logger.warn('[MarketPulseScheduler] Scheduler is already running');
      return;
    }

    if (!this.config.enableScheduler) {
      logger.info('[MarketPulseScheduler] ENABLE_PHEME_SCHEDULER is false, recurring sweep scheduler will not start');
      return;
    }

    this.running = true;
    const weeklyMs = (this.config.weeklyCadenceHours || 168) * 3600 * 1000;
    const monthlyMs = (this.config.monthlyCadenceHours || 720) * 3600 * 1000;
    const targetUid = this.config.adminUid || 'default-candidate';

    logger.info('[MarketPulseScheduler] Starting ambient intelligence sweep scheduler', {
      weeklyCadenceHours: this.config.weeklyCadenceHours,
      monthlyCadenceHours: this.config.monthlyCadenceHours,
      targetUid,
    });

    // Weekly sweep interval (companies)
    this.weeklyTimer = setInterval(async () => {
      logger.info('[MarketPulseScheduler] Firing scheduled weekly ambient sweep', { targetUid });
      try {
        await runMarketPulseSweep(targetUid, { cadence: 'weekly' });
      } catch (err: any) {
        logger.error('[MarketPulseScheduler] Scheduled weekly sweep failed', { error: err.message });
      }
    }, weeklyMs);

    // Monthly sweep interval (curated topics)
    this.monthlyTimer = setInterval(async () => {
      logger.info('[MarketPulseScheduler] Firing scheduled monthly ambient sweep', { targetUid });
      try {
        await runMarketPulseSweep(targetUid, { cadence: 'monthly' });
      } catch (err: any) {
        logger.error('[MarketPulseScheduler] Scheduled monthly sweep failed', { error: err.message });
      }
    }, monthlyMs);
  }

  /**
   * Stops recurring interval timers cleanly.
   */
  stop(): void {
    if (this.weeklyTimer) {
      clearInterval(this.weeklyTimer);
      this.weeklyTimer = null;
    }
    if (this.monthlyTimer) {
      clearInterval(this.monthlyTimer);
      this.monthlyTimer = null;
    }
    this.running = false;
    logger.info('[MarketPulseScheduler] Stopped ambient intelligence sweep scheduler');
  }

  /**
   * Checks if recurring timers are active.
   */
  isRunning(): boolean {
    return this.running;
  }

  /**
   * Triggers an immediate ad-hoc ambient sweep for testing or on-demand execution.
   */
  async triggerImmediateSweep(
    candidateId: string,
    cadence: 'weekly' | 'monthly' = 'weekly'
  ): Promise<MarketPulseSweepResult> {
    logger.info('[MarketPulseScheduler] Triggering immediate ambient sweep', { candidateId, cadence });
    return await runMarketPulseSweep(candidateId, { cadence });
  }
}

export const marketPulseScheduler = new MarketPulseScheduler();
