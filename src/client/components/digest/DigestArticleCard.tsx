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
      className="bg-white dark:bg-zinc-900 border border-slate-200/90 dark:border-zinc-800 rounded-xl p-5 shadow-xs hover:border-blue-300 dark:hover:border-blue-800 transition-colors"
    >
      <div className="flex items-center justify-between gap-3 text-[11px] font-medium text-slate-500 dark:text-zinc-400 mb-1.5">
        <div className="flex items-center gap-1.5 min-w-0">
          <span
            data-testid="digest-article-source"
            className="truncate text-slate-700 dark:text-zinc-300 font-semibold uppercase tracking-wider text-[10px]"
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

      <h3 className="text-base font-semibold text-slate-900 dark:text-zinc-100 leading-snug mb-2">
        <a
          href={article.url}
          target="_blank"
          rel="noopener noreferrer"
          data-testid="digest-article-headline-link"
          className="inline-flex items-start gap-1.5 hover:text-blue-600 dark:hover:text-blue-400 transition-colors group"
        >
          <span>{article.headline}</span>
          <ExternalLink
            size={14}
            className="shrink-0 mt-1 text-slate-400 group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-colors"
          />
        </a>
      </h3>

      <p
        data-testid="digest-article-excerpt"
        className="text-xs sm:text-[13px] text-slate-600 dark:text-zinc-400 leading-relaxed mb-3.5"
      >
        {article.excerpt}
      </p>

      <div
        data-testid="digest-article-why-picked"
        className="pl-3 py-0.5 border-l-2 border-blue-500/80 my-3 text-xs sm:text-[13px] bg-transparent"
      >
        <div className="flex items-center gap-1.5 text-[11px] font-semibold text-blue-700 dark:text-blue-400 mb-0.5">
          <Sparkles size={12} className="shrink-0" />
          <span>Why Atlas picked this</span>
        </div>
        <p className="text-slate-600 dark:text-zinc-300 leading-relaxed italic">
          {article.whyPicked}
        </p>
      </div>

      <div className="flex items-center justify-end pt-1">
        <button
          type="button"
          data-testid="digest-discuss-with-atlas-btn"
          onClick={() => onDiscussWithAtlas?.(article)}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-blue-600 hover:bg-blue-700 text-white shadow-2xs transition-colors cursor-pointer"
        >
          <MessageSquare size={13} />
          <span>Discuss with Atlas</span>
        </button>
      </div>
    </article>
  );
};
