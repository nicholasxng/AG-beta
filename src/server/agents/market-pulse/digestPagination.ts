import {
  DigestFeedResponseSchema,
  type DailyDigestEdition,
  type DigestArticleItem,
  type DigestFeedResponse,
} from './types';

export const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;
export const SEVENTY_TWO_HOURS_MS = 72 * 60 * 60 * 1000;
export const SIXTEEN_HOURS_MS = 16 * 60 * 60 * 1000;

/**
 * Clamps client-provided YYYY-MM-DD localDate to within ±1 day of server UTC date.
 * Defaults to server UTC date if omitted, malformed, or outside ±1 day.
 */
export function clampLocalDateToUtcWindow(localDate?: string, now: Date = new Date()): string {
  const utcDateStr = now.toISOString().slice(0, 10);
  if (!localDate || !/^\d{4}-\d{2}-\d{2}$/.test(localDate.trim())) {
    return utcDateStr;
  }

  const trimmed = localDate.trim();
  const parsedDate = new Date(`${trimmed}T00:00:00.000Z`);
  const parsedClientMs = parsedDate.getTime();
  const parsedServerUtcMs = Date.parse(`${utcDateStr}T00:00:00.000Z`);
  if (
    Number.isNaN(parsedClientMs) ||
    Number.isNaN(parsedServerUtcMs) ||
    parsedDate.toISOString().slice(0, 10) !== trimmed
  ) {
    return utcDateStr;
  }

  const diffDays = Math.abs(parsedClientMs - parsedServerUtcMs) / (24 * 60 * 60 * 1000);
  if (diffDays <= 1) {
    return trimmed;
  }
  return utcDateStr;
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


export function formatStreamResponse(params: {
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
