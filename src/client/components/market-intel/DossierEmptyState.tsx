import React from 'react';
import { Plus, RefreshCw } from 'lucide-react';
import { UseResearchMissionReturn } from '../../hooks/useResearchMission';

export interface DossierEmptyStateProps {
  researchMission: UseResearchMissionReturn;
  activeMissionOrigin: 'section2' | 'section3' | null;
  setIsSection3PromptOpen: (isOpen: boolean) => void;
  section3InputRef: React.RefObject<HTMLInputElement | null>;
}

/**
 * Renders the visual anatomy guide and call-to-action when no dossiers exist.
 * Extracted from MarketIntelView to simplify the main view layout component.
 */
export const DossierEmptyState: React.FC<DossierEmptyStateProps> = ({
  researchMission,
  activeMissionOrigin,
  setIsSection3PromptOpen,
  section3InputRef,
}) => {
  return (
    <div
      data-testid="dossiers-empty-state"
      className="border border-brand-outline-variant rounded-2xl p-6 bg-white dark:bg-brand-surface space-y-6 shadow-2xs"
    >
      <div className="max-w-2xl mx-auto text-center space-y-1.5">
        <h3 className="text-sm font-bold text-brand-on-surface font-epilogue">
          What You Get When You Commission a Dossier
        </h3>
        <p className="text-xs text-brand-on-surface-variant leading-relaxed">
          Rather than generic company summaries, Pheme synthesizes an immediate{' '}
          <strong>4-Part Tactical Cheat Sheet</strong> tailored for your upcoming conversation:
        </p>
      </div>

      {/* 4-Part Tactical Anatomy Visual Guide */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3 max-w-3xl mx-auto text-left">
        <div className="p-4 rounded-xl bg-brand-surface-low/50 dark:bg-brand-surface-high/30 border border-brand-outline-variant space-y-1.5">
          <div className="flex items-center gap-2">
            <span className="w-5 h-5 rounded-md bg-blue-50 dark:bg-blue-950/50 text-brand-primary flex items-center justify-center text-[11px] font-bold">
              1
            </span>
            <h4 className="text-xs font-bold font-epilogue text-brand-on-surface">
              The Baseline Standard
            </h4>
          </div>
          <p className="text-[11px] text-brand-on-surface-variant leading-relaxed">
            What every competent candidate is expected to know about the company's stack, market position, and tier-1 expectations.
          </p>
        </div>

        <div className="p-4 rounded-xl bg-brand-surface-low/50 dark:bg-brand-surface-high/30 border border-brand-outline-variant space-y-1.5">
          <div className="flex items-center gap-2">
            <span className="w-5 h-5 rounded-md bg-blue-50 dark:bg-blue-950/50 text-brand-primary flex items-center justify-center text-[11px] font-bold">
              2
            </span>
            <h4 className="text-xs font-bold font-epilogue text-brand-on-surface">
              Modern Edge (2026)
            </h4>
          </div>
          <p className="text-[11px] text-brand-on-surface-variant leading-relaxed">
            What elite teams are doing right now. Technical architectural choices and recent innovations that set top 5% talent apart.
          </p>
        </div>

        <div className="p-4 rounded-xl bg-brand-surface-low/50 dark:bg-brand-surface-high/30 border border-brand-outline-variant space-y-1.5">
          <div className="flex items-center gap-2">
            <span className="w-5 h-5 rounded-md bg-blue-50 dark:bg-blue-950/50 text-brand-primary flex items-center justify-center text-[11px] font-bold">
              3
            </span>
            <h4 className="text-xs font-bold font-epilogue text-brand-on-surface">
              Dated Habits & Red Flags
            </h4>
          </div>
          <p className="text-[11px] text-brand-on-surface-variant leading-relaxed">
            Antipatterns and 2020-era practices that immediately signal dated thinking to modern hiring managers. Avoid these traps.
          </p>
        </div>

        <div className="p-4 rounded-xl bg-brand-surface-low/50 dark:bg-brand-surface-high/30 border border-brand-outline-variant space-y-1.5">
          <div className="flex items-center gap-2">
            <span className="w-5 h-5 rounded-md bg-blue-50 dark:bg-blue-950/50 text-brand-primary flex items-center justify-center text-[11px] font-bold">
              4
            </span>
            <h4 className="text-xs font-bold font-epilogue text-brand-on-surface">
              High-Impact Talking Hooks
            </h4>
          </div>
          <p className="text-[11px] text-brand-on-surface-variant leading-relaxed">
            Exact strategic questions to ask the interviewer about their current bottlenecks that make them want to hire you on the spot.
          </p>
        </div>
      </div>

      {/* Unified Primary Action Button (Matches Launch Investigation & Run Sweep) */}
      <div className="text-center pt-1">
        <button
          type="button"
          data-testid="commission-cheat-sheet-btn"
          disabled={researchMission.isLoading && activeMissionOrigin === 'section3'}
          onClick={() => {
            setIsSection3PromptOpen(true);
            setTimeout(() => section3InputRef.current?.focus(), 50);
          }}
          className="py-2.5 px-4 rounded-lg bg-brand-primary hover:bg-blue-700 text-white text-xs font-semibold shadow-2xs inline-flex items-center gap-1.5 transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {researchMission.isLoading && activeMissionOrigin === 'section3' ? (
            <>
              <RefreshCw className="w-3.5 h-3.5 animate-spin text-white" />
              <span>Synthesizing Cheat Sheet...</span>
            </>
          ) : (
            <>
              <Plus className="w-3.5 h-3.5" />
              <span>Commission a Cheat Sheet for My Next Call</span>
            </>
          )}
        </button>
      </div>
    </div>
  );
};
