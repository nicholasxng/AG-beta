/**
 * PartnerTab — partner/coaching category tab.
 * Extracted from JackAndJillLayout.tsx (CoachingTab) per AGY-59.
 */
import React from 'react';

export interface PartnerTabProps {
  label: string;
  icon: React.ReactNode;
  active?: boolean;
}

export function PartnerTab({ label, icon, active }: PartnerTabProps) {
  return (
    <div
      className={`flex items-center gap-2 pb-3 px-2 text-[13px] font-medium cursor-pointer border-b-2 transition-all duration-200 whitespace-nowrap ${active ? 'border-blue-600 text-blue-700' : 'border-transparent text-gray-500 hover:text-gray-900 hover:border-gray-200'}`}
    >
      {icon} {label}
    </div>
  );
}
