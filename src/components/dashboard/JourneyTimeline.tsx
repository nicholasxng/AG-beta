/**
 * Extracted JourneyTimeline component.
 * Refactoring rationale: The Dashboard component was over 250 lines long and mixed
 * layout presentation with this specific timeline UI. Extracting this into its own file
 * isolates the presentation logic and improves readability.
 */
import React from 'react';
import { TrendingUp } from 'lucide-react';

export function JourneyTimeline() {
  return (
    <div className="md:col-span-3 lg:col-span-4 bg-brand-surface rounded-xl border border-brand-outline-variant p-6 shadow-sm">
      <div className="flex items-center gap-2 mb-6">
        <TrendingUp size={18} className="text-brand-on-surface-variant" />
        <h3 className="text-lg font-bold text-brand-on-surface">Journey Timeline</h3>
      </div>

      <div className="relative">
        {/* Horizontal connection line for desktop */}
        <div className="absolute top-[14px] left-0 w-full h-[1px] bg-brand-outline-variant z-0 hidden md:block" />

        <div className="flex flex-col md:flex-row justify-between gap-6 relative z-10">
          {/* Timeline Node 1 (Completed) */}
          <div className="flex md:flex-col items-center md:items-start gap-4 md:gap-2 flex-1">
            <div className="w-7 h-7 rounded-full bg-brand-tertiary-container border border-brand-tertiary flex items-center justify-center shrink-0 z-10 shadow-sm">
              <span className="text-[10px] font-extrabold text-brand-on-tertiary-container">✓</span>
            </div>
            <div>
              <h4 className="text-xs font-bold text-brand-on-surface uppercase tracking-wider">Onboarding</h4>
              <p className="text-[10px] font-bold text-brand-on-surface-variant">Oct 12</p>
            </div>
          </div>

          {/* Timeline Node 2 (Completed) */}
          <div className="flex md:flex-col items-center md:items-start gap-4 md:gap-2 flex-1">
            <div className="w-7 h-7 rounded-full bg-brand-tertiary-container border border-brand-tertiary flex items-center justify-center shrink-0 z-10 shadow-sm">
              <span className="text-[10px] font-extrabold text-brand-on-tertiary-container">✓</span>
            </div>
            <div>
              <h4 className="text-xs font-bold text-brand-on-surface uppercase tracking-wider">Strategy Call</h4>
              <p className="text-[10px] font-bold text-brand-on-surface-variant">Oct 15</p>
            </div>
          </div>

          {/* Timeline Node 3 (Active) */}
          <div className="flex md:flex-col items-center md:items-start gap-4 md:gap-2 flex-1">
            <div className="w-7 h-7 rounded-full bg-brand-surface border-2 border-brand-primary flex items-center justify-center shrink-0 z-10 relative">
              <div className="w-2.5 h-2.5 rounded-full bg-brand-primary" />
              <div className="absolute inset-0 rounded-full border border-brand-primary animate-ping opacity-25" />
            </div>
            <div>
              <h4 className="text-xs font-bold text-brand-primary uppercase tracking-wider">
                Profile Optimization
              </h4>
              <p className="text-[10px] font-bold text-brand-on-surface-variant">Current Stage</p>
            </div>
          </div>

          {/* Timeline Node 4 (Pending) */}
          <div className="flex md:flex-col items-center md:items-start gap-4 md:gap-2 flex-1">
            <div className="w-7 h-7 rounded-full bg-brand-surface-lowest border border-brand-outline-variant flex items-center justify-center shrink-0 z-10">
              <div className="w-1.5 h-1.5 rounded-full bg-brand-outline-variant" />
            </div>
            <div>
              <h4 className="text-xs font-bold text-brand-on-surface-variant uppercase tracking-wider">
                Active Sourcing
              </h4>
              <p className="text-[10px] font-bold text-brand-on-surface-variant">Est. Nov 1</p>
            </div>
          </div>

          {/* Timeline Node 5 (Pending) */}
          <div className="flex md:flex-col items-center md:items-start gap-4 md:gap-2 flex-1">
            <div className="w-7 h-7 rounded-full bg-brand-surface-lowest border border-brand-outline-variant flex items-center justify-center shrink-0 z-10">
              <div className="w-1.5 h-1.5 rounded-full bg-brand-outline-variant" />
            </div>
            <div>
              <h4 className="text-xs font-bold text-brand-on-surface-variant uppercase tracking-wider">
                Interviews
              </h4>
              <p className="text-[10px] font-bold text-brand-on-surface-variant">Pending</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
