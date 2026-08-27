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
} from 'lucide-react';
import { TrackedJobApplication, PipelineStage, PIPELINE_STAGES } from '../../types/jobs';

export interface KanbanCardProps {
  job: TrackedJobApplication;
  onClick: () => void;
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

  return (
    <div
      onClick={onClick}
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
            <div className="min-w-0">
              <span className="text-[12px] font-semibold text-brand-on-surface-variant block truncate">
                {job.company}
              </span>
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
      </div>

      {/* Meta tags: Level, Location, Salary */}
      <div className="space-y-1.5 text-[12px] text-brand-on-surface-variant">
        <div className="flex items-center gap-2 flex-wrap">
          <span className="text-[10px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded bg-gray-100 dark:bg-brand-surface-high text-brand-on-surface-variant">
            {job.level}
          </span>
          <span className="flex items-center gap-1">
            <MapPin size={12} className="text-brand-outline" />
            {job.location.isRemote ? 'Remote' : job.location.city || 'Onsite'}
          </span>
          {job.publishedSalary?.raw && (
            <span className="flex items-center gap-0.5 font-medium text-emerald-700 dark:text-emerald-400">
              <DollarSign size={11} />
              {job.publishedSalary.raw.split('+')[0].trim()}
            </span>
          )}
        </div>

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
