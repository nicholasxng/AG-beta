/**
 * RecentJobItem — sidebar recent job entry.
 * Extracted from JackAndJillLayout.tsx per AGY-59.
 */
import React from 'react';
import { Star } from 'lucide-react';

export interface RecentJobItemProps {
  company: string;
  title: string;
}

// ⚡ Bolt: Memoize RecentJobItem to prevent re-renders when parent state changes
export const RecentJobItem = React.memo(function RecentJobItem({ company, title }: RecentJobItemProps) {
  return (
    <div className="flex items-center gap-2 px-3 py-1.5 cursor-pointer hover:bg-gray-100 dark:hover:bg-brand-surface-container rounded-md group text-[13px]">
      <Star size={12} className="text-brand-outline group-hover:text-brand-on-surface-variant shrink-0" />
      <span className="text-gray-700 dark:text-brand-on-surface font-medium truncate">{company}</span>
      <span className="text-brand-outline truncate">· {title}</span>
    </div>
  );
});
