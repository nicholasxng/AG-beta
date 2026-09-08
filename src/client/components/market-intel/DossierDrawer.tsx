import React, { useState, useMemo } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  X,
  Sparkles,
  ExternalLink,
  RefreshCw,
  AlertTriangle,
  Star,
  ChevronDown,
  ChevronUp,
  BookOpen,
  Zap,
  ShieldAlert,
  Target,
  Check,
} from 'lucide-react';
import type {
  IntelligenceDossier,
  DownstreamAction,
} from '../../types/marketIntel';
import { SOURCE_TIER_CONFIG, CONFIDENCE_CONFIG } from '../../types/marketIntel';

/**
 * @deprecated Superseded by `PreInterviewDossierCard.tsx` under ADR-07 / Phase 9 flat-canvas architecture.
 * Retained for backward compatibility and drawer-based reference implementations.
 */
export interface DossierDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  dossier: IntelligenceDossier | null;
  isLoading?: boolean;
  progressState?: string;
  suggestedTopics?: string[];
  onCommissionInvestigation?: (topicOrPrompt: string) => Promise<void> | void;
  onRefreshInvestigation?: (topicOrEntity: string) => void;
  onSubmitFeedback?: (
    rating: number,
    notes?: string,
    actions?: Array<{ actionType: DownstreamAction; description: string }>
  ) => Promise<boolean>;
}

const ACTION_OPTIONS: Array<{ key: DownstreamAction; label: string }> = [
  { key: 'talking_point_used', label: 'Used in Interview / Screen' },
  { key: 'resume_edit', label: 'Updated Resume / Talking Points' },
  { key: 'application_decision', label: 'Influenced Application Decision' },
  { key: 'search_brief_updated', label: 'Refined Search Target Criteria' },
  { key: 'other', label: 'Other Downstream Action' },
];

