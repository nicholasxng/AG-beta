import { randomUUID } from 'crypto';
import { adminDb, getChatHistoryAdmin } from '../../api/lib/firestore-admin';
import { acquireLeaseLock, releaseLeaseLock } from '../_agent-kit/leaseLock';
import { PhemeContextSource } from './contextSource';
import { searchWithExa, ProviderCircuitBreaker } from '../../lib/search';
import type { ExaSearchResult } from '../../lib/search/types';
import logger from '../../lib/logger';
import {
  briefToDigestQueries,
  curateDigestArticles,
  filterAndDedupeSources,
  interpretDigestBrief,
  sanitizeChatTranscriptForDigest,
  type RawDigestChatMessage,
} from './digestBrief';
import {
  DailyDigestEditionSchema,
  DigestFeedResponseSchema,
  type DailyDigestEdition,
  type DigestArticleItem,
  type DigestFeedResponse,
} from './types';

export const DIGEST_LOCK_DOC_ID = 'lock_daily_digest';
export const DIGEST_LOCK_TTL_MS = 60_000;
export const DEFAULT_POLL_INTERVAL_MS = 500;
export const DEFAULT_MAX_WAIT_MS = 10_000;
export const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;
export const SEVENTY_TWO_HOURS_MS = 72 * 60 * 60 * 1000;
export const SIXTEEN_HOURS_MS = 16 * 60 * 60 * 1000;
export const MAX_CHAT_REFRESHES_PER_DAY = 5;
export const EXA_CIRCUIT_COOLDOWN_MS = 5 * 60 * 1000;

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

const digestCircuitBreaker = new ProviderCircuitBreaker(3);
let digestCircuitTrippedAt: number | null = null;

export function resetDigestCircuitBreakerForTests(): void {
  digestCircuitBreaker.reset('exa');
  digestCircuitTrippedAt = null;
}

function isDigestCircuitOpen(): boolean {
  if (digestCircuitBreaker.isAvailable('exa')) {
    return false;
  }
  if (
    digestCircuitTrippedAt !== null &&
    Date.now() - digestCircuitTrippedAt >= EXA_CIRCUIT_COOLDOWN_MS
  ) {
    digestCircuitBreaker.reset('exa');
    digestCircuitTrippedAt = null;
    return false;
  }
  return true;
}

function recordDigestExaFailure(status?: number): void {
  digestCircuitBreaker.recordFailure('exa', status);
  if (!digestCircuitBreaker.isAvailable('exa') && digestCircuitTrippedAt === null) {
    digestCircuitTrippedAt = Date.now();
  }
}

function recordDigestExaSuccess(): void {
  digestCircuitBreaker.recordSuccess('exa');
}

/**
 * Clamps client-provided YYYY-MM-DD localDate to within ±1 day of server UTC date.
 * Defaults to server UTC date if omitted, malformed, or outside ±1 day.
 */
export function clampLocalDateToUtcWindow(localDate?: string, now: Date = new Date()): string {
  const utcDateStr = now.toISOString().slice(0, 10);
  if (!localDate || !/^\d{4}-\d{2}-\d{2}$/.test(localDate.trim())) {
    return utcDateStr;
  }

  const parsedClientMs = Date.parse(`${localDate.trim()}T00:00:00.000Z`);
  const parsedServerUtcMs = Date.parse(`${utcDateStr}T00:00:00.000Z`);
  if (Number.isNaN(parsedClientMs) || Number.isNaN(parsedServerUtcMs)) {
    return utcDateStr;
  }

  const diffDays = Math.abs(parsedClientMs - parsedServerUtcMs) / (24 * 60 * 60 * 1000);
  if (diffDays <= 1) {
    return localDate.trim();
  }
  return utcDateStr;
}

