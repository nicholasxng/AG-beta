import React, { useState, useMemo, useCallback } from 'react';
import {
  Briefcase,
  Search,
  Sparkles,
  Maximize2,
  Minimize2,
  RefreshCw,
  Filter,
  CheckCircle2,
  Clock,
  TrendingUp,
  AlertCircle,
} from 'lucide-react';
import { KanbanColumn } from '../jobs/KanbanColumn';
import { JobDetailDrawer } from '../jobs/JobDetailDrawer';
import { ArchiveJobModal, ArchiveFeedback } from '../jobs/ArchiveJobModal';
import { MOCK_TRACKED_JOBS } from '../../mocks/jobMocks';
import { TrackedJobApplication, PipelineStage, PIPELINE_STAGES } from '../../types/jobs';

export interface JobsViewProps {
  isMaximized?: boolean;
  onToggleMaximize?: () => void;
  onDiscussWithAtlas?: (job: TrackedJobApplication) => void;
}

export function JobsView({
  isMaximized = false,
  onToggleMaximize,
  onDiscussWithAtlas,
}: JobsViewProps) {
  const [jobs, setJobs] = useState<TrackedJobApplication[]>(MOCK_TRACKED_JOBS);
  const [selectedJobId, setSelectedJobId] = useState<string | null>(null);
  const [archivingJob, setArchivingJob] = useState<TrackedJobApplication | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [filterType, setFilterType] = useState<'all' | 'remote' | 'high_match' | 'staff'>('all');
  const [isDiscovering, setIsDiscovering] = useState(false);
  const [discoveryNotification, setDiscoveryNotification] = useState<string | null>(null);

  // Selected job instance
  const selectedJob = useMemo(
    () => jobs.find((j) => j.identityHash === selectedJobId) || null,
    [jobs, selectedJobId],
  );

  // Handle stage transitions
  const handleMoveStage = useCallback((jobId: string, newStage: PipelineStage) => {
    setJobs((prev) =>
      prev.map((job) =>
        job.identityHash === jobId
          ? {
              ...job,
              stage: newStage,
              presentationStatus: newStage === 'inbox' ? 'PENDING_PRESENTATION' : 'PRESENTED',
            }
          : job,
      ),
    );
  }, []);

  // Update full job object (e.g. from drawer notes/interviews)
  const handleUpdateJob = useCallback((updated: TrackedJobApplication) => {
    setJobs((prev) =>
      prev.map((job) => (job.identityHash === updated.identityHash ? updated : job)),
    );
  }, []);

  // Handle archiving or permanently deleting a job with feedback
  const handleConfirmArchive = useCallback((job: TrackedJobApplication, feedback: ArchiveFeedback) => {
    if (feedback.permanentDelete) {
      setJobs((prev) => prev.filter((j) => j.identityHash !== job.identityHash));
      setDiscoveryNotification(`Permanently deleted ${job.title} at ${job.company}.`);
    } else {
      setJobs((prev) =>
        prev.map((j) =>
          j.identityHash === job.identityHash
            ? {
                ...j,
                stage: 'archived',
                presentationStatus: 'DISMISSED',
                userNotes: feedback.note
                  ? `${j.userNotes ? j.userNotes + '\n' : ''}[Archive Reason: ${feedback.reasonChips.join(', ')} - ${feedback.note}]`
                  : j.userNotes,
              }
            : j,
        ),
      );

      const memorySummary = feedback.reasonChips.length > 0 ? feedback.reasonChips.join(', ') : 'general mismatch';
      if (feedback.updateMemory) {
        setDiscoveryNotification(
          `Archived ${job.company}! Atlas updated your Search Brief memory with exclusion: [${memorySummary}].`,
        );
      } else {
        setDiscoveryNotification(`Archived ${job.company}.`);
      }
    }

    if (selectedJobId === job.identityHash) {
      setSelectedJobId(null);
    }
  }, [selectedJobId]);

  // Simulate Artemis Background Discovery Trigger
  const handleTriggerDiscovery = () => {
    setIsDiscovering(true);
    setDiscoveryNotification(null);

    setTimeout(() => {
      setIsDiscovering(false);
      setDiscoveryNotification('Artemis completed discovery: 6 active postings evaluated, 2 high-fit matches in Inbox.');
      setTimeout(() => setDiscoveryNotification(null), 5000);
    }, 1800);
  };

  // Filtered jobs
  const filteredJobs = useMemo(() => {
    return jobs.filter((job) => {
      // Search matching
      const matchesSearch =
        job.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
        job.company.toLowerCase().includes(searchQuery.toLowerCase());

      if (!matchesSearch) return false;

      // Filter chips
      if (filterType === 'remote') return job.location.isRemote;
      if (filterType === 'high_match') return job.scoringDetails.compositeScore >= 90;
      if (filterType === 'staff') return ['staff', 'principal', 'lead'].includes(job.level);

      return true;
    });
  }, [jobs, searchQuery, filterType]);

  // Stage groups
  const jobsByStage = useMemo(() => {
    const map: Record<PipelineStage, TrackedJobApplication[]> = {
      inbox: [],
      saved: [],
      applied: [],
      interviewing: [],
      offer: [],
      archived: [],
    };
    filteredJobs.forEach((j) => {
      if (map[j.stage]) {
        map[j.stage].push(j);
      }
    });
    return map;
  }, [filteredJobs]);

  const activeCount = jobs.filter((j) => j.stage !== 'archived').length;
  const interviewingCount = jobs.filter((j) => j.stage === 'interviewing').length;
  const offerCount = jobs.filter((j) => j.stage === 'offer').length;

  return (
    <div className="h-full flex flex-col bg-white dark:bg-brand-surface overflow-hidden">
      {/* Top Header */}
      <div className="p-6 border-b border-brand-outline-variant shrink-0 space-y-4">
        <div className="flex items-center justify-between gap-4 flex-wrap">
          <div>
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-brand-primary/10 text-brand-primary flex items-center justify-center font-bold">
                <Briefcase size={18} />
              </div>
              <h2 className="text-xl font-bold text-brand-on-surface">Job Pipeline</h2>
              <span className="bg-gray-100 dark:bg-brand-surface-high text-brand-on-surface text-[12px] font-bold px-2.5 py-0.5 rounded-full">
                {activeCount} Active
              </span>
            </div>
            <p className="text-[13px] text-brand-on-surface-variant mt-1">
              Artemis autonomous background discovery & application work tracker
            </p>
          </div>

          {/* Action buttons */}
          <div className="flex items-center gap-2.5">
            <button
              onClick={handleTriggerDiscovery}
              disabled={isDiscovering}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-brand-outline-variant hover:bg-brand-surface-low text-brand-on-surface text-[13px] font-semibold transition-all disabled:opacity-50"
            >
              <RefreshCw size={14} className={isDiscovering ? 'animate-spin text-brand-primary' : ''} />
              {isDiscovering ? 'Scanning boards...' : 'Run Artemis Scan'}
            </button>

            {onToggleMaximize && (
              <button
                onClick={onToggleMaximize}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-brand-surface-container hover:bg-brand-surface-high text-brand-on-surface text-[13px] font-semibold transition-colors"
                title={isMaximized ? 'Dock to panel' : 'Expand full screen'}
              >
                {isMaximized ? (
                  <>
                    <Minimize2 size={14} /> Dock Panel
                  </>
                ) : (
                  <>
                    <Maximize2 size={14} /> Focus Mode
                  </>
                )}
              </button>
            )}
          </div>
        </div>

        {/* Discovery Toast */}
        {discoveryNotification && (
          <div className="p-3 rounded-lg bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-800 text-[13px] text-blue-800 dark:text-blue-300 flex items-center justify-between animate-fadeIn">
            <div className="flex items-center gap-2">
              <Sparkles size={15} className="text-brand-primary" />
              <span>{discoveryNotification}</span>
            </div>
            <button
              onClick={() => setDiscoveryNotification(null)}
              className="text-xs font-bold hover:underline"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* Search and Filters Bar */}
        <div className="flex items-center justify-between gap-4 flex-wrap pt-1">
          <div className="relative flex-1 min-w-[200px] max-w-sm">
            <Search
              size={15}
              className="absolute left-3 top-1/2 -translate-y-1/2 text-brand-outline"
            />
            <input
              type="text"
              placeholder="Search by role or company..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-9 pr-4 py-1.5 text-[13px] border border-brand-outline-variant rounded-lg bg-brand-surface-low focus:outline-none focus:border-brand-primary text-brand-on-surface"
            />
          </div>

          {/* Filter Chips */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
            <button
              onClick={() => setFilterType('all')}
              className={`text-[12px] font-semibold px-3 py-1 rounded-full transition-colors ${
                filterType === 'all'
                  ? 'bg-brand-primary text-white'
                  : 'bg-gray-100 dark:bg-brand-surface-high text-brand-on-surface-variant hover:bg-gray-200'
              }`}
            >
              All Roles
            </button>
            <button
              onClick={() => setFilterType('remote')}
              className={`text-[12px] font-semibold px-3 py-1 rounded-full transition-colors ${
                filterType === 'remote'
                  ? 'bg-brand-primary text-white'
                  : 'bg-gray-100 dark:bg-brand-surface-high text-brand-on-surface-variant hover:bg-gray-200'
              }`}
            >
              Remote
            </button>
            <button
              onClick={() => setFilterType('high_match')}
              className={`text-[12px] font-semibold px-3 py-1 rounded-full transition-colors ${
                filterType === 'high_match'
                  ? 'bg-brand-primary text-white'
                  : 'bg-gray-100 dark:bg-brand-surface-high text-brand-on-surface-variant hover:bg-gray-200'
              }`}
            >
              ✨ 90%+ Match
            </button>
            <button
              onClick={() => setFilterType('staff')}
              className={`text-[12px] font-semibold px-3 py-1 rounded-full transition-colors ${
                filterType === 'staff'
                  ? 'bg-brand-primary text-white'
                  : 'bg-gray-100 dark:bg-brand-surface-high text-brand-on-surface-variant hover:bg-gray-200'
              }`}
            >
              Staff / Lead
            </button>
          </div>
        </div>
      </div>

      {/* Kanban Board Canvas */}
      <div className="flex-1 overflow-x-auto p-6 bg-brand-surface-low/50">
        <div className="flex gap-5 h-full min-w-max pb-2">
          {PIPELINE_STAGES.map((stageConfig) => (
            <KanbanColumn
              key={stageConfig.id}
              stage={stageConfig}
              jobs={jobsByStage[stageConfig.id]}
              onSelectJob={(j) => setSelectedJobId(j.identityHash)}
              onMoveStage={handleMoveStage}
              onDiscussWithAtlas={onDiscussWithAtlas}
              onArchiveJob={(j) => setArchivingJob(j)}
            />
          ))}
        </div>
      </div>

      {/* Slide-out Sheet Detail Drawer */}
      <JobDetailDrawer
        job={selectedJob}
        isOpen={Boolean(selectedJob)}
        onClose={() => setSelectedJobId(null)}
        onUpdateJob={handleUpdateJob}
        onDiscussWithAtlas={(job) => {
          setSelectedJobId(null);
          if (onDiscussWithAtlas) {
            onDiscussWithAtlas(job);
          }
        }}
        onArchiveJob={(job) => setArchivingJob(job)}
      />

      {/* Archive & Memory Update Modal Dialog */}
      <ArchiveJobModal
        job={archivingJob}
        isOpen={Boolean(archivingJob)}
        onClose={() => setArchivingJob(null)}
        onConfirmArchive={handleConfirmArchive}
      />
    </div>
  );
}
