/**
 * AdvisorTakeCard.tsx
 *
 * Extracted from JobDetailDrawer.tsx to enforce single responsibility and simplify the main layout component.
 * Displays the personalized strategic alignment points ("Advisor Take") for a specific job.
 */
import React from 'react';
import { Sparkles } from 'lucide-react';

interface AdvisorTakeCardProps {
  advisorTake?: string[];
}

export function AdvisorTakeCard({ advisorTake }: AdvisorTakeCardProps) {
  if (!advisorTake || advisorTake.length === 0) {
    return null;
  }

  return (
    <div
      data-testid="drawer-advisor-take-card"
      className="p-4 rounded-xl bg-gradient-to-br from-blue-50/70 to-indigo-50/50 dark:from-blue-950/30 dark:to-indigo-950/20 border border-blue-200/80 dark:border-blue-800/50 space-y-2.5 shadow-sm"
    >
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <div className="p-1 rounded-md bg-blue-600 text-white shadow-sm">
            <Sparkles size={14} />
          </div>
          <h4 className="text-[13px] font-bold text-brand-on-surface uppercase tracking-wider">
            Executive Advisor Take
          </h4>
        </div>
        <span className="text-[11px] font-semibold text-blue-700 dark:text-blue-300">
          Personalized Strategic Alignment
        </span>
      </div>
      <ul className="space-y-1.5 pl-4 list-disc text-[12px] text-brand-on-surface-variant leading-relaxed">
        {advisorTake.map((bullet: string, idx: number) => (
          <li key={idx} className="marker:text-blue-600 dark:marker:text-blue-400">
            {bullet}
          </li>
        ))}
      </ul>
    </div>
  );
}
