import { useState, useEffect, useCallback, useRef } from 'react';
import { fetchDailyDigestApi, formatLocalCalendarDate } from '../lib/apiClient';
import { useChatStore } from '../lib/ChatStore';
import type { DigestArticleItem } from '../types';

export interface UseDailyDigestState {
  status: 'loading' | 'ready' | 'needs_clarification' | 'error';
  focusSummary: string | null;
  latestGeneratedAt: string | null;
  clarifyQuestion: string | null;
  clarifyReason: string | null;
  articles: DigestArticleItem[];
  hasMore: boolean;
  isLoadingMore: boolean;
  refreshWarning: string | null;
  errorMessage: string | null;
  loadMore: () => Promise<void>;
}

export function useDailyDigest(): UseDailyDigestState {
  const { digestRefreshVersion } = useChatStore();
  const [status, setStatus] = useState<'loading' | 'ready' | 'needs_clarification' | 'error'>(
    'loading'
  );
  const [focusSummary, setFocusSummary] = useState<string | null>(null);
  const [latestGeneratedAt, setLatestGeneratedAt] = useState<string | null>(null);
  const [clarifyQuestion, setClarifyQuestion] = useState<string | null>(null);
  const [clarifyReason, setClarifyReason] = useState<string | null>(null);
  const [articles, setArticles] = useState<DigestArticleItem[]>([]);
  const [hasMore, setHasMore] = useState<boolean>(false);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [isLoadingMore, setIsLoadingMore] = useState<boolean>(false);
  const [refreshWarning, setRefreshWarning] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const lastSeenVersionRef = useRef<number>(digestRefreshVersion);

  useEffect(() => {
    let cancelled = false;
    setStatus('loading');
    setErrorMessage(null);

    const localDate = formatLocalCalendarDate();
    fetchDailyDigestApi({ localDate })
      .then((res) => {
        if (cancelled) return;
        setFocusSummary(res.focusSummary);
        setLatestGeneratedAt(res.latestGeneratedAt);
        setRefreshWarning(res.refreshWarning ?? null);

        if (res.status === 'needs_clarification') {
          setStatus('needs_clarification');
          setClarifyQuestion(res.clarifyQuestion ?? null);
          setClarifyReason(res.clarifyReason ?? null);
          setArticles([]);
          setHasMore(false);
          setNextCursor(null);
        } else {
          setStatus('ready');
          setClarifyQuestion(null);
          setClarifyReason(null);
          setArticles(res.articles);
          setHasMore(res.hasMore);
          setNextCursor(res.nextCursor);
        }
      })
      .catch((err: any) => {
        if (cancelled) return;
        setStatus('error');
        setErrorMessage(
          err?.message ||
            'Unable to prepare your daily digest right now. Please try again or ask Atlas in chat.'
        );
      });

    return () => {
      cancelled = true;
    };
  }, []);

  // Silent background revalidation & prepend when an SSE chat turn finishes (T026)
  useEffect(() => {
    if (digestRefreshVersion === lastSeenVersionRef.current) {
      return;
    }
    lastSeenVersionRef.current = digestRefreshVersion;

    let cancelled = false;
    const localDate = formatLocalCalendarDate();

    fetchDailyDigestApi({ localDate })
      .then((res) => {
        if (cancelled) return;
        if (res.status === 'ready') {
          setStatus('ready');
          setClarifyQuestion(null);
          setClarifyReason(null);
          setFocusSummary(res.focusSummary);
          setLatestGeneratedAt(res.latestGeneratedAt);
          setRefreshWarning(res.refreshWarning ?? null);

          setArticles((prev) => {
            const existingUrls = new Set(prev.map((a) => a.canonicalUrl));
            const existingIds = new Set(prev.map((a) => a.id));
            const newItems = res.articles.filter(
              (a) => !existingUrls.has(a.canonicalUrl) && !existingIds.has(a.id)
            );
            if (newItems.length === 0 && prev.length > 0) {
              return prev;
            }
            return [...newItems, ...prev];
          });

          setHasMore((prevHasMore) => prevHasMore || res.hasMore);
          setNextCursor((prevCursor) => prevCursor ?? res.nextCursor);
        }
      })
      .catch(() => {
        // Silent background revalidation keeps existing feed intact on transient error
      });

    return () => {
      cancelled = true;
    };
  }, [digestRefreshVersion]);

  const loadMore = useCallback(async () => {
    if (!hasMore || !nextCursor || isLoadingMore) return;
    setIsLoadingMore(true);

    try {
      const localDate = formatLocalCalendarDate();
      const res = await fetchDailyDigestApi({
        localDate,
        cursor: nextCursor,
        limit: 6,
      });

      setArticles((prev) => {
        const seenUrls = new Set(prev.map((a) => a.canonicalUrl));
        const seenIds = new Set(prev.map((a) => a.id));
        const appended = res.articles.filter(
          (a) => !seenUrls.has(a.canonicalUrl) && !seenIds.has(a.id)
        );
        return [...prev, ...appended];
      });
      setHasMore(res.hasMore);
      setNextCursor(res.nextCursor);
    } catch (err: any) {
      setRefreshWarning(
        err?.message || 'Could not load earlier digest picks right now. Please try again shortly.'
      );
    } finally {
      setIsLoadingMore(false);
    }
  }, [hasMore, nextCursor, isLoadingMore]);

  return {
    status,
    focusSummary,
    latestGeneratedAt,
    clarifyQuestion,
    clarifyReason,
    articles,
    hasMore,
    isLoadingMore,
    refreshWarning,
    errorMessage,
    loadMore,
  };
}
