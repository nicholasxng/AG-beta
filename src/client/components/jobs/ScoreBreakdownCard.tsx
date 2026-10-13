/**
 * ScoreBreakdownCard.tsx
 *
 * Extracted from JobDetailDrawer.tsx to enforce single responsibility and simplify the main layout component.
 * Displays the 5-dimension visual score breakdown.
 */
import React from 'react';

export interface ScoreDimension {
  key: string;
  label: string;
  score: number;
  max?: number;
  rationale: string;
}

interface ScoreBreakdownCardProps {
  dimensions: ScoreDimension[];
}

export function ScoreBreakdownCard({ dimensions }: ScoreBreakdownCardProps) {
  return (
    <div className="space-y-4">
      <h4 className="text-[13px] font-bold text-brand-on-surface uppercase tracking-wider">
        Dimensional Score Breakdown
      </h4>
      {dimensions.map((dim) => {
        // Clamp percentage between 0 and 100
        const percentage = Math.min(
          100,
          Math.max(0, Math.round((dim.score / (dim.max || 20)) * 100)),
        );
        return (
          <div
            key={dim.key}
            className="p-3.5 rounded-xl border border-brand-outline-variant bg-brand-surface-low space-y-2"
          >
            <div className="flex items-center justify-between text-[13px]">
              <span className="font-semibold text-brand-on-surface">{dim.label}</span>
              <span className="font-mono font-bold text-brand-on-surface">
                {dim.score} / {dim.max}
              </span>
            </div>
            {/* Progress Bar */}
            <div className="w-full h-2 rounded-full bg-brand-surface-container overflow-hidden">
              <div
                className="h-full rounded-full bg-brand-primary transition-all duration-500"
                style={{ width: `${percentage}%` }}
              />
            </div>
            <p className="text-[12px] text-brand-on-surface-variant leading-relaxed">
              {dim.rationale}
            </p>
          </div>
        );
      })}
    </div>
  );
}
