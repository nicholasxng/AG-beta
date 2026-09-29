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
  MessageSquare,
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
  layout?: 'list' | 'grid';
  variant?: 'card' | 'flat';
}

export const MarketBriefingCard: React.FC<MarketBriefingCardProps> = React.memo(
  function MarketBriefingCard({
    briefing: externalBriefing,
    onConfigureSearchBrief,
    onDiscussWithAtlas,
    defaultCollapsed = false,
    layout = 'grid',
    variant = 'card',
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

    const handleSweepClick = React.useCallback(
      async (e: React.MouseEvent) => {
        e.stopPropagation();
        if (isSweeping || isLoading) return;
        await triggerSweep('weekly');
      },
      [isSweeping, isLoading, triggerSweep],
    );

    if (variant === 'flat') {
      return (
        <section className="w-full font-sans space-y-3.5" data-testid="market-briefing-flat">
          {/* Flat Section Header Row */}
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <div className="flex items-center gap-2.5">
              <div className="w-7 h-7 rounded-lg bg-blue-50 dark:bg-blue-950/50 text-brand-primary flex items-center justify-center font-bold shadow-2xs">
                <Sparkles className="w-4 h-4" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="text-sm font-bold font-epilogue text-brand-on-surface">
                    Market Signals & Radar
                  </h2>
                  {!isLoading && (
                    <span className="bg-brand-primary-container text-brand-primary text-[11px] font-bold px-2.5 py-0.5 rounded-full">
                      {displayedSignals.length} Active
                    </span>
                  )}
                </div>
                {provenance ? (
                  <p className="text-xs text-brand-on-surface-variant flex items-center gap-1.5 mt-0.5">
                    <Info className="w-3 h-3 text-brand-outline" />
                    <span>{provenance.provenanceMessage}</span>
                  </p>
                ) : (
                  <p className="text-xs text-brand-on-surface-variant mt-0.5">
                    Scannable ambient intelligence evaluated against your search criteria.
                  </p>
                )}
              </div>
            </div>

            {/* Action button: Unified Primary CTA */}
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleSweepClick}
                disabled={isSweeping || isLoading}
                aria-label="Run sweep scan"
                title="Run ambient market sweep"
                className="h-9 px-3.5 py-2 rounded-lg bg-brand-primary hover:bg-blue-700 text-white text-xs font-semibold shadow-2xs inline-flex items-center gap-1.5 transition-all disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isSweeping ? 'animate-spin text-white' : ''}`} />
                <span>{isSweeping ? 'Sweeping Market...' : 'Run Sweep'}</span>
              </button>
            </div>
          </div>

          {/* In-Canvas Sweep Progress Card (T065 / FR-019 / FR-020) */}
          {isSweeping && (
            <div
              data-testid="briefing-sweeping-banner"
              className="p-4 rounded-xl border border-blue-200 dark:border-blue-900 bg-blue-50/50 dark:bg-blue-950/20 text-xs text-blue-900 dark:text-blue-200 flex items-center justify-between gap-3 animate-pulse shadow-2xs"
            >
              <div className="flex items-center gap-2.5">
                <RefreshCw className="w-4 h-4 animate-spin text-brand-primary shrink-0" />
                <div>
                  <p className="font-bold font-epilogue text-brand-on-surface">Sweeping Market Signals Across Target Companies...</p>
                  <p className="text-brand-on-surface-variant text-[11px] mt-0.5">
                    Inspecting official company engineering blogs and tech journalism for strategic shifts.
                  </p>
                </div>
              </div>
              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-blue-100 dark:bg-blue-900 text-brand-primary shrink-0">
                Targeting &lt;30s delivery
              </span>
            </div>
          )}

          {/* Error Notification */}
          {error && (
            <div className="p-2.5 rounded-lg bg-red-50 dark:bg-red-950/30 border border-red-200 text-xs text-red-700 flex items-center justify-between">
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
            <div className="py-8 flex items-center justify-center gap-2 text-xs text-brand-on-surface-variant animate-pulse">
              <RefreshCw className="w-3.5 h-3.5 animate-spin text-brand-primary" />
              <span>Gathering latest market intelligence...</span>
            </div>
          )}

          {/* Harmonized Empty State (Not sparse, no signals) */}
          {!isLoading && !isSparseProfile && displayedSignals.length === 0 && (
            <div
              data-testid="signals-empty-state"
              className="border border-dashed border-brand-outline-variant rounded-xl p-8 text-center bg-white dark:bg-brand-surface flex flex-col items-center justify-center space-y-3"
            >
              <div className="w-10 h-10 rounded-xl bg-blue-50 dark:bg-blue-950/50 text-brand-primary flex items-center justify-center font-bold shadow-2xs">
                <CheckCircle2 className="w-5 h-5 text-emerald-600" />
              </div>
              <div className="max-w-md space-y-1">
                <h3 className="text-sm font-bold text-brand-on-surface">
                  All Clear — No Signals Since Last Sweep
                </h3>
                <p className="text-xs text-brand-on-surface-variant leading-relaxed">
                  Pheme regularly inspects official company blogs and tech journalism for relevant developments matching your target companies.
                </p>
              </div>
            </div>
          )}

          {/* Signal List (≤5 cards) */}
          {!isLoading && displayedSignals.length > 0 && (
            <div
              data-testid="market-intel-grid"
              className={
                layout === 'grid'
                  ? 'grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5'
                  : 'grid grid-cols-1 gap-3'
              }
            >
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
                    className="p-4 rounded-xl border border-brand-outline-variant bg-white dark:bg-brand-surface hover:border-brand-primary/40 hover:shadow-xs transition-all flex flex-col justify-between space-y-3 group"
                  >
                    <div className="space-y-2.5">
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
                    </div>

                    {/* Citation Link & Atlas Discussion */}
                    <div className="flex items-center justify-between gap-2 text-[11px] text-brand-on-surface-variant pt-2 border-t border-brand-outline-variant/30 flex-wrap">
                      <a
                        href={signal.sourceUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 hover:text-brand-primary hover:underline truncate max-w-[180px] font-medium"
                      >
                        <span className="truncate">{signal.sourceTitle}</span>
                        <ExternalLink className="w-3 h-3 shrink-0" />
                      </a>
                      <div className="flex items-center gap-2.5 shrink-0">
                        {onDiscussWithAtlas && (
                          <button
                            type="button"
                            onClick={() => onDiscussWithAtlas(signal)}
                            className="inline-flex items-center gap-1 text-[11px] font-semibold text-brand-primary hover:text-blue-700 dark:hover:text-blue-300 transition-colors cursor-pointer"
                            title="Discuss this signal with Atlas"
                          >
                            <MessageSquare className="w-3 h-3" />
                            <span>Discuss with Atlas</span>
                          </button>
                        )}
                        <span className="text-[10px] text-brand-outline">
                          {new Date(signal.retrievedAt).toLocaleDateString()}
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      );
    }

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
              className="h-9 inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-brand-outline-variant hover:bg-brand-surface-low text-brand-on-surface text-xs font-semibold transition-all disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isSweeping ? 'animate-spin text-brand-primary' : ''}`} />
              <span>{isSweeping ? 'Sweeping Market...' : 'Run Sweep'}</span>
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
                  <div
                    data-testid="market-intel-grid"
                    className={
                      layout === 'grid'
                        ? 'grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5'
                        : 'grid grid-cols-1 gap-3'
                    }
                  >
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
                          className="p-3.5 rounded-xl border border-brand-outline-variant bg-white dark:bg-brand-surface hover:border-brand-primary/40 hover:shadow-xs transition-all flex flex-col justify-between space-y-2.5"
                        >
                          <div className="space-y-2.5">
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
                          </div>

                          {/* Citation Link */}
                          <div className="flex items-center justify-between text-[11px] text-brand-on-surface-variant pt-2 border-t border-brand-outline-variant/30">
                            <a
                              href={signal.sourceUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 hover:text-brand-primary hover:underline truncate max-w-[200px] sm:max-w-xs font-medium"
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
