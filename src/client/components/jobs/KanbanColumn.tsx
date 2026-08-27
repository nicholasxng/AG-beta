import React from 'react';
import { KanbanCard } from './KanbanCard';
import { TrackedJobApplication, PipelineStageConfig, PipelineStage } from '../../types/jobs';

export interface KanbanColumnProps {
  stage: PipelineStageConfig;
  jobs: TrackedJobApplication[];
  onSelectJob: (job: TrackedJobApplication) => void;
  onMoveStage: (jobId: string, newStage: PipelineStage) => void;
  onDiscussWithAtlas?: (job: TrackedJobApplication) => void;
  onArchiveJob?: (job: TrackedJobApplication) => void;
}

export const KanbanColumn = React.memo(function KanbanColumn({
  stage,
  jobs,
  onSelectJob,
  onMoveStage,
  onDiscussWithAtlas,
  onArchiveJob,
}: KanbanColumnProps) {
  return (
    <div className="w-[310px] shrink-0 flex flex-col bg-gray-50/70 dark:bg-brand-surface-low rounded-2xl p-3.5 border border-gray-200/80 dark:border-brand-outline-variant">
      {/* Column Header */}
      <div className="flex justify-between items-center mb-3 px-1">
        <div className="flex items-center gap-2">
          <span className="text-base">{stage.icon}</span>
          <span className="font-bold text-[14px] text-brand-on-surface">{stage.shortLabel}</span>
          <span
            className={`text-[11px] font-extrabold px-2 py-0.5 rounded-full border ${stage.badgeBg} ${stage.badgeText}`}
          >
            {jobs.length}
          </span>
        </div>
      </div>

      <div className="text-[11px] text-brand-outline px-1 mb-3 truncate" title={stage.description}>
        {stage.description}
      </div>

      {/* Cards List */}
      <div className="flex-1 overflow-y-auto space-y-3 pr-0.5 pb-2">
        {jobs.length === 0 ? (
          <div className="h-44 flex flex-col items-center justify-center text-center p-4 border-2 border-dashed border-gray-200 dark:border-brand-outline-variant/60 rounded-xl">
            <span className="text-xl mb-1 opacity-50">{stage.icon}</span>
            <p className="text-[12px] font-medium text-brand-outline">No roles in this stage</p>
            <p className="text-[11px] text-gray-400 dark:text-brand-on-surface-variant mt-0.5">
              Move jobs here or wait for Artemis
            </p>
          </div>
        ) : (
          jobs.map((job) => (
            <KanbanCard
              key={job.identityHash}
              job={job}
              onClick={() => onSelectJob(job)}
              onMoveStage={onMoveStage}
              onDiscussWithAtlas={onDiscussWithAtlas}
              onArchiveJob={onArchiveJob}
            />
          ))
        )}
      </div>
    </div>
  );
});