async function loadPersistedEditions(candidateId: string): Promise<DailyDigestEdition[]> {
  try {
    const colRef = adminDb.collection(`user_profiles/${candidateId}/daily_digests`);
    const snap = await colRef.get();
    if (!snap || snap.empty || !Array.isArray(snap.docs)) {
      return [];
    }

    const editions: DailyDigestEdition[] = [];
    for (const doc of snap.docs) {
      const data = doc.data();
      if (!data) continue;
      const parsed = DailyDigestEditionSchema.safeParse({
        id: doc.id,
        ...data,
      });
      if (parsed.success) {
        editions.push(parsed.data);
      }
    }

    editions.sort(
      (a, b) => new Date(b.generatedAt).getTime() - new Date(a.generatedAt).getTime()
    );
    return editions;
  } catch (err) {
    logger.warn('[DigestService] Failed to load persisted editions', { candidateId, err });
    return [];
  }
}

/**
 * Collects all canonicalUrls surfaced in BOTH primary `articles` and `overflowArticles`
 * across editions generated within the last 7 days (SC-005).
 */
export function collectSevenDayCanonicalUrls(
  editions: DailyDigestEdition[],
  nowMs: number = Date.now()
): Set<string> {
  const seen = new Set<string>();
  for (const ed of editions) {
    const genMs = new Date(ed.generatedAt).getTime();
    if (Number.isNaN(genMs) || nowMs - genMs > SEVEN_DAYS_MS) {
      continue;
    }
    for (const item of ed.articles || []) {
      if (item.canonicalUrl) seen.add(item.canonicalUrl);
    }
    for (const item of ed.overflowArticles || []) {
      if (item.canonicalUrl) seen.add(item.canonicalUrl);
    }
  }
  return seen;
}

/**
 * Builds the canonical two-tier flattened stream from persisted editions:
 * - Tier 1: All `edition.articles` ordered by `edition.generatedAt DESC`, deduplicated by canonicalUrl.
 * - Tier 2: All `edition.overflowArticles` ordered by `edition.generatedAt DESC`, excluding any canonicalUrl in Tier 1.
 */
export function buildTwoTierFlattenedStream(
  editions: DailyDigestEdition[],
  nowMs: number = Date.now()
): {
  fullStream: DigestArticleItem[];
  initial72hStream: DigestArticleItem[];
} {
  const ordered = [...editions].sort(
    (a, b) => new Date(b.generatedAt).getTime() - new Date(a.generatedAt).getTime()
  );

  const seenCanonical = new Set<string>();
  const tier1: DigestArticleItem[] = [];
  const initial72hStream: DigestArticleItem[] = [];

  for (const ed of ordered) {
    const edMs = new Date(ed.generatedAt).getTime();
    const isWithin72h = !Number.isNaN(edMs) && nowMs - edMs <= SEVENTY_TWO_HOURS_MS;

    for (const art of ed.articles || []) {
      if (!art.canonicalUrl || seenCanonical.has(art.canonicalUrl)) continue;
      seenCanonical.add(art.canonicalUrl);
      tier1.push(art);
      if (isWithin72h) {
        initial72hStream.push(art);
      }
    }
  }

  const tier2: DigestArticleItem[] = [];
  for (const ed of ordered) {
    for (const art of ed.overflowArticles || []) {
      if (!art.canonicalUrl || seenCanonical.has(art.canonicalUrl)) continue;
      seenCanonical.add(art.canonicalUrl);
      tier2.push(art);
    }
  }

  // If no Tier 1 articles fell within 72h (e.g. returning after >3 days with a fallback),
  // surface the most recent Tier 1 articles so the fallback stream is never blank when editions exist.
  const effectiveInitial =
    initial72hStream.length > 0 ? initial72hStream : tier1.slice(0, 6);

  return {
    fullStream: [...tier1, ...tier2],
    initial72hStream: effectiveInitial,
  };
}

