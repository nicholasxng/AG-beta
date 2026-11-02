import React from 'react';
import { ExternalLink, MessageSquare, Sparkles } from 'lucide-react';
import type { DigestArticleItem } from '../../types';

export interface DigestArticleCardProps {
  article: DigestArticleItem;
  onDiscussWithAtlas?: (article: DigestArticleItem) => void;
}

function formatPublishedDate(isoOrDate: string | null): string | null {
  if (!isoOrDate) return null;
  const parsed = new Date(isoOrDate);
  if (Number.isNaN(parsed.getTime())) return null;
  return parsed.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export const DigestArticleCard: React.FC<DigestArticleCardProps> = ({
  article,
  onDiscussWithAtlas,
}) => {
  const formattedDate = formatPublishedDate(article.publishedDate);

  return (
    <article
      data-testid="digest-article-card"
      data-article-id={article.id}
      className="bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 rounded-2xl p-6 shadow-sm hover:border-blue-200 dark:hover:border-blue-900/60 transition-colors"
    >
      <div className="flex items-center justify-between gap-3 text-xs font-medium text-slate-500 dark:text-zinc-400 mb-2">
        <div className="flex items-center gap-2 min-w-0">
          <span
            data-testid="digest-article-source"
            className="truncate text-slate-700 dark:text-zinc-300 font-semibold"
          >
            {article.source}
          </span>
          {formattedDate && (
            <>
              <span aria-hidden="true">·</span>
              <time
                dateTime={article.publishedDate ?? undefined}
                data-testid="digest-article-date"
              >
                {formattedDate}
              </time>
            </>
          )}
        </div>
      </div>

      <h3 className="text-lg font-bold text-slate-900 dark:text-zinc-100 leading-snug mb-3">
        <a
          href={article.url}
          target="_blank"
          rel="noopener noreferrer"
          data-testid="digest-article-headline-link"
          className="inline-flex items-start gap-1.5 hover:text-blue-600 dark:hover:text-blue-400 transition-colors group"
        >
          <span>{article.headline}</span>
          <ExternalLink
            size={15}
            className="shrink-0 mt-1 text-slate-400 group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-colors"
          />
        </a>
      </h3>

      <p
        data-testid="digest-article-excerpt"
        className="text-sm text-slate-600 dark:text-zinc-300 leading-relaxed mb-4"
      >
        {article.excerpt}
      </p>

      <div
        data-testid="digest-article-why-picked"
        className="bg-blue-50/70 dark:bg-blue-950/30 border border-blue-100 dark:border-blue-900/50 rounded-xl p-3.5 mb-4"
      >
        <div className="flex items-center gap-1.5 text-xs font-semibold text-blue-700 dark:text-blue-300 mb-1">
          <Sparkles size={13} className="shrink-0" />
          <span>Why Atlas picked this</span>
        </div>
        <p className="text-xs sm:text-sm text-slate-700 dark:text-zinc-200 leading-relaxed">
          {article.whyPicked}
        </p>
      </div>

      <div className="flex items-center justify-end">
        <button
          type="button"
          data-testid="digest-discuss-with-atlas-btn"
          onClick={() => onDiscussWithAtlas?.(article)}
          className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold bg-blue-600 hover:bg-blue-700 text-white shadow-xs transition-colors cursor-pointer"
        >
          <MessageSquare size={14} />
          <span>Discuss with Atlas</span>
        </button>
      </div>
    </article>
  );
};
