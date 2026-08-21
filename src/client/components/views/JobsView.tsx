/**
 * JobsView — Right-panel view for the Jobs tab.
 * Extracted from JackAndJillLayout.tsx per AGY-60.
 *
 * NOTE: The rich mock Kanban content below is preserved behind a feature flag.
 * Set SHOW_MOCK_CONTENT = true to restore the original mock UI.
 */
import React from 'react';
import { Briefcase, Info, Search } from 'lucide-react';
import { KanbanColumn } from '../jobs/KanbanColumn';

const SHOW_MOCK_CONTENT = false;

export function JobsView() {
  if (!SHOW_MOCK_CONTENT) {
    return (
      <div className="p-8 h-full flex flex-col items-center justify-center text-center">
        <div className="w-16 h-16 rounded-2xl bg-brand-surface-container flex items-center justify-center mb-6">
          <Briefcase size={28} className="text-brand-outline" />
        </div>
        <h2 className="text-xl font-semibold text-brand-on-surface mb-2">Jobs</h2>
        <p className="text-[14px] text-gray-500 dark:text-brand-on-surface-variant max-w-[300px] leading-relaxed">
          Coming Soon — Your job pipeline and Kanban board will appear here once the matching engine is connected.
        </p>
      </div>
    );
  }

  // --- Original mock content (preserved for future use) ---
  return (
    <div className="h-full flex flex-col p-8 bg-white dark:bg-brand-surface">
      <div className="flex items-center justify-between mb-8 shrink-0">
        <div className="flex items-center gap-2">
          <h2 className="text-xl font-semibold text-brand-on-surface">Jobs</h2>
          <Info size={16} className="text-brand-outline" />
        </div>
        <div className="relative">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 dark:text-brand-outline" />
          <input
            type="text"
            placeholder="Search jobs"
            className="pl-9 pr-4 py-2 text-[13px] border border-gray-200 dark:border-brand-outline-variant rounded-md focus:outline-none focus:border-gray-300 dark:focus:border-brand-outline w-64 bg-gray-50 dark:bg-brand-surface-low"
          />
        </div>
      </div>

      <div className="flex-1 flex gap-6 overflow-x-auto pb-4">
        <KanbanColumn title="Saved" count={6} icon="⭐" />
        <KanbanColumn title="Applied" count={0} icon="↗️" isEmpty />
        <KanbanColumn title="In Process" count={0} icon="🤝" />
      </div>
    </div>
  );
}
