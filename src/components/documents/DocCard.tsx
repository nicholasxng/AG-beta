/**
 * DocCard — document thumbnail card.
 * Extracted from JackAndJillLayout.tsx per AGY-59.
 */
import React from 'react';
import { Search, FileText, MoreHorizontal, CheckCircle2, Briefcase } from 'lucide-react';

export interface DocCardProps {
  title: string;
  tag: string;
  subTag?: string;
  time?: string;
  isSearch?: boolean;
}

// ⚡ Bolt: Memoize DocCard to prevent unnecessary re-renders in DocumentsView lists
export const DocCard = React.memo(function DocCard({ title, tag, subTag, time, isSearch }: DocCardProps) {
  return (
    <div className="bg-white dark:bg-brand-surface-lowest border border-gray-200 dark:border-brand-outline-variant p-5 rounded-xl w-[220px] flex flex-col hover:border-gray-300 dark:hover:border-brand-outline cursor-pointer shadow-sm">
      <div className="flex justify-between items-start mb-4">
        <div className="w-10 h-10 rounded-lg bg-gray-50 dark:bg-brand-surface-low border border-gray-100 dark:border-brand-outline-variant flex items-center justify-center text-brand-outline">
          {isSearch ? <Search size={20} /> : <FileText size={20} />}
        </div>
        {!isSearch && (
          <button
            aria-label="More options"
            className="focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary rounded"
          >
            <MoreHorizontal size={16} className="text-brand-outline" />
          </button>
        )}
      </div>
      <div className="flex-1">
        <h4 className="text-[14px] font-semibold text-brand-on-surface mb-2 leading-snug line-clamp-2">{title}</h4>
        <div className="flex gap-2 items-center flex-wrap">
          <span className="text-[11px] font-medium text-gray-600 dark:text-brand-on-surface-variant bg-gray-100 dark:bg-brand-surface-container px-2 py-0.5 rounded">{tag}</span>
          {subTag && (
            <span className="text-[11px] font-medium text-green-700 dark:text-brand-on-tertiary-container bg-green-50 dark:bg-brand-tertiary-container px-2 py-0.5 rounded flex items-center gap-1">
              <CheckCircle2 size={10} /> {subTag}
            </span>
          )}
        </div>
      </div>
      {time && (
        <div className="mt-6 text-[11px] text-brand-outline flex items-center gap-1.5">
          <Briefcase size={12} /> {time}
        </div>
      )}
    </div>
  );
});