function formatStreamResponse(params: {
  editions: DailyDigestEdition[];
  cursor?: string;
  limit?: number;
  refreshWarning?: string | null;
}): DigestFeedResponse {
  const { editions, cursor, limit, refreshWarning = null } = params;
  const ordered = [...editions].sort(
    (a, b) => new Date(b.generatedAt).getTime() - new Date(a.generatedAt).getTime()
  );

  const latestEdition = ordered[0] ?? null;
  const { fullStream, initial72hStream } = buildTwoTierFlattenedStream(ordered);

  if (cursor) {
    const pageLimit = Math.min(Math.max(limit ?? 6, 1), 20);
    const cursorIdx = fullStream.findIndex((item) => item.id === cursor);
    const startIdx = cursorIdx >= 0 ? cursorIdx + 1 : initial72hStream.length;
    const slice = fullStream.slice(startIdx, startIdx + pageLimit);
    const hasMore = startIdx + slice.length < fullStream.length;
    const nextCursor = slice.length > 0 ? slice[slice.length - 1].id : null;

    return DigestFeedResponseSchema.parse({
      status: 'ready',
      focusSummary: latestEdition?.focusSummary ?? null,
      latestGeneratedAt: latestEdition?.generatedAt ?? null,
      articles: slice,
      hasMore,
      nextCursor: hasMore ? nextCursor : null,
      refreshWarning,
    });
  }

  const initialLimit = Math.min(Math.max(limit ?? 12, 1), 20);
  const initialSlice = initial72hStream.slice(0, initialLimit);
  const hasMore = fullStream.length > initialSlice.length;
  const nextCursor = initialSlice.length > 0 ? initialSlice[initialSlice.length - 1].id : null;

  return DigestFeedResponseSchema.parse({
    status: 'ready',
    focusSummary: latestEdition?.focusSummary ?? null,
    latestGeneratedAt: latestEdition?.generatedAt ?? null,
    articles: initialSlice,
    hasMore,
    nextCursor: hasMore ? nextCursor : null,
    refreshWarning,
  });
}

function buildE2eMockExaResults(calendarDate: string, seed = 'initial'): ExaSearchResult[] {
  const nowIso = new Date().toISOString();
  return [
    {
      id: `e2e-${seed}-1`,
      url: `https://arstechnica.com/ai/cluster-program-management-${calendarDate}-${seed}`,
      title: 'How AI Labs Coordinate Multi-Cluster Infrastructure Programs',
      text: 'Fast-growing AI labs are centralizing technical program management across GPU cluster networking, scheduling, and capacity engineering teams.',
      publishedDate: nowIso,
    },
    {
      id: `e2e-${seed}-2`,
      url: `https://theinformation.com/articles/cloud-finops-governance-${calendarDate}-${seed}`,
      title: 'Cloud FinOps Telemetry Reshapes AI Workload Capacity Planning',
      text: 'Engineering leaders are pairing unit-cost telemetry with reserved capacity governance to keep inference latency and spend predictable.',
      publishedDate: nowIso,
    },
    {
      id: `e2e-${seed}-3`,
      url: `https://semafor.com/article/platform-engineering-hiring-${calendarDate}-${seed}`,
      title: 'Platform Engineering Teams Prioritize Distributed Systems Reliability',
      text: 'Enterprise and growth-stage technology companies are expanding senior platform and infrastructure leadership roles across North America.',
      publishedDate: nowIso,
    },
    {
      id: `e2e-${seed}-4`,
      url: `https://wired.com/story/open-weights-enterprise-adoption-${calendarDate}-${seed}`,
      title: 'Enterprise Adoption of Open-Weight Models Drives Custom Infra Demand',
      text: 'Organizations deploying fine-tuned open-weight models in production are investing in dedicated internal developer platforms and observability.',
      publishedDate: nowIso,
    },
    {
      id: `e2e-${seed}-5`,
      url: `https://register.com/2026/interconnect-standards-ai-${calendarDate}-${seed}`,
      title: 'Next-Generation Interconnect Standards Target AI Training Bottlenecks',
      text: 'Hardware and cloud vendors are collaborating on open interconnect specifications to reduce tail latency in distributed training runs.',
      publishedDate: nowIso,
    },
    {
      id: `e2e-${seed}-6`,
      url: `https://venturebeat.com/ai/developer-productivity-metrics-${calendarDate}-${seed}`,
      title: 'How Staff Engineering Orgs Measure AI-Assisted Delivery Velocity',
      text: 'Platform leaders are moving beyond lines-of-code metrics toward cycle-time stability and change-failure rate benchmarks.',
      publishedDate: nowIso,
    },
    {
      id: `e2e-${seed}-7`,
      url: `https://techcrunch.com/2026/data-pipeline-governance-${calendarDate}-${seed}`,
      title: 'Real-Time Feature Stores and Streaming Governance in Modern AI Stacks',
      text: 'Data infrastructure teams are unifying batch and streaming pipelines to support low-latency retrieval and compliance auditing.',
      publishedDate: nowIso,
    },
  ];
}

