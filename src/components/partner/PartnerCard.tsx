/**
 * PartnerCard — partner/coaching topic card.
 * Extracted from JackAndJillLayout.tsx (CoachingCard) per AGY-59.
 */
import React from 'react';
import { Layout, ChevronRight } from 'lucide-react';

export interface PartnerCardProps {
  title: string;
  desc: string;
}

// ⚡ Bolt: Memoize PartnerCard to prevent unnecessary re-renders in PartnerView lists
export const PartnerCard = React.memo(function PartnerCard({ title, desc }: PartnerCardProps) {
  return (
    <div className="bg-white dark:bg-brand-surface-lowest border border-gray-200 dark:border-brand-outline-variant rounded-xl p-5 hover:border-blue-200 dark:hover:border-brand-primary hover:shadow-md transition-all cursor-pointer flex flex-col h-full group">
      <div className="w-10 h-10 rounded-lg bg-gray-50 dark:bg-brand-surface-low border border-gray-100 dark:border-brand-outline-variant flex items-center justify-center text-gray-400 dark:text-brand-outline group-hover:bg-blue-50 dark:group-hover:bg-brand-primary-container group-hover:text-blue-600 dark:group-hover:text-brand-primary transition-colors mb-4 shrink-0">
        <Layout size={20} />
      </div>
      <h3 className="text-[14px] font-semibold text-brand-on-surface mb-2 leading-snug">{title}</h3>
      <p className="text-[13px] text-gray-500 dark:text-brand-on-surface-variant leading-relaxed mb-6 flex-1">{desc}</p>

      <div className="flex justify-end mt-auto">
        <span className="text-[13px] font-medium text-gray-600 dark:text-brand-on-surface-variant group flex items-center gap-1 hover:text-gray-900 dark:hover:text-brand-on-surface">
          Begin <ChevronRight size={14} className="group-hover:translate-x-0.5 transition-transform" />
        </span>
      </div>
    </div>
  );
});
