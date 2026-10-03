import React from 'react';
import {
  MapPin,
  DollarSign,
  Sparkles,
  ChevronRight,
  ExternalLink,
  Calendar,
  CheckCircle2,
  Archive,
  Clock,
  AlertTriangle,
} from 'lucide-react';
import { TrackedJobApplication, PipelineStage, PIPELINE_STAGES } from '../../types/jobs';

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
  const score = job.scoringDetails.compositeScore;
  const scoreColor =
    score >= 90
      ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800/40'
      : score >= 80
      ? 'bg-blue-50 text-blue-700 dark:bg-blue-950/40 dark:text-blue-300 border-blue-200 dark:border-blue-800/40'
      : 'bg-gray-100 text-gray-700 dark:bg-brand-surface-high dark:text-brand-on-surface border-gray-200 dark:border-brand-outline-variant';

  // Company avatar monogram color
  const colors = ['bg-blue-600', 'bg-indigo-600', 'bg-purple-600', 'bg-teal-600', 'bg-emerald-600', 'bg-amber-600'];
  const colorIndex = (job.company.charCodeAt(0) + (job.company.charCodeAt(1) || 0)) % colors.length;
  const avatarBg = colors[colorIndex];

  const isUnread = job.isUnread ?? (job.stage === 'inbox' && job.presentationStatus === 'PENDING_PRESENTATION');
  const agingDate = job.stage === 'inbox' ? job.retrievedAt : (job.appliedDate || job.lastUpdated || job.retrievedAt);
  const agingLabel = formatAging(agingDate);

  return (
    <div
      onClick={() => onClick(job)}
      className="group relative bg-white dark:bg-brand-surface-lowest p-4 rounded-xl border border-gray-200 dark:border-brand-outline-variant shadow-sm hover:shadow-md hover:border-brand-primary/50 dark:hover:border-brand-primary/50 transition-all cursor-pointer flex flex-col justify-between gap-3"
    >
      {/* Header: Company Avatar + Title + Match Score */}
      <div>
        <div className="flex items-start justify-between gap-2 mb-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <div
              className={`w-7 h-7 rounded-lg ${avatarBg} text-white font-bold text-[12px] flex items-center justify-center shrink-0 uppercase shadow-sm`}
            >
              {job.company.slice(0, 2)}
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

          <div
            className={`text-[11px] font-bold px-2 py-0.5 rounded-full border shrink-0 flex items-center gap-1 ${scoreColor}`}
          >
            <Sparkles size={11} />
            {score}%
          </div>
        </div>

        <h4 className="text-[14px] font-bold text-brand-on-surface leading-snug line-clamp-2 group-hover:text-brand-primary transition-colors">
          {job.title}
        </h4>
        {job.isStale && (
          <div
            data-testid="stale-requisition-badge"
            className="inline-flex items-center gap-1 mt-1 text-[11px] font-semibold text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/40 px-2 py-0.5 rounded-md"
            title={job.staleReason || 'Requisition closed or no longer accepting applications'}
          >
            <AlertTriangle size={11} className="shrink-0 text-amber-600 dark:text-amber-400" />
            <span>Requisition Closed</span>
          </div>
        )}
      </div>

      {/* Meta tags: Level, Location, Salary, Aging */}
      <div className="space-y-1.5 text-[12px] text-brand-on-surface-variant">
        <div className="flex items-center gap-2 flex-wrap">
          <span className="text-[10px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded bg-gray-100 dark:bg-brand-surface-high text-brand-on-surface-variant">
            {job.level}
          </span>
          <span className="flex items-center gap-1">
            <MapPin size={12} className="text-brand-outline" />
            {job.location.isRemote ? 'Remote' : job.location.city || 'Onsite'}
          </span>
          {job.publishedSalary?.raw ? (
            <span className="flex items-center gap-0.5 font-medium text-emerald-700 dark:text-emerald-400">
              <DollarSign size={11} />
              {job.publishedSalary.raw.split('+')[0].trim()}
            </span>
          ) : (
            <span className="flex items-center gap-0.5 font-normal text-brand-outline italic text-[11px]">
              <DollarSign size={11} />
              Competitive / Not Published
            </span>
          )}
          {agingLabel && (
            <span
              data-testid="aging-indicator"
              className="flex items-center gap-1 text-[11px] text-brand-outline"
              title={`Updated ${agingLabel}`}
            >
              <Clock size={11} />
              {agingLabel}
            </span>
          )}
        </div>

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

        {/* Advisor Take Lead Bullet Preview */}
        {job.advisorTake && job.advisorTake.length > 0 && (
          <div
            data-testid="advisor-take-preview"
            className="bg-brand-surface-low/50 dark:bg-brand-surface-high/30 p-2 rounded-lg text-[11px] text-brand-on-surface-variant border border-brand-outline-variant/50 line-clamp-2 italic"
          >
            <span className="font-semibold not-italic text-brand-primary mr-1">Advisor Take:</span>
            {job.advisorTake[0]}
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

