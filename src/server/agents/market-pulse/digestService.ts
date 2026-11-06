import { acquireLeaseLock, releaseLeaseLock } from '../_agent-kit/leaseLock';
import logger from '../../lib/logger';
import { DigestFeedResponseSchema, type DigestFeedResponse } from './types';
import {
  SIXTEEN_HOURS_MS,
  clampLocalDateToUtcWindow,
  formatStreamResponse,
} from './digestPagination';
import { generateAndPersistEdition, loadPersistedEditions } from './digestEdition';

export const DIGEST_LOCK_DOC_ID = 'lock_daily_digest';
export const DIGEST_LOCK_TTL_MS = 180_000;
export const DEFAULT_POLL_INTERVAL_MS = 500;
export const DEFAULT_MAX_WAIT_MS = 10_000;

export const MAX_CHAT_REFRESHES_PER_DAY = 5;

export class DigestUpstreamUnavailableError extends Error {
  readonly statusCode = 503;
  constructor(
    message = 'Unable to prepare your daily digest right now. Please try again or ask Atlas in chat.'
  ) {
    super(message);
    this.name = 'DigestUpstreamUnavailableError';
  }
}

export type DigestRefreshResult =
  | {
      status: 'refreshed';
      editionId: string;
      addedCount: number;
      focusSummary: string;
      headlines: string[];
    }
  | {
      status: 'rate_limited';
      message: string;
    }
  | {
      status: 'needs_clarification';
      question: string;
      reason: string;
    };


/**
 * Main US1 entry point: returns the candidate's daily news digest stream,
 * generating today's `daily_initial` edition on-demand if none exists for the clamped localDate.
 */
export async function getOrCreateDailyDigest(params: {
  candidateId: string;
  localDate?: string;
  cursor?: string;
  limit?: number;
  pollIntervalMs?: number;
  maxWaitMs?: number;
}): Promise<DigestFeedResponse> {
  const {
    candidateId,
    localDate,
    cursor,
    limit,
    pollIntervalMs = DEFAULT_POLL_INTERVAL_MS,
    maxWaitMs = DEFAULT_MAX_WAIT_MS,
  } = params;

  const targetDate = clampLocalDateToUtcWindow(localDate);
  const existingEditions = await loadPersistedEditions(candidateId);

  // If paginating via cursor, return the next slice immediately from existing editions
  if (cursor) {
    return formatStreamResponse({
      editions: existingEditions,
      cursor,
      limit,
    });
  }

  // Check if a `daily_initial` edition already exists for targetDate
  const hasTodayInitial = existingEditions.some(
    (ed) => ed.calendarDate === targetDate && ed.trigger === 'daily_initial'
  );
  if (hasTodayInitial) {
    return formatStreamResponse({
      editions: existingEditions,
      limit,
    });
  }

  // Acquire per-agent lease lock (`runs/lock_daily_digest`, 60s TTL)
  const lock = await acquireLeaseLock(
    candidateId,
    'pheme-daily-digest',
    DIGEST_LOCK_TTL_MS,
    DIGEST_LOCK_DOC_ID
  );

  if (!lock.acquired) {
    // Poll every pollIntervalMs up to maxWaitMs for the in-flight edition to appear
    const deadline = Date.now() + maxWaitMs;
    while (Date.now() < deadline) {
      await new Promise((resolve) => setTimeout(resolve, pollIntervalMs));
      const polledEditions = await loadPersistedEditions(candidateId);
      const nowHasInitial = polledEditions.some(
        (ed) => ed.calendarDate === targetDate && ed.trigger === 'daily_initial'
      );
      if (nowHasInitial) {
        return formatStreamResponse({
          editions: polledEditions,
          limit,
        });
      }
    }

    // Timeout waiting for lock: fall back to prior editions if any exist
    const fallbackEditions = await loadPersistedEditions(candidateId);
    if (fallbackEditions.length > 0) {
      return formatStreamResponse({
        editions: fallbackEditions,
        limit,
        refreshWarning:
          "Today's digest update is still in progress. Showing your most recent picks.",
      });
    }
    throw new DigestUpstreamUnavailableError();
  }

  try {
    // Double-check after acquiring lock
    const freshEditions = await loadPersistedEditions(candidateId);
    if (
      freshEditions.some(
        (ed) => ed.calendarDate === targetDate && ed.trigger === 'daily_initial'
      )
    ) {
      return formatStreamResponse({
        editions: freshEditions,
        limit,
      });
    }

    const result = await generateAndPersistEdition({
      candidateId,
      calendarDate: targetDate,
      trigger: 'daily_initial',
      existingEditions: freshEditions,
    });

    if (result.kind === 'clarify') {
      if (freshEditions.length > 0) {
        return formatStreamResponse({
          editions: freshEditions,
          limit,
        });
      }
      return DigestFeedResponseSchema.parse({
        status: 'needs_clarification',
        focusSummary: null,
        latestGeneratedAt: null,
        clarifyQuestion: result.question,
        clarifyReason: result.reason,
        articles: [],
        hasMore: false,
        nextCursor: null,
        refreshWarning: null,
      });
    }

    const updatedEditions = [result.edition, ...freshEditions];
    return formatStreamResponse({
      editions: updatedEditions,
      limit,
    });
  } catch (err: any) {
    logger.warn('[DigestService] Upstream error during getOrCreateDailyDigest', {
      candidateId,
      error: err?.message,
    });

    if (existingEditions.length > 0) {
      return formatStreamResponse({
        editions: existingEditions,
        limit,
        refreshWarning:
          "Today's digest update could not be completed right now. Showing your most recent picks.",
      });
    }

    throw new DigestUpstreamUnavailableError();
  } finally {
    if (lock.lockId) {
      await releaseLeaseLock(candidateId, lock.lockId, DIGEST_LOCK_DOC_ID);
    }
  }
}

