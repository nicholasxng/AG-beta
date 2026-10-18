import React from 'react';
import {
  MapPin,
  DollarSign,
  Sparkles,
  ChevronRight,
  ExternalLink,
  Calendar,
  CheckCircle2,
  MoreVertical,
  Archive,
  Clock,
} from 'lucide-react';
import {
  TrackedJobApplication,
  PipelineStage,
  PIPELINE_STAGES,
  getVerdictBadgeConfig,
} from '../../types/jobs';

export interface KanbanCardProps {
  job: TrackedJobApplication;
  onClick: (job: TrackedJobApplication) => void;
  onMoveStage: (jobId: string, newStage: PipelineStage) => void;
  onDiscussWithAtlas?: (job: TrackedJobApplication) => void;
  onArchiveJob?: (job: TrackedJobApplication) => void;
}

export const KanbanCard = React.memo(function KanbanCard({
  job,
  onClick,
  onMoveStage,
  onDiscussWithAtlas,
  onArchiveJob,
}: KanbanCardProps) {
  // Company avatar monogram color
  const colors = ['bg-blue-600', 'bg-indigo-600', 'bg-purple-600', 'bg-teal-600', 'bg-emerald-600', 'bg-amber-600'];
  const colorIndex = (job.company.charCodeAt(0) + (job.company.charCodeAt(1) || 0)) % colors.length;
  const avatarBg = colors[colorIndex];

  const isUnread = job.isUnread ?? (job.stage === 'inbox' && job.presentationStatus === 'PENDING_PRESENTATION');
  const agingDate = job.stage === 'inbox' ? job.retrievedAt : (job.appliedDate || job.lastUpdated || job.retrievedAt);
  const agingLabel = formatAging(agingDate);

  // Verdict pill configuration
  const isProvisional =
    job.needsResimulation === true ||
    job.simulation?.needsResimulation === true ||
    job.simulation === undefined ||
    job.simulation?.evaluationMode === 'provisional_no_resume' ||
    job.simulation?.evaluationMode === 'heuristic_fallback';
  const baseVerdictConfig = job.simulation?.verdict ? getVerdictBadgeConfig(job.simulation.verdict) : null;
  const verdictConfig = baseVerdictConfig
    ? isProvisional
      ? {
          ...baseVerdictConfig,
          label: `${baseVerdictConfig.label} (Provisional)`,
          badgeClassName: `${baseVerdictConfig.badgeBg} ${baseVerdictConfig.badgeText} border border-dashed ${baseVerdictConfig.badgeBorder}`,
        }
      : baseVerdictConfig
    : null;
  const legacyScore = job.scoringDetails?.compositeScore ?? job.simulation?.substantiveScore;

  // Metadata triad formatting
  const levelText = job.level ? job.level.charAt(0).toUpperCase() + job.level.slice(1) : 'Mid';
  const locationText = job.location.isRemote
    ? 'Remote'
    : job.location.city
    ? `${job.location.city}${job.location.state ? `, ${job.location.state}` : ''}`
    : job.location.arrangement === 'onsite'
    ? 'Onsite'
    : job.location.arrangement === 'hybrid'
    ? 'Hybrid'
    : 'Unlisted';
  const compText = job.publishedSalary?.raw?.trim() || null;

  return (
    <div
      onClick={() => onClick(job)}
      data-testid={`kanban-card-${job.identityHash}`}
      className="group relative bg-white dark:bg-brand-surface-lowest p-4 rounded-xl border border-gray-200 dark:border-brand-outline-variant shadow-sm hover:shadow-md hover:border-brand-primary/50 dark:hover:border-brand-primary/50 transition-all cursor-pointer flex flex-col justify-between gap-3 font-sans"
    >
      {/* Header: Company Avatar + Title + Verdict Pill */}
      <div>
        <div className="flex items-start justify-between gap-2 mb-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <div
              data-testid="company-avatar"
              className={`w-7 h-7 rounded-lg ${avatarBg} text-white font-bold text-[12px] flex items-center justify-center shrink-0 uppercase shadow-sm`}
            >
              {job.company.slice(0, 2).toUpperCase()}
            </div>
            <div className="min-w-0 flex items-center gap-1.5">
              <span className="text-[12px] font-semibold text-brand-on-surface-variant block truncate">
                {job.company}
              </span>
              {isUnread && (
                <span
                  data-testid="unread-indicator"
                  title="Unread job match"
                  className="w-2 h-2 rounded-full bg-blue-600 dark:bg-blue-400 shrink-0 ring-2 ring-blue-100 dark:ring-blue-950 animate-pulse"
                />
              )}
            </div>
          </div>

          {verdictConfig ? (
            <span
              data-testid="verdict-pill"
              className={`text-[11px] font-bold px-2 py-0.5 rounded-full border shrink-0 ${verdictConfig.badgeClassName}`}
            >
              {verdictConfig.label}
            </span>
          ) : legacyScore !== undefined ? (
            <div
              className={`text-[11px] font-bold px-2 py-0.5 rounded-full border shrink-0 flex items-center gap-1 ${
                legacyScore >= 90
                  ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800/40'
                  : legacyScore >= 80
                  ? 'bg-blue-50 text-blue-700 dark:bg-blue-950/40 dark:text-blue-300 border-blue-200 dark:border-blue-800/40'
                  : 'bg-gray-100 text-gray-700 dark:bg-brand-surface-high dark:text-brand-on-surface border-gray-200 dark:border-brand-outline-variant'
              }`}
            >
              <Sparkles size={11} />
              {legacyScore}%
            </div>
          ) : null}
        </div>

        <h4 className="text-[14px] font-bold text-brand-on-surface leading-snug line-clamp-2 group-hover:text-brand-primary transition-colors">
          {job.title}
        </h4>
      </div>

      {/* Level · Location · Comp Triad */}
      <div className="space-y-1.5 text-[12px] text-brand-on-surface-variant">
        <div
          data-testid="card-metadata-triad"
          className="flex items-center gap-1.5 text-[11px] font-medium text-brand-on-surface-variant flex-wrap"
        >
          <span className="font-semibold">{levelText}</span>
          <span className="text-brand-outline">·</span>
          <span>{locationText}</span>
          <span className="text-brand-outline">·</span>
          {compText ? (
            <span className="text-emerald-700 dark:text-emerald-400 font-semibold">{compText}</span>
          ) : (
            <span data-testid="comp-triad-item" className="text-brand-outline italic">
              Unlisted
            </span>
          )}
          {agingLabel && (
            <>
              <span className="text-brand-outline">·</span>
              <span
                data-testid="aging-indicator"
                className="flex items-center gap-0.5 text-brand-outline"
                title={`Updated ${agingLabel}`}
              >
                <Clock size={10} />
                {agingLabel}
              </span>
            </>
          )}
        </div>

        {/* Board Placement Reason / Fit Reason */}
        {job.simulation?.boardPlacementReason ? (
          <div
            data-testid="board-placement-reason"
            className="bg-brand-surface-low/50 dark:bg-brand-surface-high/30 p-2 rounded-lg text-[11px] text-brand-on-surface-variant border border-brand-outline-variant/50 line-clamp-2 italic"
          >
            <span className="font-semibold not-italic text-brand-primary mr-1">Fit Reason:</span>
            {job.simulation.boardPlacementReason}
          </div>
        ) : job.advisorTake && job.advisorTake.length > 0 ? (
          <div
            data-testid="advisor-take-preview"
            className="bg-brand-surface-low/50 dark:bg-brand-surface-high/30 p-2 rounded-lg text-[11px] text-brand-on-surface-variant border border-brand-outline-variant/50 line-clamp-2 italic"
          >
            <span className="font-semibold not-italic text-brand-primary mr-1">Advisor Take:</span>
            {job.advisorTake[0]}
          </div>
        ) : null}

        {/* Market Context Badges (Category & Funding Stage) */}
        {job.companyMarketContext && (job.companyMarketContext.category || job.companyMarketContext.fundingContext) && (
          <div className="flex items-center gap-1.5 flex-wrap pt-0.5">
            {job.companyMarketContext.category && (
              <span
                data-testid="market-category-badge"
                className="text-[10px] font-medium px-2 py-0.5 rounded-full bg-blue-50/80 text-blue-700 dark:bg-blue-950/50 dark:text-blue-300 border border-blue-100 dark:border-blue-900/40"
              >
                {job.companyMarketContext.category}
              </span>
            )}
            {job.companyMarketContext.fundingContext && (
              <span
                data-testid="funding-context-badge"
                className="text-[10px] font-medium px-2 py-0.5 rounded-full bg-emerald-50/80 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300 border border-emerald-100 dark:border-emerald-900/40"
              >
                {job.companyMarketContext.fundingContext}
              </span>
            )}
          </div>
        )}

        {/* Milestone or task preview */}
        {job.interviews && job.interviews.length > 0 && (
          <div className="flex items-center gap-1 text-[11px] text-blue-600 dark:text-blue-400 font-medium pt-0.5">
            <Calendar size={12} />
            {job.interviews.find((i) => i.status === 'scheduled')?.name || `${job.interviews.length} rounds`}
          </div>
        )}
      </div>

      {/* Footer Actions */}
      <div
        className="pt-2 border-t border-gray-100 dark:border-brand-outline-variant flex items-center justify-between text-[11px] text-brand-outline"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-1">
          {onDiscussWithAtlas && (
            <button
              onClick={() => onDiscussWithAtlas(job)}
              title="Discuss with Atlas in chat"
              className="p-1 rounded hover:bg-blue-50 dark:hover:bg-brand-surface-high text-brand-outline hover:text-brand-primary transition-colors flex items-center gap-1 text-[11px] font-semibold"
            >
              <Sparkles size={13} className="text-brand-primary" />
              Atlas
            </button>
          )}

          {job.applicationUrl && (
            <a
              href={job.applicationUrl}
              target="_blank"
              rel="noopener noreferrer"
              title="Open application link"
              className="p-1 rounded hover:bg-gray-100 dark:hover:bg-brand-surface-high text-brand-outline hover:text-brand-primary transition-colors"
            >
              <ExternalLink size={12} />
            </a>
          )}

          {onArchiveJob && (
            <button
              onClick={() => onArchiveJob(job)}
              title="Archive or dismiss role"
              className="p-1 rounded hover:bg-red-50 dark:hover:bg-brand-surface-high text-brand-outline hover:text-red-600 dark:hover:text-red-400 transition-colors flex items-center gap-0.5 text-[11px]"
            >
              <Archive size={12} />
            </button>
          )}
        </div>

        {/* Move Stage Quick Picker */}
        <select
          value={job.stage}
          onChange={(e) => onMoveStage(job.identityHash, e.target.value as PipelineStage)}
          className="text-[11px] font-medium bg-gray-50 dark:bg-brand-surface-high border border-gray-200 dark:border-brand-outline-variant rounded px-2 py-0.5 text-brand-on-surface focus:outline-none focus:border-brand-primary"
        >
          {PIPELINE_STAGES.map((st) => (
            <option key={st.id} value={st.id}>
              → {st.shortLabel}
            </option>
          ))}
        </select>
      </div>
    </div>
  );
});

function formatAging(dateStr?: string | null): string {
  if (!dateStr) return '';
  const date = new Date(dateStr);
  if (isNaN(date.getTime())) return '';
  const now = new Date();
  const diffMs = Math.max(0, now.getTime() - date.getTime());
  const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));
  if (diffDays <= 0) {
    const diffHours = Math.floor(diffMs / (1000 * 60 * 60));
    if (diffHours <= 0) return 'Just now';
    return `${diffHours}h ago`;
  }
  if (diffDays === 1) return '1d ago';
  return `${diffDays}d ago`;
}
