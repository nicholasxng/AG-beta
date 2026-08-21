/**
 * InboxView — Right-panel view for the Inbox tab.
 * Extracted from JackAndJillLayout.tsx per AGY-60.
 *
 * NOTE: The rich mock content below is preserved behind a feature flag.
 * Set SHOW_MOCK_CONTENT = true to restore the original mock UI.
 */
import React from 'react';
import { Inbox, Info } from 'lucide-react';
import { JobListItem } from '../jobs/JobListItem';

const SHOW_MOCK_CONTENT = false;

export function InboxView() {
  if (!SHOW_MOCK_CONTENT) {
    return (
      <div className="p-8 h-full flex flex-col items-center justify-center text-center">
        <div className="w-16 h-16 rounded-2xl bg-brand-surface-container flex items-center justify-center mb-6">
          <Inbox size={28} className="text-brand-outline" />
        </div>
        <h2 className="text-xl font-semibold text-brand-on-surface mb-2">Inbox</h2>
        <p className="text-[14px] text-gray-500 dark:text-brand-on-surface-variant max-w-[300px] leading-relaxed">
          Coming Soon — Your matched jobs and notifications will appear here once the pipeline is connected.
        </p>
      </div>
    );
  }

  // --- Original mock content (preserved for future use) ---
  return (
    <div className="p-8">
      <div className="flex items-center gap-2 mb-8">
        <h2 className="text-xl font-semibold text-brand-on-surface">Inbox</h2>
        <Info size={16} className="text-brand-outline" />
      </div>

      <div className="mb-4 text-[13px] font-medium text-brand-on-surface">
        Yesterday <span className="text-gray-400 dark:text-brand-outline font-normal ml-2">3 items</span>
      </div>

      <div className="bg-brand-surface-lowest border border-gray-200 dark:border-brand-outline-variant rounded-xl overflow-hidden">
        <JobListItem
          title="Senior Technical Program Manager"
          company="Fundamental"
          location="San Francisco, United States"
          iconBg="bg-black dark:bg-brand-surface-high"
        />
        <JobListItem
          title="Technical Program Manager, Engineering"
          company="Scale AI"
          location="San Francisco, CA"
          iconBg="bg-black dark:bg-brand-surface-high"
          isNew
        />
        <JobListItem
          title="Technical Program Manager, Infrastructure"
          company="Figma"
          location="San Francisco, CA • New York, NY • United States"
          iconBg="bg-[#F24E1E]"
          isNew
          isLast
        />
      </div>
    </div>
  );
}
