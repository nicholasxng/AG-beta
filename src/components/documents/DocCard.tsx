/**
 * DocCard — document thumbnail card.
 * Extracted from JackAndJillLayout.tsx per AGY-59.
 */
import React from 'react';
import { Search, FileText, MoreHorizontal, CheckCircle2, Briefcase } from 'lucide-react';

export interface DocCardProps {
  title: string;
  tag: string;
  subTag?: string;
  time?: string;
  isSearch?: boolean;
}

export function DocCard({ title, tag, subTag, time, isSearch }: DocCardProps) {
  return (
    <div className="bg-white border border-gray-200 p-5 rounded-xl w-[220px] flex flex-col hover:border-gray-300 cursor-pointer shadow-sm">
      <div className="flex justify-between items-start mb-4">
        <div className="w-10 h-10 rounded-lg bg-gray-50 border border-gray-100 flex items-center justify-center text-gray-400">
          {isSearch ? <Search size={20} /> : <FileText size={20} />}
        </div>
        {!isSearch && (
          <button
            aria-label="More options"
            className="focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary rounded"
          >
            <MoreHorizontal size={16} className="text-gray-400" />
          </button>
        )}
      </div>
      <div className="flex-1">
        <h4 className="text-[14px] font-semibold text-gray-900 mb-2 leading-snug line-clamp-2">{title}</h4>
        <div className="flex gap-2 items-center flex-wrap">
          <span className="text-[11px] font-medium text-gray-600 bg-gray-100 px-2 py-0.5 rounded">{tag}</span>
          {subTag && (
            <span className="text-[11px] font-medium text-green-700 bg-green-50 px-2 py-0.5 rounded flex items-center gap-1">
              <CheckCircle2 size={10} /> {subTag}
            </span>
          )}
        </div>
      </div>
      {time && (
        <div className="mt-6 text-[11px] text-gray-400 flex items-center gap-1.5">
          <Briefcase size={12} /> {time}
        </div>
      )}
    </div>
  );
}
