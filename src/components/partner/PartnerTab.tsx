/**
 * PartnerTab — partner/coaching category tab.
 * Extracted from JackAndJillLayout.tsx (CoachingTab) per AGY-59.
 */
import React from 'react';

export interface PartnerTabProps {
  label: string;
  icon: React.ElementType; // Accept component type, not instantiated element, to allow shallow comparison
  active?: boolean;
}

// ⚡ Bolt: Memoize PartnerTab to prevent unnecessary re-renders in PartnerView lists
export const PartnerTab = React.memo(function PartnerTab({ label, icon: Icon, active }: PartnerTabProps) {
  return (
    <div
      className={`flex items-center gap-2 pb-3 px-2 text-[13px] font-medium cursor-pointer border-b-2 transition-all duration-200 whitespace-nowrap ${active ? 'border-brand-primary text-blue-700 dark:text-brand-primary' : 'border-transparent text-gray-500 dark:text-brand-on-surface-variant hover:text-gray-900 dark:hover:text-brand-on-surface hover:border-gray-200 dark:hover:border-brand-outline-variant'}`}
    >
      <Icon size={14} /> {label}
    </div>
  );
});
