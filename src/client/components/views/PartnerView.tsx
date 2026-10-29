/**
 * PartnerView — Right-panel view for the Partner tab.
 * Renamed from CoachingView per AGY-60.
 * Extracted from JackAndJillLayout.tsx.
 *
 * This is a FUNCTIONAL view (part of the Account Partner onboarding flow).
 */
import React from 'react';
import { Briefcase, User } from 'lucide-react';
import { PartnerTab } from '../partner/PartnerTab';
import { PartnerCard } from '../partner/PartnerCard';

export const PartnerView = React.memo(function PartnerView() {
  return (
    <div className="h-full flex flex-col bg-brand-surface-low overflow-hidden font-['Epilogue',sans-serif]">
      {/* Top Header Bar */}
      <header className="px-6 py-4 border-b border-gray-200 dark:border-brand-outline-variant bg-white dark:bg-brand-surface flex items-center justify-between gap-3 shrink-0 h-16 min-h-[64px]">
        <div className="flex items-center gap-2.5 min-w-0">
          <h2 className="text-lg font-bold font-['Epilogue',sans-serif] text-brand-on-surface tracking-tight truncate">
            Partner
          </h2>
          <span className="text-[11px] font-bold text-brand-outline dark:text-brand-on-surface-variant bg-brand-surface-container px-2.5 py-0.5 rounded-full shrink-0 border border-brand-outline-variant">
            Soon
          </span>
        </div>
      </header>

      {/* Scrollable Canvas */}
      <div className="flex-1 overflow-y-auto p-8">
        <div className="flex gap-6 border-b border-gray-200 dark:border-brand-outline-variant mb-8 overflow-x-auto">
          <PartnerTab label="General" icon={Briefcase} active />
          <PartnerTab label="Product" icon={User} />
          <PartnerTab label="Salary" icon={Briefcase} />
          <PartnerTab label="Consulting" icon={Briefcase} />
          <PartnerTab label="Mock interview" icon={Briefcase} />
          <PartnerTab label="Custom" icon={User} />
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          <PartnerCard
            title="Recover from a tough interview or rejection"
            desc="Bad result? Turn it into one specific..."
          />
          <PartnerCard
            title="Reflect on your job search progress"
            desc="Mid-search check-in. What's working, what..."
          />
          <PartnerCard title="Plan your next career move" desc="Stuck deciding what's next? Map it out..." />
          <PartnerCard title="Work through career anxiety" desc="Feeling stuck, behind, or restless? Talk it..." />
          <PartnerCard title="Get clarity on your career goals" desc="What's your work personality? Find out..." />
        </div>
      </div>
    </div>
  );
});
