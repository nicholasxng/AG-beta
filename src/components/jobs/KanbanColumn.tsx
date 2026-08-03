/**
 * KanbanColumn — a column in the jobs Kanban board.
 * Extracted from JackAndJillLayout.tsx per AGY-59.
 */
import React from 'react';
import { MoreHorizontal } from 'lucide-react';
import { KanbanCard } from './KanbanCard';

export interface KanbanColumnProps {
  title: string;
  count: number;
  icon: string;
  isEmpty?: boolean;
}

export function KanbanColumn({ title, count, icon, isEmpty }: KanbanColumnProps) {
  return (
    <div className="w-[300px] shrink-0 flex flex-col bg-gray-50 rounded-xl p-3 border border-gray-100">
      <div className="flex justify-between items-center mb-4 px-2">
        <div className="flex items-center gap-2">
          <span>{icon}</span>
          <span className="font-semibold text-[14px] text-gray-900">{title}</span>
          <span className="bg-gray-200 text-gray-700 text-[11px] font-bold px-2 py-0.5 rounded-full">{count}</span>
        </div>
        <button
          aria-label="Column options"
          className="focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary rounded"
        >
          <MoreHorizontal size={16} className="text-gray-400 hover:text-gray-600" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto space-y-3 pb-2">
        {isEmpty ? (
          <div className="h-full flex items-center justify-center text-[13px] text-gray-400 font-medium pb-20">
            Drop jobs here
          </div>
        ) : (
          <>
            <KanbanCard title="Technical Program Manager, Infrastructure" company="Figma" date="Yesterday" />
            <KanbanCard title="Principal Technical Program Manager" company="Roblox" date="Yesterday" />
            <KanbanCard title="Staff Technical Program Manager" company="Sentry" date="Yesterday" />
            <KanbanCard title="Staff Technical Product Manager" company="ASAPP" date="Today" />
            <KanbanCard title="Sr. Staff Technical Program Manager..." company="LinkedIn" date="Today" />
          </>
        )}
      </div>
    </div>
  );
}
