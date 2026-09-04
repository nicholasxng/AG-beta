import React, { useState, useMemo, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Sparkles,
  ExternalLink,
  RefreshCw,
  ChevronDown,
  ChevronUp,
  AlertTriangle,
  Lightbulb,
  CheckCircle2,
  Info,
} from 'lucide-react';
import {
  useMarketBriefing,
  type UseMarketBriefingReturn,
} from '../../hooks/useMarketBriefing';
import { SignalCurationMenu } from './SignalCurationMenu';
import {
  SOURCE_TIER_CONFIG,
  CONFIDENCE_CONFIG,
  type MarketSignal,
  type DismissReasonChip,
} from '../../types/marketIntel';

export interface MarketBriefingCardProps {
  briefing?: UseMarketBriefingReturn;
  onConfigureSearchBrief?: () => void;
  onDiscussWithAtlas?: (signal: MarketSignal) => void;
  defaultCollapsed?: boolean;
}

export const MarketBriefingCard: React.FC<MarketBriefingCardProps> = React.memo(
  function MarketBriefingCard({
    briefing: externalBriefing,
    onConfigureSearchBrief,
    onDiscussWithAtlas: _onDiscussWithAtlas,
    defaultCollapsed = false,
  }) {
    const internalBriefing = useMarketBriefing();
    const briefing = externalBriefing || internalBriefing;

    const {
      signals,
      provenance,
      isSparseProfile,
      isLoading,
      isSweeping,
      error,
      dismissSignal,
      saveSignalToPrep,
      triggerSweep,
      clearError,
    } = briefing;

    const [isCollapsed, setIsCollapsed] = useState(defaultCollapsed);

    // SC-001: Strictly constrained to ≤5 signals
    const displayedSignals = useMemo(() => {
      return (signals || []).slice(0, 5);
    }, [signals]);

    const handleDismiss = useCallback(
      async (signalId: string, reason: DismissReasonChip, notes?: string) => {
        await dismissSignal(signalId, reason, notes);
      },
      [dismissSignal],
    );

    const handleSaveToPrep = useCallback(
      async (signalId: string) => {
        await saveSignalToPrep(signalId);
      },
      [saveSignalToPrep],
    );

    const handleSweepClick = async (e: React.MouseEvent) => {
      e.stopPropagation();
      if (isSweeping || isLoading) return;
      await triggerSweep('weekly');
    };

    return (
      <div className="w-full bg-white dark:bg-brand-surface border border-brand-outline-variant rounded-2xl p-5 shadow-xs transition-all font-sans">
        {/* Header Bar */}
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <div className="flex items-center gap-2.5">
            <div className="w-7 h-7 rounded-lg bg-blue-50 text-brand-primary flex items-center justify-center font-bold">
              <Sparkles className="w-4 h-4" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-base font-bold text-brand-on-surface">Market Pulse & Intel</h3>
                {!isLoading && (
                  <span className="bg-brand-primary-container text-brand-primary text-[11px] font-bold px-2 py-0.5 rounded-full">
                    {displayedSignals.length} Active
                  </span>
                )}
              </div>
              {provenance && (
                <p className="text-[12px] text-brand-on-surface-variant flex items-center gap-1.5 mt-0.5">
                  <Info className="w-3 h-3 text-brand-outline" />
                  <span>{provenance.provenanceMessage}</span>
                </p>
              )}
            </div>
          </div>

          {/* Action buttons */}
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleSweepClick}
              disabled={isSweeping || isLoading}
              aria-label="Run sweep scan"
              title="Run ambient market sweep"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-brand-outline-variant hover:bg-brand-surface-low text-brand-on-surface text-xs font-semibold transition-all disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isSweeping ? 'animate-spin text-brand-primary' : ''}`} />
              <span>{isSweeping ? 'Sweeping...' : 'Run Sweep'}</span>
            </button>

            <button
              type="button"
              onClick={() => setIsCollapsed((prev) => !prev)}
              aria-label={isCollapsed ? 'Expand briefing card' : 'Collapse briefing card'}
              aria-expanded={!isCollapsed}
              className="p-1.5 rounded-lg text-brand-on-surface-variant hover:bg-brand-surface-high transition-colors"
            >
              {isCollapsed ? <ChevronDown className="w-4 h-4" /> : <ChevronUp className="w-4 h-4" />}
            </button>
          </div>
        </div>

        {/* Error Notification */}
        {error && (
          <div className="mt-3 p-2.5 rounded-lg bg-red-50 dark:bg-red-950/30 border border-red-200 text-xs text-red-700 flex items-center justify-between">
            <span>{error}</span>
            <button
              type="button"
              onClick={clearError}
              className="text-xs font-bold hover:underline ml-2"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* Collapsible Content */}
        <AnimatePresence initial={false}>
          {!isCollapsed && (
            <motion.div
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: 'auto', opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              transition={{ duration: 0.2, ease: 'easeOut' }}
              className="overflow-hidden"
            >
              <div className="mt-4 pt-3 border-t border-brand-outline-variant space-y-3">
                {/* Sparse Profile Callout Banner (FR-015) */}
                {isSparseProfile && (
                  <div className="p-3.5 rounded-xl bg-amber-50/80 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-800 text-amber-900 dark:text-amber-200 flex items-start gap-3">
                    <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
                    <div className="flex-1 space-y-1">
                      <div className="font-bold text-xs">Target Companies Not Configured</div>
                      <p className="text-xs text-amber-800/90 dark:text-amber-300">
                        Pheme pauses autonomous ambient sweeps when profile parameters are sparse. Please complete your search brief with target companies to activate automated weekly intelligence sweeps.
                      </p>
                      {onConfigureSearchBrief && (
                        <button
                          type="button"
                          onClick={onConfigureSearchBrief}
                          className="mt-1 text-xs font-bold text-brand-primary hover:underline inline-flex items-center gap-1"
                        >
                          Complete Search Brief &rarr;
                        </button>
                      )}
                    </div>
                  </div>
                )}

                {/* Loading State */}
                {isLoading && (
                  <div className="py-6 flex items-center justify-center gap-2 text-xs text-brand-on-surface-variant animate-pulse">
                    <RefreshCw className="w-3.5 h-3.5 animate-spin text-brand-primary" />
                    <span>Gathering latest market intelligence...</span>
                  </div>
                )}

                {/* Empty State (Not sparse, no signals) */}
                {!isLoading && !isSparseProfile && displayedSignals.length === 0 && (
                  <div className="py-6 text-center space-y-1">
                    <div className="inline-flex p-2 rounded-full bg-emerald-50 text-emerald-600 mb-1">
                      <CheckCircle2 className="w-4 h-4" />
                    </div>
                    <div className="text-xs font-bold text-brand-on-surface">
                      All clear — no new market signals since last sweep.
                    </div>
                    <p className="text-[11px] text-brand-on-surface-variant max-w-sm mx-auto">
                      Pheme regularly inspects official company blogs and tech journalism for relevant developments.
                    </p>
                  </div>
                )}

                {/* Signal List (≤5 cards) */}
                {!isLoading && displayedSignals.length > 0 && (
                  <div className="grid grid-cols-1 gap-3">
                    {displayedSignals.map((signal) => {
                      const tierConfig = SOURCE_TIER_CONFIG[signal.sourceTier] || {
                        label: signal.sourceTier,
                        badgeClass: 'bg-gray-100 text-gray-700',
                      };
                      const confConfig = CONFIDENCE_CONFIG[signal.confidence] || {
                        label: signal.confidence,
                        badgeClass: 'bg-gray-100 text-gray-700',
                      };

                      return (
                        <div
                          key={signal.id}
                          className="p-3.5 rounded-xl border border-brand-outline-variant bg-white dark:bg-brand-surface hover:border-brand-primary/40 hover:shadow-xs transition-all space-y-2.5"
                        >
                          {/* Card Meta & Badges */}
                          <div className="flex items-center justify-between gap-2 flex-wrap">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="text-[11px] font-bold px-2 py-0.5 rounded-md bg-brand-surface-high text-brand-on-surface">
                                {signal.targetEntity}
                              </span>
                              <span
                                className={`text-[10px] font-semibold px-2 py-0.5 rounded-md border ${tierConfig.badgeClass}`}
                              >
                                {tierConfig.label}
                              </span>
                              <span
                                className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${confConfig.badgeClass}`}
                              >
                                {confConfig.label}
                              </span>
                            </div>

                            {/* Curation Menu */}
                            <SignalCurationMenu
                              signalId={signal.id}
                              onDismiss={(reason, notes) => handleDismiss(signal.id, reason, notes)}
                              onSaveToPrep={() => handleSaveToPrep(signal.id)}
                            />
                          </div>

                          {/* Statement */}
                          <div className="text-xs font-semibold text-brand-on-surface leading-snug">
                            {signal.statement}
                          </div>

                          {/* "So What?" Strategic Implication Banner */}
                          <div className="p-2.5 rounded-lg bg-blue-50/70 dark:bg-brand-surface-high border-l-2 border-brand-primary text-xs space-y-1">
                            <div className="flex items-center gap-1.5 text-brand-primary font-bold text-[11px]">
                              <Lightbulb className="w-3.5 h-3.5 shrink-0" />
                              <span>So What? Strategic Impact</span>
                            </div>
                            <p className="text-brand-on-surface text-[11px] leading-relaxed">
                              {signal.strategicImplication}
                            </p>
                          </div>

                          {/* Citation Link */}
                          <div className="flex items-center justify-between text-[11px] text-brand-on-surface-variant pt-0.5">
                            <a
                              href={signal.sourceUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 hover:text-brand-primary hover:underline truncate max-w-md font-medium"
                            >
                              <span className="truncate">{signal.sourceTitle}</span>
                              <ExternalLink className="w-3 h-3 shrink-0" />
                            </a>
                            <span className="text-[10px] text-brand-outline shrink-0">
                              {new Date(signal.retrievedAt).toLocaleDateString()}
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    );
  },
);
