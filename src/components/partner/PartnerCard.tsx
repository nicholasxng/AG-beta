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

export function PartnerCard({ title, desc }: PartnerCardProps) {
  return (
    <div className="bg-white border border-gray-200 rounded-xl p-5 hover:border-blue-200 hover:shadow-md transition-all cursor-pointer flex flex-col h-full group">
      <div className="w-10 h-10 rounded-lg bg-gray-50 border border-gray-100 flex items-center justify-center text-gray-400 group-hover:bg-blue-50 group-hover:text-blue-600 transition-colors mb-4 shrink-0">
         <Layout size={20} />
      </div>
      <h3 className="text-[14px] font-semibold text-gray-900 mb-2 leading-snug">{title}</h3>
      <p className="text-[13px] text-gray-500 leading-relaxed mb-6 flex-1">{desc}</p>
      
      <div className="flex justify-end mt-auto">
        <span className="text-[13px] font-medium text-gray-600 group flex items-center gap-1 hover:text-gray-900">
          Begin <ChevronRight size={14} className="group-hover:translate-x-0.5 transition-transform" />
        </span>
      </div>
    </div>
  );
}