/**
 * US2 entry point: refreshes the candidate's daily digest via chat tool invocation.
 * Inherits calendarDate from the latest edition if generated within <16h, enforces the
 * 5/day chat_refresh cap, and appends a new edition whose primary articles prepend to the stream.
 */
export async function refreshDailyDigestForCandidate(params: {
  candidateId: string;
  focusHint?: string;
}): Promise<DigestRefreshResult> {
  const { candidateId, focusHint } = params;
  const existingEditions = await loadPersistedEditions(candidateId);

  const nowMs = Date.now();
  const utcDateStr = new Date(nowMs).toISOString().slice(0, 10);
  const latestEdition = existingEditions[0];
  const latestGenMs = latestEdition ? new Date(latestEdition.generatedAt).getTime() : NaN;

  const calendarDate =
    latestEdition && !Number.isNaN(latestGenMs) && nowMs - latestGenMs < SIXTEEN_HOURS_MS
      ? latestEdition.calendarDate
      : utcDateStr;

  const todayRefreshCount = existingEditions.filter(
    (ed) => ed.calendarDate === calendarDate && ed.trigger === 'chat_refresh'
  ).length;

  if (todayRefreshCount >= MAX_CHAT_REFRESHES_PER_DAY) {
    return {
      status: 'rate_limited',
      message:
        'Daily digest refresh limit (5 per day) reached; existing picks remain available in the Digest tab.',
    };
  }

  const lock = await acquireLeaseLock(
    candidateId,
    'pheme-daily-digest',
    DIGEST_LOCK_TTL_MS,
    DIGEST_LOCK_DOC_ID
  );

  if (!lock.acquired) {
    return {
      status: 'rate_limited',
      message: 'A digest update is already in progress. Check the Digest tab in a moment.',
    };
  }

  try {
    const result = await generateAndPersistEdition({
      candidateId,
      calendarDate,
      trigger: 'chat_refresh',
      existingEditions,
      focusHint,
    });

    if (result.kind === 'clarify') {
      return {
        status: 'needs_clarification',
        question: result.question,
        reason: result.reason,
      };
    }

    return {
      status: 'refreshed',
      editionId: result.edition.id,
      addedCount: result.edition.articles.length,
      focusSummary: result.edition.focusSummary,
      headlines: result.edition.articles.map((a) => a.headline),
    };
  } finally {
    if (lock.lockId) {
      await releaseLeaseLock(candidateId, lock.lockId, DIGEST_LOCK_DOC_ID);
    }
  }
}

// Re-export extracted helpers so existing imports from './digestService' stay stable.
export {
  buildTwoTierFlattenedStream,
  clampLocalDateToUtcWindow,
  collectSevenDayCanonicalUrls,
  formatStreamResponse,
  SEVEN_DAYS_MS,
  SEVENTY_TWO_HOURS_MS,
  SIXTEEN_HOURS_MS,
} from './digestPagination';
export { EXA_CIRCUIT_COOLDOWN_MS, resetDigestCircuitBreakerForTests } from './digestRetrieval';