export const DossierDrawer: React.FC<DossierDrawerProps> = ({
  isOpen,
  onClose,
  dossier,
  isLoading = false,
  progressState,
  suggestedTopics,
  onCommissionInvestigation,
  onRefreshInvestigation,
  onSubmitFeedback,
}) => {
  // Collapsible sections state
  const [openSections, setOpenSections] = useState<Record<string, boolean>>({
    standard: true,
    modernEdge: true,
    traps: true,
    positioningPlaybook: true,
  });

  // Commission prompt state (Codex P1 Fix)
  const [commissionPrompt, setCommissionPrompt] = useState<string>('');
  const [isCommissioning, setIsCommissioning] = useState<boolean>(false);

  // Feedback form state (SC-006)
  const [rating, setRating] = useState<number>(0);
  const [hoverRating, setHoverRating] = useState<number>(0);
  const [feedbackNotes, setFeedbackNotes] = useState<string>('');
  const [selectedActions, setSelectedActions] = useState<Set<DownstreamAction>>(new Set());
  const [isSubmittingFeedback, setIsSubmittingFeedback] = useState<boolean>(false);
  const [feedbackSubmitted, setFeedbackSubmitted] = useState<boolean>(false);
  const [feedbackError, setFeedbackError] = useState<string | null>(null);

  const toggleSection = (key: string) => {
    setOpenSections((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const toggleAction = (action: DownstreamAction) => {
    setSelectedActions((prev) => {
      const next = new Set(prev);
      if (next.has(action)) {
        next.delete(action);
      } else {
        next.add(action);
      }
      return next;
    });
  };

  const isDossierStale = useMemo(() => {
    if (!dossier) return false;
    if (dossier.isStale) return true;
    if (!dossier.expiresAt) return false;
    return Date.now() > new Date(dossier.expiresAt).getTime();
  }, [dossier]);

  const handleFeedbackSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (rating === 0) {
      setFeedbackError('Please select a star rating (1-5)');
      return;
    }

    if (!onSubmitFeedback) return;

    try {
      setIsSubmittingFeedback(true);
      setFeedbackError(null);

      const actionsList = Array.from(selectedActions).map((actionKey) => {
        const option = ACTION_OPTIONS.find((o) => o.key === actionKey);
        return {
          actionType: actionKey,
          description: option?.label || actionKey,
        };
      });

      const success = await onSubmitFeedback(rating, feedbackNotes, actionsList);
      if (success) {
        setFeedbackSubmitted(true);
      } else {
        setFeedbackError('Failed to submit rating. Please try again.');
      }
    } catch (err: any) {
      setFeedbackError(err.message || 'Failed to submit rating');
    } finally {
      setIsSubmittingFeedback(false);
    }
  };

  if (!isOpen) return null;

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-50 flex justify-end">
        {/* Backdrop */}
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          onClick={onClose}
          className="fixed inset-0 bg-black/40 backdrop-blur-xs"
          data-testid="dossier-backdrop"
        />

        {/* Slide-over Panel */}
        <motion.div
          initial={{ x: '100%' }}
          animate={{ x: 0 }}
          exit={{ x: '100%' }}
          transition={{ type: 'spring', damping: 25, stiffness: 220 }}
          className="relative z-10 flex h-full w-full max-w-2xl flex-col bg-white dark:bg-brand-surface shadow-2xl border-l border-gray-200 dark:border-brand-outline-variant"
          data-testid="dossier-drawer"
        >
          {/* Header */}
          <div className="flex items-center justify-between border-b border-gray-200 dark:border-brand-outline-variant px-6 py-4 bg-gray-50/70 dark:bg-brand-surface-low">
            <div className="flex items-center space-x-3">
              <div className="rounded-lg bg-blue-100 dark:bg-blue-900/40 p-2 text-blue-600 dark:text-blue-400">
                <Sparkles className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-lg font-semibold text-gray-900 dark:text-brand-on-surface leading-tight">
                  {dossier?.topicOrEntity || 'Research Mission'}
                </h2>
                <p className="text-xs text-gray-500 dark:text-brand-on-surface-variant">
                  {dossier?.generatedAt
                    ? `Synthesized ${new Date(dossier.generatedAt).toLocaleDateString()}`
                    : 'Intelligence Dossier'}
                </p>
              </div>
            </div>

            <div className="flex items-center space-x-2">
              {dossier?.overallConfidence && (
                <span
                  className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${
                    CONFIDENCE_CONFIG[dossier.overallConfidence]?.badgeClass || 'bg-gray-100 dark:bg-gray-800 text-gray-800 dark:text-gray-200'
                  }`}
                >
                  {CONFIDENCE_CONFIG[dossier.overallConfidence]?.label || dossier.overallConfidence}
                </span>
              )}
              <button
                onClick={onClose}
                className="rounded-md p-1.5 text-gray-400 hover:bg-gray-200 dark:hover:bg-brand-surface-low hover:text-gray-700 dark:hover:text-brand-on-surface transition"
                aria-label="Close drawer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
          </div>

          {/* Body Content */}
          <div className="flex-1 overflow-y-auto px-6 py-6 space-y-6">
            {/* Loading / Progress Banner */}
            {isLoading && (
              <div className="rounded-xl border border-blue-200 dark:border-blue-900/50 bg-blue-50/60 dark:bg-blue-950/30 p-4" data-testid="mission-loading">
                <div className="flex items-center space-x-3">
                  <RefreshCw className="h-5 w-5 animate-spin text-blue-600 dark:text-blue-400" />
                  <div>
                    <p className="text-sm font-medium text-blue-900 dark:text-blue-200">
                      {progressState || 'Executing research mission in background...'}
                    </p>
                    <p className="text-xs text-blue-700 dark:text-blue-300/80 mt-0.5">
                      Targeting p90 delivery under 60 seconds. You may continue working while this compiles.
                    </p>
                  </div>
                </div>
              </div>
            )}

            {/* Empty State / Commissioning Launchpad (Codex P1 Fix) */}
            {!dossier && !isLoading && (
              <div className="flex flex-col items-center justify-center py-12 px-4 text-center" data-testid="empty-dossier-state">
                <div className="w-12 h-12 rounded-2xl bg-blue-50 dark:bg-blue-950/50 text-blue-600 dark:text-blue-400 flex items-center justify-center mb-4 ring-8 ring-blue-50/50 dark:ring-blue-950/30">
                  <Sparkles className="h-6 w-6" />
                </div>
                <h3 className="text-base font-bold text-gray-900 dark:text-brand-on-surface mb-1">
                  Commission Market Intelligence
                </h3>
                <p className="text-xs text-gray-500 dark:text-brand-on-surface-variant max-w-sm mb-6 leading-relaxed">
                  Synthesize deep engineering standards, modern technical edge, dated interview traps, and positioning playbooks from verified multi-angle sources.
                </p>

                {onCommissionInvestigation ? (
                  <form
                    onSubmit={async (e) => {
                      e.preventDefault();
                      if (!commissionPrompt.trim() || isCommissioning) return;
                      setIsCommissioning(true);
                      try {
                        await onCommissionInvestigation(commissionPrompt.trim());
                        setCommissionPrompt('');
                      } finally {
                        setIsCommissioning(false);
                      }
                    }}
                    className="w-full max-w-md space-y-4"
                    data-testid="commission-dossier-form"
                  >
                    <div className="relative flex items-center">
                      <input
                        type="text"
                        value={commissionPrompt}
                        onChange={(e) => setCommissionPrompt(e.target.value)}
                        placeholder="e.g. Stripe infra architecture, FinOps tooling..."
                        disabled={isCommissioning}
                        className="w-full rounded-xl border border-gray-300 dark:border-brand-outline-variant pl-4 pr-24 py-2.5 text-xs text-gray-900 dark:text-brand-on-surface placeholder-gray-400 dark:placeholder-gray-500 bg-white dark:bg-brand-surface-low shadow-xs focus:border-blue-500 focus:outline-hidden focus:ring-1 focus:ring-blue-500 disabled:opacity-50"
                        data-testid="commission-input"
                      />
                      <button
                        type="submit"
                        disabled={!commissionPrompt.trim() || isCommissioning}
                        className="absolute right-1.5 top-1.5 bottom-1.5 flex items-center space-x-1.5 rounded-lg bg-blue-600 px-3 text-xs font-semibold text-white hover:bg-blue-700 transition disabled:opacity-40 disabled:cursor-not-allowed"
                        data-testid="commission-submit-btn"
                      >
                        {isCommissioning ? (
                          <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Sparkles className="h-3.5 w-3.5" />
                        )}
                        <span>Investigate</span>
                      </button>
                    </div>

                    {suggestedTopics && suggestedTopics.length > 0 && (
                      <div className="text-left pt-1">
                        <p className="text-[11px] font-bold text-gray-400 dark:text-brand-on-surface-variant uppercase tracking-wider mb-2">
                          Suggestions from your pipeline:
                        </p>
                        <div className="flex flex-wrap gap-1.5">
                          {suggestedTopics.map((topic) => (
                            <button
                              key={topic}
                              type="button"
                              onClick={async () => {
                                setCommissionPrompt(topic);
                                if (onCommissionInvestigation) {
                                  setIsCommissioning(true);
                                  try {
                                    await onCommissionInvestigation(topic);
                                  } finally {
                                    setIsCommissioning(false);
                                  }
                                }
                              }}
                              disabled={isCommissioning}
                              className="rounded-lg border border-gray-200 dark:border-brand-outline-variant bg-gray-50 dark:bg-brand-surface-low px-2.5 py-1 text-xs font-medium text-gray-700 dark:text-brand-on-surface hover:bg-blue-50 dark:hover:bg-blue-950/40 hover:border-blue-200 dark:hover:border-blue-800 hover:text-blue-700 dark:hover:text-blue-300 transition disabled:opacity-50"
                              data-testid={`suggested-topic-${topic}`}
                            >
                              + {topic}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                  </form>
                ) : (
                  <p className="text-xs text-gray-400 dark:text-brand-on-surface-variant italic">
                    Select a target company or job from your pipeline to view its intelligence dossier.
                  </p>
                )}
              </div>
            )}

            {/* Stale Warning Banner (FR-013) */}
            {isDossierStale && dossier && (
              <div
                className="flex items-center justify-between rounded-xl border border-amber-300 dark:border-amber-800/60 bg-amber-50 dark:bg-amber-950/30 p-4 text-amber-900 dark:text-amber-200 shadow-xs"
                data-testid="stale-warning-banner"
              >
                <div className="flex items-center space-x-3">
                  <AlertTriangle className="h-5 w-5 text-amber-600 dark:text-amber-400 shrink-0" />
                  <div>
                    <p className="text-xs font-bold uppercase tracking-wider text-amber-700 dark:text-amber-300">
                      Potentially Dated Findings
                    </p>
                    <p className="text-xs text-amber-900 dark:text-amber-200 mt-0.5">
                      This dossier is older than 30 days. Industry standards or hiring priorities may have shifted.
                    </p>
                  </div>
                </div>
                {onRefreshInvestigation && (
                  <button
                    onClick={() => onRefreshInvestigation(dossier.topicOrEntity)}
                    className="flex items-center space-x-1.5 rounded-lg bg-amber-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-amber-700 transition shrink-0 ml-3"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    <span>Refresh Investigation</span>
                  </button>
                )}
              </div>
            )}

            {/* Executive Summary */}
            {dossier?.executiveSummary && (
              <div className="rounded-xl border border-gray-200 dark:border-brand-outline-variant bg-gray-50/50 dark:bg-brand-surface-low/50 p-4">
                <h3 className="text-xs font-bold uppercase tracking-wider text-gray-500 dark:text-brand-on-surface-variant mb-2 flex items-center space-x-1.5">
                  <BookOpen className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" />
                  <span>Executive Summary</span>
                </h3>
                <p className="text-sm leading-relaxed text-gray-800 dark:text-brand-on-surface">
                  {dossier.executiveSummary}
                </p>
              </div>
            )}

            {/* 4-Section Structured Playbook (FR-009) */}
            {dossier?.sections && (
              <div className="space-y-4">
                {/* 1. The Standard */}
                <div className="rounded-xl border border-gray-200 dark:border-brand-outline-variant bg-white dark:bg-brand-surface shadow-xs overflow-hidden">
                  <button
                    onClick={() => toggleSection('standard')}
                    className="flex w-full items-center justify-between px-4 py-3 bg-gray-50/60 dark:bg-brand-surface-low/50 hover:bg-gray-100/60 dark:hover:bg-brand-surface-low transition text-left"
                  >
                    <div className="flex items-center space-x-2">
                      <BookOpen className="h-4 w-4 text-blue-600 dark:text-blue-400" />
                      <span className="text-sm font-semibold text-gray-900 dark:text-brand-on-surface">
                        {dossier.sections.standard.heading || 'The Standard: Industry Baseline'}
                      </span>
                    </div>
                    {openSections.standard ? (
                      <ChevronUp className="h-4 w-4 text-gray-500 dark:text-brand-on-surface-variant" />
                    ) : (
                      <ChevronDown className="h-4 w-4 text-gray-500 dark:text-brand-on-surface-variant" />
                    )}
                  </button>
                  {openSections.standard && (
                    <div className="p-4 space-y-3 border-t border-gray-100 dark:border-brand-outline-variant">
                      <p className="text-xs leading-relaxed text-gray-600 dark:text-brand-on-surface-variant">
                        {dossier.sections.standard.summary}
                      </p>
                      <ul className="space-y-1.5 pl-4 list-disc text-xs text-gray-700 dark:text-brand-on-surface-variant">
                        {dossier.sections.standard.bulletPoints.map((bp, i) => (
                          <li key={i}>{bp}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>

                {/* 2. Modern Edge */}
                <div className="rounded-xl border border-blue-200 dark:border-blue-900/40 bg-white dark:bg-brand-surface shadow-xs overflow-hidden">
                  <button
                    onClick={() => toggleSection('modernEdge')}
                    className="flex w-full items-center justify-between px-4 py-3 bg-blue-50/40 dark:bg-blue-950/20 hover:bg-blue-50/80 dark:hover:bg-blue-950/40 transition text-left"
                  >
                    <div className="flex items-center space-x-2">
                      <Zap className="h-4 w-4 text-blue-600 dark:text-blue-400" />
                      <span className="text-sm font-semibold text-blue-950 dark:text-blue-300">
                        {dossier.sections.modernEdge.heading || 'Modern Edge: High-Signal Differentiators'}
                      </span>
                    </div>
                    {openSections.modernEdge ? (
                      <ChevronUp className="h-4 w-4 text-blue-600 dark:text-blue-400" />
                    ) : (
                      <ChevronDown className="h-4 w-4 text-blue-600 dark:text-blue-400" />
                    )}
                  </button>
                  {openSections.modernEdge && (
                    <div className="p-4 space-y-3 border-t border-blue-100 dark:border-blue-900/30">
                      <p className="text-xs leading-relaxed text-gray-600 dark:text-brand-on-surface-variant">
                        {dossier.sections.modernEdge.summary}
                      </p>
                      <ul className="space-y-1.5 pl-4 list-disc text-xs text-gray-700 dark:text-brand-on-surface-variant">
                        {dossier.sections.modernEdge.bulletPoints.map((bp, i) => (
                          <li key={i}>{bp}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>

                {/* 3. Dated Habits / Traps */}
                <div className="rounded-xl border border-red-200 dark:border-red-900/40 bg-white dark:bg-brand-surface shadow-xs overflow-hidden">
                  <button
                    onClick={() => toggleSection('traps')}
                    className="flex w-full items-center justify-between px-4 py-3 bg-red-50/40 dark:bg-red-950/20 hover:bg-red-50/80 dark:hover:bg-red-950/40 transition text-left"
                  >
                    <div className="flex items-center space-x-2">
                      <ShieldAlert className="h-4 w-4 text-red-600 dark:text-red-400" />
                      <span className="text-sm font-semibold text-red-950 dark:text-red-300">
                        {dossier.sections.traps.heading || 'Dated Habits & Interview Red Flags'}
                      </span>
                    </div>
                    {openSections.traps ? (
                      <ChevronUp className="h-4 w-4 text-red-600 dark:text-red-400" />
                    ) : (
                      <ChevronDown className="h-4 w-4 text-red-600 dark:text-red-400" />
                    )}
                  </button>
                  {openSections.traps && (
                    <div className="p-4 space-y-3 border-t border-red-100 dark:border-red-900/30">
                      <p className="text-xs leading-relaxed text-gray-600 dark:text-brand-on-surface-variant">
                        {dossier.sections.traps.summary}
                      </p>
                      <ul className="space-y-1.5 pl-4 list-disc text-xs text-gray-700 dark:text-brand-on-surface-variant">
                        {dossier.sections.traps.bulletPoints.map((bp, i) => (
                          <li key={i}>{bp}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>

                {/* 4. Positioning Playbook */}
                <div className="rounded-xl border border-emerald-200 dark:border-emerald-900/40 bg-white dark:bg-brand-surface shadow-xs overflow-hidden">
                  <button
                    onClick={() => toggleSection('positioningPlaybook')}
                    className="flex w-full items-center justify-between px-4 py-3 bg-emerald-50/40 dark:bg-emerald-950/20 hover:bg-emerald-50/80 dark:hover:bg-emerald-950/40 transition text-left"
                  >
                    <div className="flex items-center space-x-2">
                      <Target className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                      <span className="text-sm font-semibold text-emerald-950 dark:text-emerald-300">
                        {dossier.sections.positioningPlaybook.heading || 'Candidate Positioning Playbook'}
                      </span>
                    </div>
                    {openSections.positioningPlaybook ? (
                      <ChevronUp className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                    ) : (
                      <ChevronDown className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                    )}
                  </button>
                  {openSections.positioningPlaybook && (
                    <div className="p-4 space-y-3 border-t border-emerald-100 dark:border-emerald-900/30">
                      <p className="text-xs leading-relaxed text-gray-600 dark:text-brand-on-surface-variant">
                        {dossier.sections.positioningPlaybook.summary}
                      </p>
                      <ul className="space-y-1.5 pl-4 list-disc text-xs text-gray-700 dark:text-brand-on-surface-variant">
                        {dossier.sections.positioningPlaybook.bulletPoints.map((bp, i) => (
                          <li key={i}>{bp}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Source Citations */}
            {dossier?.citations && dossier.citations.length > 0 && (
              <div className="space-y-3">
                <h4 className="text-xs font-bold uppercase tracking-wider text-gray-500 dark:text-brand-on-surface-variant">
                  Verifiable Sources ({dossier.citations.length})
                </h4>
                <div className="space-y-2">
                  {dossier.citations.map((cit, idx) => (
                    <a
                      key={idx}
                      href={cit.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="group flex items-start justify-between rounded-lg border border-gray-200 dark:border-brand-outline-variant p-3 hover:bg-blue-50/40 dark:hover:bg-brand-surface-low hover:border-blue-200 dark:hover:border-blue-800 transition cursor-pointer"
                      aria-label={`Open source link: ${cit.title}`}
                    >
                      <div className="space-y-1 pr-3">
                        <div className="flex items-center space-x-2">
                          <span
                            className={`inline-flex items-center rounded-sm px-1.5 py-0.2 text-[10px] font-medium ${
                              SOURCE_TIER_CONFIG[cit.tier]?.badgeClass || 'bg-gray-100 dark:bg-gray-800 text-gray-700 dark:text-gray-300'
                            }`}
                          >
                            {SOURCE_TIER_CONFIG[cit.tier]?.label || cit.tier}
                          </span>
                          <span className="text-xs font-semibold text-gray-900 dark:text-brand-on-surface group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-colors">
                            {cit.title}
                          </span>
                        </div>
                        {cit.snippet && (
                          <p className="text-xs text-gray-500 dark:text-brand-on-surface-variant line-clamp-2">{cit.snippet}</p>
                        )}
                      </div>
                      <span className="rounded p-1 text-gray-400 dark:text-gray-500 group-hover:text-blue-600 dark:group-hover:text-blue-400 transition shrink-0">
                        <ExternalLink className="h-4 w-4" />
                      </span>
                    </a>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Footer: SC-006 Rating & Feedback */}
          {onSubmitFeedback && dossier && (
            <div className="border-t border-gray-200 dark:border-brand-outline-variant bg-gray-50/90 dark:bg-brand-surface-low px-6 py-4">
              {feedbackSubmitted ? (
                <div className="flex items-center space-x-2 text-sm font-medium text-emerald-700 dark:text-emerald-400" data-testid="feedback-success">
                  <Check className="h-4 w-4" />
                  <span>Thank you for rating this dossier! Feedback recorded.</span>
                </div>
              ) : (
                <form onSubmit={handleFeedbackSubmit} className="space-y-3" data-testid="feedback-form">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold uppercase tracking-wider text-gray-600 dark:text-brand-on-surface-variant">
                      Rate Dossier Usefulness (SC-006)
                    </span>
                    <div className="flex items-center space-x-1">
                      {[1, 2, 3, 4, 5].map((star) => (
                        <button
                          key={star}
                          type="button"
                          onClick={() => setRating(star)}
                          onMouseEnter={() => setHoverRating(star)}
                          onMouseLeave={() => setHoverRating(0)}
                          className="p-1 focus:outline-hidden"
                          aria-label={`${star} star`}
                        >
                          <Star
                            className={`h-5 w-5 ${
                              (hoverRating || rating) >= star
                                ? 'fill-amber-400 text-amber-400'
                                : 'text-gray-300 dark:text-gray-600'
                            }`}
                          />
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Traceable Downstream Actions Checkboxes */}
                  <div>
                    <p className="text-xs text-gray-500 dark:text-brand-on-surface-variant mb-1.5">Downstream Actions Produced:</p>
                    <div className="flex flex-wrap gap-1.5">
                      {ACTION_OPTIONS.map((action) => {
                        const active = selectedActions.has(action.key);
                        return (
                          <button
                            key={action.key}
                            type="button"
                            onClick={() => toggleAction(action.key)}
                            className={`rounded-full px-2.5 py-1 text-xs font-medium transition ${
                              active
                                ? 'bg-blue-600 text-white'
                                : 'bg-gray-200/80 dark:bg-brand-surface text-gray-700 dark:text-brand-on-surface hover:bg-gray-300/80 dark:hover:bg-brand-surface-container border border-transparent dark:border-brand-outline-variant'
                            }`}
                          >
                            {action.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Feedback Notes */}
                  <div className="flex items-center space-x-2">
                    <input
                      type="text"
                      value={feedbackNotes}
                      onChange={(e) => setFeedbackNotes(e.target.value)}
                      placeholder="Optional notes or interview outcome..."
                      className="flex-1 rounded-lg border border-gray-300 dark:border-brand-outline-variant bg-white dark:bg-brand-surface px-3 py-1.5 text-xs text-gray-800 dark:text-brand-on-surface placeholder-gray-400 dark:placeholder-gray-500 focus:border-blue-500 focus:outline-hidden"
                    />
                    <button
                      type="submit"
                      disabled={isSubmittingFeedback || rating === 0}
                      className="rounded-lg bg-blue-600 px-4 py-1.5 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50 transition shrink-0"
                    >
                      {isSubmittingFeedback ? 'Submitting...' : 'Submit Rating'}
                    </button>
                  </div>

                  {feedbackError && (
                    <p className="text-xs text-red-600 dark:text-red-400">{feedbackError}</p>
                  )}
                </form>
              )}
            </div>
          )}
        </motion.div>
      </div>
    </AnimatePresence>
  );
};
