/**
 * JobListItem — inbox job row with review button.
 * Extracted from JackAndJillLayout.tsx per AGY-59.
 */
import React from 'react';
import { ChevronRight } from 'lucide-react';

export interface JobListItemProps {
  title: string;
  company: string;
  location: string;
  iconBg: string;
  isNew?: boolean;
  isLast?: boolean;
}

// ⚡ Bolt: Memoize JobListItem to prevent unnecessary re-renders in the Inbox view
export const JobListItem = React.memo(function JobListItem({
  title,
  company,
  location,
  iconBg,
  isNew,
  isLast,
}: JobListItemProps) {
  return (
    <div
      className={`p-4 flex items-center justify-between hover:bg-gray-50 dark:hover:bg-brand-surface-low cursor-pointer ${!isLast ? 'border-b border-gray-100 dark:border-brand-outline-variant' : ''}`}
    >
      <div className="flex items-center gap-4 min-w-0">
        <div className={`w-10 h-10 rounded-lg ${iconBg} flex items-center justify-center shrink-0`}>
          {/* Logo placeholder */}
        </div>
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <h3 className="text-[14px] font-semibold text-brand-on-surface truncate">{title}</h3>
            {isNew && <div className="w-2 h-2 rounded-full bg-blue-500 dark:bg-brand-primary shrink-0" />}
          </div>
          <div className="text-[13px] text-gray-500 dark:text-brand-on-surface-variant truncate">
            {company} · {location}
          </div>
        </div>
      </div>
      <button className="ml-4 shrink-0 bg-gray-100 dark:bg-brand-surface-container hover:bg-gray-200 dark:hover:bg-brand-surface-high text-gray-700 dark:text-brand-on-surface text-[12px] font-semibold px-4 py-2 rounded-md flex items-center gap-1 transition-colors">
        Review job <ChevronRight size={14} />
      </button>
    </div>
  );
});
