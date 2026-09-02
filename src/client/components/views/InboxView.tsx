/**
 * InboxView — Right-panel view for the Inbox tab.
 * Coming Soon: Automated recruiter outreach, ATS status syncs, and digest alerts.
 *
 * NOTE: The rich mock content below is preserved for historical reference.
 * Set SHOW_MOCK_CONTENT = true to restore the original mock UI.
 */
import React from 'react';
import { Inbox, Bell } from 'lucide-react';
import { JobListItem } from '../jobs/JobListItem';

const SHOW_MOCK_CONTENT = false;

export const InboxView = React.memo(function InboxView() {
  if (!SHOW_MOCK_CONTENT) {
    return (
      <div className="p-8 h-full flex flex-col items-center justify-center text-center">
        <div className="w-16 h-16 rounded-2xl bg-brand-surface-container flex items-center justify-center mb-6">
          <Inbox size={28} className="text-brand-outline" />
        </div>
        <h2 className="text-xl font-semibold text-brand-on-surface mb-2">Inbox</h2>
        <p className="text-[14px] text-gray-500 dark:text-brand-on-surface-variant max-w-[320px] leading-relaxed">
          Recruiter outreach, ATS status syncs, and intelligent digest alerts will arrive here once the pipeline is
          connected.
        </p>
        <div className="mt-8 flex items-center gap-2 px-4 py-2.5 rounded-xl bg-brand-surface-container border border-brand-outline-variant text-[12px] text-brand-on-surface-variant font-medium">
          <Bell size={13} className="text-brand-primary shrink-0" />
          <span>Coming in a future milestone</span>
        </div>
      </div>
    );
  }

  // --- Original mock content (preserved for future use) ---
  return (
    <div className="p-8">
      <div className="flex items-center gap-2 mb-8">
        <h2 className="text-xl font-semibold text-brand-on-surface">Inbox</h2>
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
});
