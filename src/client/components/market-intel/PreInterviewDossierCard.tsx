import React, { useState, useMemo } from 'react';
import {
  BookOpen,
  Zap,
  ShieldAlert,
  Target,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  Clock,
  RefreshCw,
  Star,
  Check,
  Sparkles,
} from 'lucide-react';
import type {
  IntelligenceDossier,
  DownstreamAction,
} from '../../types/marketIntel';
import { SOURCE_TIER_CONFIG, CONFIDENCE_CONFIG } from '../../types/marketIntel';

export interface PreInterviewDossierCardProps {
  dossier: IntelligenceDossier;
  isExpanded?: boolean;
  onToggleExpand?: () => void;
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

export const PreInterviewDossierCard: React.FC<PreInterviewDossierCardProps> = ({
  dossier,
  isExpanded: controlledExpanded,
  onToggleExpand,
  onRefreshInvestigation,
  onSubmitFeedback,
}) => {
  const [internalExpanded, setInternalExpanded] = useState(false);
  const isExpanded = controlledExpanded !== undefined ? controlledExpanded : internalExpanded;

  // Feedback form state (SC-006)
  const [rating, setRating] = useState<number>(0);
  const [hoverRating, setHoverRating] = useState<number>(0);
  const [feedbackNotes, setFeedbackNotes] = useState<string>('');
  const [selectedActions, setSelectedActions] = useState<Set<DownstreamAction>>(new Set());
  const [isSubmittingFeedback, setIsSubmittingFeedback] = useState<boolean>(false);
  const [feedbackSubmitted, setFeedbackSubmitted] = useState<boolean>(false);
  const [feedbackError, setFeedbackError] = useState<string | null>(null);

  const toggleExpand = () => {
    if (onToggleExpand) {
      onToggleExpand();
    } else {
      setInternalExpanded((prev) => !prev);
    }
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

  const daysAgo = useMemo(() => {
    if (!dossier?.generatedAt) return null;
    return Math.floor((Date.now() - new Date(dossier.generatedAt).getTime()) / (1000 * 60 * 60 * 24));
  }, [dossier?.generatedAt]);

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

  return (
    <div
      data-testid={`dossier-card-${dossier.id}`}
      className="bg-white dark:bg-brand-surface border border-brand-outline-variant rounded-xl p-5 shadow-2xs hover:border-brand-primary/40 transition-all text-left space-y-4"
    >
      {/* Header Bar */}
      <div className="flex items-start justify-between gap-3 flex-wrap">
        <div className="space-y-1.5 flex-1 min-w-[240px]">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-[11px] font-bold text-blue-700 dark:text-blue-300 bg-blue-50 dark:bg-blue-950/40 border border-blue-100 dark:border-blue-900 px-2.5 py-0.5 rounded-full inline-flex items-center gap-1">
              <Sparkles className="w-3 h-3" />
              <span>Pre-Interview Cheat Sheet</span>
            </span>

            {dossier.overallConfidence && (
              <span
                className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                  CONFIDENCE_CONFIG[dossier.overallConfidence]?.badgeClass || 'bg-gray-100 text-gray-800'
                }`}
              >
                {CONFIDENCE_CONFIG[dossier.overallConfidence]?.label || dossier.overallConfidence}
              </span>
            )}

            {isDossierStale && (
              <span className="text-[11px] font-bold text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 px-2.5 py-0.5 rounded-full inline-flex items-center gap-1">
                <Clock className="w-3 h-3" />
                <span>Stale (30+ days)</span>
              </span>
            )}
          </div>

          <h3 className="text-sm font-bold text-brand-on-surface leading-snug">
            {dossier.topicOrEntity}
          </h3>

          <p
            className={`text-xs text-brand-on-surface-variant leading-relaxed ${
              !isExpanded ? 'line-clamp-2' : ''
            }`}
          >
            {dossier.executiveSummary}
          </p>
        </div>

        {/* Right side controls: days ago and expand button */}
        <div className="flex items-center gap-3 shrink-0">
          {daysAgo !== null && (
            <span className="text-[11px] text-brand-outline font-medium">
              {daysAgo === 0 ? 'Today' : `${daysAgo}d ago`}
            </span>
          )}

          <button
            type="button"
            onClick={toggleExpand}
            className="h-8 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-brand-outline-variant hover:bg-brand-surface-low text-brand-on-surface text-xs font-semibold transition-colors"
            aria-expanded={isExpanded}
          >
            <span>{isExpanded ? 'Collapse Cheat Sheet' : 'Expand Cheat Sheet'}</span>
            {isExpanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
          </button>
        </div>
      </div>

      {/* Stale Refresh Banner if stale */}
      {isDossierStale && isExpanded && onRefreshInvestigation && (
        <div className="flex items-center justify-between rounded-lg border border-amber-300 bg-amber-50 dark:bg-amber-950/30 p-3 text-amber-900 dark:text-amber-200 text-xs">
          <div className="flex items-center gap-2">
            <Clock className="w-4 h-4 text-amber-600 shrink-0" />
            <span>This dossier may have dated findings. Standards or interview focus may have shifted.</span>
          </div>
          <button
            type="button"
            onClick={() => onRefreshInvestigation(dossier.topicOrEntity)}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-amber-600 text-white font-semibold text-xs hover:bg-amber-700 transition shrink-0 ml-2"
          >
            <RefreshCw className="w-3 h-3" />
            <span>Refresh</span>
          </button>
        </div>
      )}

      {/* Summary tags when collapsed */}
      {!isExpanded && (
        <div className="pt-2 border-t border-brand-outline-variant/30 flex items-center justify-between gap-2 flex-wrap text-[11px] text-brand-on-surface-variant">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="px-2 py-0.5 rounded bg-brand-surface-low text-brand-on-surface font-medium">
              1. Standard
            </span>
            <span className="px-2 py-0.5 rounded bg-blue-50 dark:bg-blue-950/40 text-brand-primary font-medium">
              2. Modern Edge
            </span>
            <span className="px-2 py-0.5 rounded bg-red-50 dark:bg-red-950/40 text-red-600 dark:text-red-400 font-medium">
              3. Traps & Red Flags
            </span>
            <span className="px-2 py-0.5 rounded bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-400 font-medium">
              4. Talking Hooks
            </span>
          </div>
          <button
            type="button"
            onClick={toggleExpand}
            className="text-brand-primary hover:underline font-semibold inline-flex items-center gap-1"
          >
            <span>Read 4-Part Playbook</span>
            <ChevronDown className="w-3 h-3" />
          </button>
        </div>
      )}

      {/* Full 4-Section Structured Playbook when Expanded */}
      {isExpanded && dossier.sections && (
        <div className="space-y-4 pt-2 border-t border-brand-outline-variant/40">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {/* 1. The Standard */}
            <div className="rounded-xl border border-gray-200 dark:border-brand-outline-variant bg-gray-50/50 dark:bg-brand-surface-low/50 p-4 space-y-2.5">
              <div className="flex items-center gap-2 text-gray-900 dark:text-gray-100">
                <BookOpen className="w-4 h-4 text-gray-700 dark:text-gray-300" />
                <h4 className="text-xs font-bold uppercase tracking-wider">
                  {dossier.sections.standard.heading || 'The Standard: Industry Baseline'}
                </h4>
              </div>
              <p className="text-xs text-gray-700 dark:text-gray-300 leading-relaxed font-medium">
                {dossier.sections.standard.summary}
              </p>
              <ul className="space-y-1 pl-4 list-disc text-xs text-gray-600 dark:text-gray-400 leading-relaxed">
                {(dossier.sections.standard.bulletPoints || []).map((bp, i) => (
                  <li key={i}>{bp}</li>
                ))}
              </ul>
            </div>

            {/* 2. Modern Edge */}
            <div className="rounded-xl border border-blue-200 dark:border-blue-900 bg-blue-50/40 dark:bg-blue-950/20 p-4 space-y-2.5">
              <div className="flex items-center gap-2 text-blue-950 dark:text-blue-100">
                <Zap className="w-4 h-4 text-brand-primary" />
                <h4 className="text-xs font-bold uppercase tracking-wider text-brand-primary">
                  {dossier.sections.modernEdge.heading || 'Modern Edge: High-Signal Differentiators'}
                </h4>
              </div>
              <p className="text-xs text-gray-800 dark:text-gray-200 leading-relaxed font-medium">
                {dossier.sections.modernEdge.summary}
              </p>
              <ul className="space-y-1 pl-4 list-disc text-xs text-gray-600 dark:text-gray-300 leading-relaxed">
                {(dossier.sections.modernEdge.bulletPoints || []).map((bp, i) => (
                  <li key={i}>{bp}</li>
                ))}
              </ul>
            </div>

            {/* 3. Dated Habits & Red Flags */}
            <div className="rounded-xl border border-red-200 dark:border-red-900 bg-red-50/40 dark:bg-red-950/20 p-4 space-y-2.5">
              <div className="flex items-center gap-2 text-red-950 dark:text-red-100">
                <ShieldAlert className="w-4 h-4 text-red-600 dark:text-red-400" />
                <h4 className="text-xs font-bold uppercase tracking-wider text-red-700 dark:text-red-400">
                  {dossier.sections.traps.heading || 'Dated Habits & Interview Red Flags'}
                </h4>
              </div>
              <p className="text-xs text-gray-800 dark:text-gray-200 leading-relaxed font-medium">
                {dossier.sections.traps.summary}
              </p>
              <ul className="space-y-1 pl-4 list-disc text-xs text-gray-600 dark:text-gray-300 leading-relaxed">
                {(dossier.sections.traps.bulletPoints || []).map((bp, i) => (
                  <li key={i}>{bp}</li>
                ))}
              </ul>
            </div>

            {/* 4. Candidate Positioning Playbook */}
            <div className="rounded-xl border border-emerald-200 dark:border-emerald-900 bg-emerald-50/40 dark:bg-emerald-950/20 p-4 space-y-2.5">
              <div className="flex items-center gap-2 text-emerald-950 dark:text-emerald-100">
                <Target className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                <h4 className="text-xs font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                  {dossier.sections.positioningPlaybook.heading || 'Candidate Positioning Playbook'}
                </h4>
              </div>
              <p className="text-xs text-gray-800 dark:text-gray-200 leading-relaxed font-medium">
                {dossier.sections.positioningPlaybook.summary}
              </p>
              <ul className="space-y-1 pl-4 list-disc text-xs text-gray-600 dark:text-gray-300 leading-relaxed">
                {(dossier.sections.positioningPlaybook.bulletPoints || []).map((bp, i) => (
                  <li key={i}>{bp}</li>
                ))}
              </ul>
            </div>
          </div>

          {/* Citations */}
          {dossier.citations && dossier.citations.length > 0 && (
            <div className="space-y-2 pt-2">
              <h4 className="text-[11px] font-bold uppercase tracking-wider text-brand-on-surface-variant">
                Verifiable Sources ({dossier.citations.length})
              </h4>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {dossier.citations.map((cit, idx) => (
                  <a
                    key={idx}
                    href={cit.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-start justify-between rounded-lg border border-brand-outline-variant p-2.5 hover:bg-brand-surface-low hover:border-brand-primary/40 transition group text-left"
                  >
                    <div className="space-y-0.5 pr-2">
                      <div className="flex items-center gap-1.5">
                        <span
                          className={`inline-flex items-center rounded-xs px-1.5 py-0.2 text-[9px] font-semibold ${
                            SOURCE_TIER_CONFIG[cit.tier]?.badgeClass || 'bg-gray-100 text-gray-700'
                          }`}
                        >
                          {SOURCE_TIER_CONFIG[cit.tier]?.label || cit.tier}
                        </span>
                        <span className="text-xs font-semibold text-brand-on-surface group-hover:text-brand-primary transition-colors line-clamp-1">
                          {cit.title}
                        </span>
                      </div>
                      {cit.snippet && (
                        <p className="text-[11px] text-brand-on-surface-variant line-clamp-1">{cit.snippet}</p>
                      )}
                    </div>
                    <ExternalLink className="w-3.5 h-3.5 text-brand-outline group-hover:text-brand-primary transition shrink-0 mt-0.5" />
                  </a>
                ))}
              </div>
            </div>
          )}

          {/* SC-006 Feedback Form */}
          {onSubmitFeedback && (
            <div className="rounded-xl border border-brand-outline-variant bg-brand-surface-low/40 p-4 space-y-3">
              {feedbackSubmitted ? (
                <div className="flex items-center gap-2 text-xs font-semibold text-emerald-700 dark:text-emerald-400" data-testid="feedback-success">
                  <Check className="w-4 h-4" />
                  <span>Thank you for rating this dossier! Feedback recorded.</span>
                </div>
              ) : (
                <form onSubmit={handleFeedbackSubmit} className="space-y-3" data-testid="feedback-form">
                  <div className="flex items-center justify-between flex-wrap gap-2">
                    <span className="text-xs font-bold uppercase tracking-wider text-brand-on-surface">
                      Rate Cheat Sheet Usefulness (SC-006)
                    </span>
                    <div className="flex items-center gap-1">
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
                            className={`w-4 h-4 ${
                              (hoverRating || rating) >= star
                                ? 'fill-amber-400 text-amber-400'
                                : 'text-gray-300 dark:text-gray-600'
                            }`}
                          />
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Downstream Actions */}
                  <div>
                    <p className="text-[11px] text-brand-on-surface-variant mb-1.5">
                      Downstream Actions Produced:
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {ACTION_OPTIONS.map((action) => {
                        const active = selectedActions.has(action.key);
                        return (
                          <button
                            key={action.key}
                            type="button"
                            onClick={() => toggleAction(action.key)}
                            className={`rounded-full px-2.5 py-1 text-[11px] font-medium transition ${
                              active
                                ? 'bg-brand-primary text-white shadow-2xs'
                                : 'bg-white dark:bg-brand-surface border border-brand-outline-variant text-brand-on-surface hover:bg-brand-surface-low'
                            }`}
                          >
                            {action.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Feedback Notes */}
                  <div>
                    <input
                      type="text"
                      placeholder="Optional notes: what was most useful or missing?"
                      value={feedbackNotes}
                      onChange={(e) => setFeedbackNotes(e.target.value)}
                      className="w-full text-xs px-3 py-2 rounded-lg border border-brand-outline-variant bg-white dark:bg-brand-surface focus:outline-none focus:border-brand-primary text-brand-on-surface placeholder:text-brand-on-surface-variant/60"
                    />
                  </div>

                  {feedbackError && (
                    <p className="text-xs text-red-600 dark:text-red-400 font-medium">{feedbackError}</p>
                  )}

                  <div className="flex justify-end">
                    <button
                      type="submit"
                      disabled={isSubmittingFeedback || rating === 0}
                      className="px-3.5 py-1.5 rounded-lg bg-brand-primary hover:bg-blue-700 text-white text-xs font-semibold transition disabled:opacity-40 disabled:cursor-not-allowed"
                    >
                      {isSubmittingFeedback ? 'Submitting...' : 'Submit Rating'}
                    </button>
                  </div>
                </form>
              )}
            </div>
          )}

          {/* Bottom collapse button */}
          <div className="flex justify-end pt-1">
            <button
              type="button"
              onClick={toggleExpand}
              className="text-xs font-semibold text-brand-on-surface-variant hover:text-brand-primary inline-flex items-center gap-1"
            >
              <span>Collapse Cheat Sheet</span>
              <ChevronUp className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
