/**
 * KanbanCard — individual job card within a Kanban column.
 * Extracted from JackAndJillLayout.tsx per AGY-59.
 */
import React from 'react';
import { Briefcase } from 'lucide-react';

export interface KanbanCardProps {
  title: string;
  company: string;
  date: string;
}

// ⚡ Bolt: Memoize KanbanCard to prevent unnecessary re-renders in Kanban board lists
export const KanbanCard = React.memo(function KanbanCard({ title, company, date }: KanbanCardProps) {
  return (
    <div className="bg-white p-4 rounded-xl border border-gray-200 shadow-sm cursor-pointer hover:border-gray-300">
      <div className="flex gap-3 mb-4">
        <div className="w-8 h-8 rounded-lg bg-gray-100 shrink-0"></div>
        <div>
          <h4 className="text-[13px] font-semibold leading-snug text-gray-900 line-clamp-2">{title}</h4>
          <p className="text-[12px] text-gray-500 mt-1">{company}</p>
        </div>
      </div>
      <div className="flex items-center gap-1.5 text-[11px] text-gray-400">
        <Briefcase size={12} /> {date}
      </div>
    </div>
  );
});