async function executeExaDigestRetrieval(
  queries: Array<{ angle: string; query: string; numResults: number }>,
  calendarDate: string,
  trigger: 'daily_initial' | 'chat_refresh'
): Promise<ExaSearchResult[]> {
  if (process.env.E2E_MOCK_FIRESTORE === 'true' && process.env.VITEST !== 'true') {
    return buildE2eMockExaResults(calendarDate, `${trigger}-${Date.now()}`);
  }

  if (isDigestCircuitOpen()) {
    throw new Error('EXA_CIRCUIT_OPEN');
  }

  const settled = await Promise.allSettled(
    queries.map((q) => searchWithExa(q.query, { numResults: q.numResults, daysBack: 14 }))
  );

  const combined: ExaSearchResult[] = [];
  let failureCount = 0;

  for (const res of settled) {
    if (res.status === 'fulfilled') {
      recordDigestExaSuccess();
      combined.push(...res.value);
    } else {
      failureCount += 1;
      recordDigestExaFailure();
    }
  }

  if (failureCount === queries.length) {
    throw new Error('EXA_ALL_QUERIES_FAILED');
  }

  return combined;
}

async function generateAndPersistEdition(params: {
  candidateId: string;
  calendarDate: string;
  trigger: 'daily_initial' | 'chat_refresh';
  existingEditions: DailyDigestEdition[];
  focusHint?: string;
}): Promise<
  | { kind: 'created'; edition: DailyDigestEdition }
  | { kind: 'clarify'; question: string; reason: string }
> {
  const { candidateId, calendarDate, trigger, existingEditions, focusHint } = params;
  const contextSource = new PhemeContextSource();
  const profileContext = await contextSource.hydrate(candidateId);

  let rawMessages: RawDigestChatMessage[] = [];
  try {
    const history = await getChatHistoryAdmin(candidateId, 30);
    rawMessages = history.map((m) => ({
      id: m.id,
      sender: m.sender,
      text: m.text,
      jobContext: m.jobContext,
      articleContext: m.articleContext,
    }));
  } catch {
    rawMessages = [];
  }

  if (focusHint && focusHint.trim().length > 0) {
    rawMessages = [
      ...rawMessages,
      {
        sender: 'user',
        text: focusHint.trim(),
      },
    ];
  }

  const interpretation = await interpretDigestBrief({
    profileContext,
    messages: rawMessages,
  });

  if (interpretation.kind === 'clarify') {
    return {
      kind: 'clarify',
      question: interpretation.question,
      reason: interpretation.reason,
    };
  }

  const brief = interpretation.brief;
  const queries = briefToDigestQueries(brief);
  const rawExaResults = await executeExaDigestRetrieval(queries, calendarDate, trigger);

  const seen7d = collectSevenDayCanonicalUrls(existingEditions);
  const candidateSources = filterAndDedupeSources(rawExaResults, seen7d);

  if (candidateSources.length === 0) {
    throw new Error('NO_VALID_DIGEST_SOURCES');
  }

  const editionId = `dig-${calendarDate}-${randomUUID().slice(0, 8)}`;
  const generatedAt = new Date().toISOString();
  const sanitizedTurns = sanitizeChatTranscriptForDigest(rawMessages);

  const curated = await curateDigestArticles({
    editionId,
    surfacedAt: generatedAt,
    profileContext,
    brief,
    sanitizedTurns,
    sources: candidateSources,
    primaryCount: 6,
    maxOverflowCount: 4,
  });

  const edition: DailyDigestEdition = DailyDigestEditionSchema.parse({
    id: editionId,
    candidateId,
    calendarDate,
    generatedAt,
    trigger,
    focusSummary: brief.focusSummary,
    articles: curated.articles,
    overflowArticles: curated.overflowArticles,
  });

  await adminDb
    .doc(`user_profiles/${candidateId}/daily_digests/${edition.id}`)
    .set(edition);

  return { kind: 'created', edition };
}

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
