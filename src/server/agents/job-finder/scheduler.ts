import { runJobDiscovery } from './jobFinderRunner';
import { findActiveCandidatesWithBriefs } from './contextSource';
import { getJobDiscoveryConfig } from '../../config/env';
import logger from '../../lib/logger';

let intervalHandle: NodeJS.Timeout | null = null;

async function executeCandidateDiscovery(candidateId: string): Promise<void> {
  try {
    const result = await runJobDiscovery(candidateId, { forceRun: false });
    if (result.diagnostics?.skippedReason === 'ALREADY_EXECUTED_TODAY') {
      logger.debug('[DiscoveryScheduler] Run skipped: already executed today', { candidateId });
    } else {
      logger.info('[DiscoveryScheduler] Scheduled discovery completed', {
        candidateId,
        status: result.status,
        jobsPersisted: result.jobsPersistedCount,
      });
    }
  } catch (error: any) {
    if (error.message && error.message.includes('ACTIVE_LOCK_HELD')) {
      logger.warn('[DiscoveryScheduler] Lock already held by active run', { candidateId });
    } else {
      logger.error('[DiscoveryScheduler] Scheduled discovery failed', {
        candidateId,
        error: error.message,
      });
    }
  }
}

/**
 * Checks and triggers daily discovery run if the schedule criteria match.
 * If targetCandidateId and ADMIN_UID are omitted, executes a sweep across all active accounts with Search Briefs.
 */
export async function checkAndTriggerDiscovery(targetCandidateId?: string): Promise<void> {
  const config = getJobDiscoveryConfig();
  const candidateId = targetCandidateId || (process.env.ADMIN_UID ? config.adminUid : undefined);

  if (!candidateId) {
    logger.info('[DiscoveryScheduler] Executing multi-candidate discovery sweep');
    const activeCandidates = await findActiveCandidatesWithBriefs();
    for (const uid of activeCandidates) {
      await executeCandidateDiscovery(uid);
    }
    return;
  }

  const now = new Date();
  const currentHourUTC = now.getUTCHours();
  const targetHourUTC = config.dailyHourUtc;

  logger.debug('[DiscoveryScheduler] Checking scheduled run criteria', {
    candidateId,
    currentHourUTC,
    targetHourUTC,
  });

  await executeCandidateDiscovery(candidateId);
}

/**
 * Initializes the in-process daily scheduler loop and executes an on-boot catch-up check.
 */
export function initDailyJobDiscoveryScheduler(candidateId?: string): NodeJS.Timeout | null {
  if (process.env.NODE_ENV === 'test' || process.env.VITEST === 'true') {
    return null;
  }

  const config = getJobDiscoveryConfig();
  const targetUid = candidateId || (process.env.ADMIN_UID ? config.adminUid : undefined);
  logger.info('[DiscoveryScheduler] Initializing in-process daily discovery scheduler', {
    targetUid: targetUid || 'ALL_ACTIVE_ACCOUNTS (SWEEP)',
    targetHourUTC: config.dailyHourUtc,
  });

  // 1. On-boot catch-up run (non-blocking in production, or when explicitly enabled in dev)
  const shouldRunBootSweep =
    process.env.NODE_ENV === 'production' || config.enableDevBootSweep;

  if (shouldRunBootSweep) {
    checkAndTriggerDiscovery(targetUid).catch((err) => {
      logger.error('[DiscoveryScheduler] On-boot catchup trigger error', { error: err?.message });
    });
  } else {
    logger.info(
      '[DiscoveryScheduler] Skipping on-boot catchup sweep in development mode to conserve API quota (set ENABLE_DEV_BOOT_SWEEP=true to override)',
    );
  }

  // 2. Periodic interval check every 30 minutes
  if (intervalHandle) {
    clearInterval(intervalHandle);
  }

  intervalHandle = setInterval(() => {
    const now = new Date();
    if (now.getUTCHours() === config.dailyHourUtc) {
      checkAndTriggerDiscovery(targetUid).catch((err) => {
        logger.error('[DiscoveryScheduler] Interval trigger error', { error: err?.message });
      });
    }
  }, 30 * 60 * 1000);

  return intervalHandle;
}

/**
 * Stops the scheduler (for graceful shutdown or test teardown).
 */
export function stopDailyJobDiscoveryScheduler(): void {
  if (intervalHandle) {
    clearInterval(intervalHandle);
    intervalHandle = null;
  }
}
