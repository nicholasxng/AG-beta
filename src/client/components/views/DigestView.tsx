import React from 'react';
import { AlertCircle, ChevronDown, MessageSquare, Newspaper, Sparkles } from 'lucide-react';
import { useDailyDigest } from '../../hooks/useDailyDigest';
import { DigestArticleCard } from '../digest/DigestArticleCard';
import type { DigestArticleItem } from '../../types';

export interface DigestViewProps {
  onDiscussArticleWithAtlas?: (article: DigestArticleItem) => void;
  onOpenAtlasChat?: (promptText?: string) => void;
}

export const DigestView: React.FC<DigestViewProps> = ({
  onDiscussArticleWithAtlas,
  onOpenAtlasChat,
}) => {
  const {
    status,
    focusSummary,
    clarifyQuestion,
    articles,
    hasMore,
    isLoadingMore,
    refreshWarning,
    errorMessage,
    loadMore,
  } = useDailyDigest();

  return (
    <div
      data-testid="digest-view"
      className="flex-1 h-full overflow-y-auto bg-slate-50/50 dark:bg-zinc-950 px-6 py-8 md:px-10"
    >
      <div className="max-w-3xl mx-auto">
        <header data-testid="digest-view-header" className="mb-6">
          <div className="flex items-center gap-2 text-blue-600 dark:text-blue-400 text-[11px] font-bold uppercase tracking-widest mb-1.5">
            <Newspaper size={14} />
            <span>Curated by Atlas</span>
          </div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-zinc-100 tracking-tight mb-1.5">
            Daily News Digest
          </h1>
          {focusSummary && (
            <p
              data-testid="digest-focus-summary"
              className="text-xs sm:text-sm text-slate-500 dark:text-zinc-400 max-w-xl leading-relaxed"
            >
              {focusSummary}
            </p>
          )}
        </header>

        {refreshWarning && (
          <div
            role="status"
            data-testid="digest-refresh-warning"
            className="mb-6 flex items-start gap-3 rounded-xl border border-amber-200 dark:border-amber-900/60 bg-amber-50/80 dark:bg-amber-950/30 p-4 text-xs sm:text-sm text-amber-900 dark:text-amber-200"
          >
            <AlertCircle size={17} className="shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
            <span>{refreshWarning}</span>
          </div>
        )}

        {status === 'loading' && (
          <div
            data-testid="digest-loading-skeleton"
            aria-busy="true"
            aria-label="Preparing your daily news digest"
            className="space-y-4"
          >
            {[0, 1, 2].map((idx) => (
              <div
                key={idx}
                className="bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 rounded-2xl p-6 shadow-sm animate-pulse"
              >
                <div className="h-3 w-32 bg-slate-200 dark:bg-zinc-800 rounded mb-3" />
                <div className="h-5 w-3/4 bg-slate-200 dark:bg-zinc-800 rounded mb-3" />
                <div className="h-3 w-full bg-slate-100 dark:bg-zinc-800/70 rounded mb-2" />
                <div className="h-3 w-5/6 bg-slate-100 dark:bg-zinc-800/70 rounded mb-4" />
                <div className="h-14 w-full bg-blue-50/60 dark:bg-blue-950/20 rounded-xl" />
              </div>
            ))}
          </div>
        )}

        {status === 'needs_clarification' && (
          <div
            data-testid="digest-clarify-state"
            className="bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 rounded-2xl p-8 text-center shadow-sm"
          >
            <div className="w-12 h-12 rounded-2xl bg-blue-50 dark:bg-blue-950/50 text-blue-600 dark:text-blue-400 flex items-center justify-center mx-auto mb-4">
              <Sparkles size={22} />
            </div>
            <h2 className="text-lg font-bold text-slate-900 dark:text-zinc-100 mb-2">
              Help Atlas Tune Your Daily Digest
            </h2>
            <p
              data-testid="digest-clarify-question"
              className="text-sm text-slate-600 dark:text-zinc-300 max-w-lg mx-auto leading-relaxed mb-6"
            >
              {clarifyQuestion ||
                'What roles, industries, or companies are on your radar right now so I can curate your daily digest?'}
            </p>
            {onOpenAtlasChat && (
              <button
                type="button"
                data-testid="digest-clarify-chat-btn"
                onClick={() => onOpenAtlasChat()}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-semibold bg-blue-600 hover:bg-blue-700 text-white shadow-xs transition-colors cursor-pointer"
              >
                <MessageSquare size={15} />
                <span>Reply in Chat with Atlas</span>
              </button>
            )}
          </div>
        )}

        {status === 'error' && (
          <div
            data-testid="digest-error-state"
            className="bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 rounded-2xl p-8 text-center shadow-sm"
          >
            <AlertCircle size={28} className="mx-auto mb-3 text-slate-400 dark:text-zinc-500" />
            <h2 className="text-base font-bold text-slate-900 dark:text-zinc-100 mb-1">
              Digest Temporarily Unavailable
            </h2>
            <p className="text-sm text-slate-600 dark:text-zinc-400 max-w-md mx-auto">
              {errorMessage}
            </p>
          </div>
        )}

        {status === 'ready' && (
          <>
            {articles.length === 0 ? (
              <div
                data-testid="digest-empty-state"
                className="bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 rounded-2xl p-8 text-center shadow-sm"
              >
                <p className="text-sm text-slate-600 dark:text-zinc-400">
                  No new articles matched your current focus window yet. Ask Atlas in chat if you would like to explore a new angle.
                </p>
              </div>
            ) : (
              <div data-testid="digest-article-stream" className="space-y-4">
                {articles.map((article) => (
                  <DigestArticleCard
                    key={article.id}
                    article={article}
                    onDiscussWithAtlas={onDiscussArticleWithAtlas}
                  />
                ))}
              </div>
            )}

            {hasMore && (
              <div className="mt-6 flex justify-center">
                <button
                  type="button"
                  data-testid="digest-see-more-btn"
                  disabled={isLoadingMore}
                  onClick={() => void loadMore()}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-xs font-semibold bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 hover:border-blue-300 dark:hover:border-blue-800 text-slate-700 dark:text-zinc-200 shadow-xs transition-colors cursor-pointer disabled:opacity-60"
                >
                  <span>{isLoadingMore ? 'Loading earlier picks...' : 'See more'}</span>
                  <ChevronDown size={15} />
                </button>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
};
