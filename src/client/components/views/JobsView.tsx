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
import { TrackedJobApplication, TrackedJobApplicationPatch, PipelineStage, PIPELINE_STAGES } from '../../types/jobs';
import { useJobPipeline } from '../../hooks/useJobPipeline';
import { useResearchMission } from '../../hooks/useResearchMission';
import { MarketBriefingCard } from '../market-intel/MarketBriefingCard';
import { DossierDrawer } from '../market-intel/DossierDrawer';

export interface JobsViewProps {
  isMaximized?: boolean;
  onToggleMaximize?: () => void;
  onDiscussWithAtlas?: (job: TrackedJobApplication) => void;
  initialJobs?: TrackedJobApplication[];
}

export const JobsView = React.memo(function JobsView({ isMaximized = false, onToggleMaximize, onDiscussWithAtlas, initialJobs }: JobsViewProps) {
  const {
    jobs,
    isLoading,
    error: pipelineError,
    moveJobStage,
    updateJob,
    archiveJob,
    triggerDiscovery,
    clearError,
  } = useJobPipeline(initialJobs);

  const [selectedJobId, setSelectedJobId] = useState<string | null>(null);
  const [archivingJob, setArchivingJob] = useState<TrackedJobApplication | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [filterType, setFilterType] = useState<'all' | 'remote' | 'high_match' | 'staff'>('all');
  const [isDiscovering, setIsDiscovering] = useState(false);
  const [discoveryNotification, setDiscoveryNotification] = useState<string | null>(null);
  const [isDossierOpen, setIsDossierOpen] = useState(false);
  const researchMission = useResearchMission();

  // Selected job instance
  const selectedJob = useMemo(() => jobs.find((j) => j.identityHash === selectedJobId) || null, [jobs, selectedJobId]);

  // Derive suggested companies from active pipeline jobs for empty-state commission chips
  const suggestedCompanies = useMemo(() => {
    const names = jobs
      .map((j) => j.company?.trim())
      .filter((c): c is string => Boolean(c));
    return Array.from(new Set(names)).slice(0, 5);
  }, [jobs]);


  // ⚡ Bolt: Memoize event handlers to prevent unnecessary re-renders of memoized child components like KanbanColumn
  const handleSetArchivingJob = useCallback((job: TrackedJobApplication) => setArchivingJob(job), []);
  const handleCloseSelectedJob = useCallback(() => setSelectedJobId(null), []);
  const handleDiscussWithAtlasDrawer = useCallback((job: TrackedJobApplication) => {
    setSelectedJobId(null);
    if (onDiscussWithAtlas) {
      onDiscussWithAtlas(job);
    }
  }, [onDiscussWithAtlas]);
  const handleCloseArchivingJob = useCallback(() => setArchivingJob(null), []);
  const handleCloseDossier = useCallback(() => setIsDossierOpen(false), []);

  // Select job and clear unread indicator per FR-004
  const handleSelectJob = useCallback(
    (job: TrackedJobApplication) => {
      setSelectedJobId(job.identityHash);
      if (job.isUnread) {
        updateJob(job.identityHash, { isUnread: false }).catch(() => {});
      }
    },
    [updateJob],
  );

  // Handle stage transitions with optimistic rollback
  const handleMoveStage = useCallback(
    async (jobId: string, newStage: PipelineStage) => {
      try {
        await moveJobStage(jobId, newStage);
      } catch (err: any) {
        setDiscoveryNotification(`Failed to move job to ${newStage}. Changes have been rolled back.`);
        setTimeout(() => setDiscoveryNotification(null), 5000);
      }
    },
    [moveJobStage],
  );

  // Update full job object (passing strict patch)
  const handleUpdateJob = useCallback(
    async (updated: TrackedJobApplication) => {
      try {
        const patch: TrackedJobApplicationPatch = {
          stage: updated.stage,
          presentationStatus:
            updated.presentationStatus ||
            (updated.stage ? (updated.stage === 'inbox' ? 'PENDING_PRESENTATION' : 'PRESENTED') : undefined),
          userNotes: updated.userNotes,
          targetSalary: updated.targetSalary,
          appliedDate: updated.appliedDate,
          interviews: updated.interviews,
          checklist: updated.checklist,
          isUnread: updated.isUnread,
          contactName: updated.contactName,
          contactRole: updated.contactRole,
          backgroundFit: updated.backgroundFit,
        };
        await updateJob(updated.identityHash, patch);
      } catch (err: any) {
        setDiscoveryNotification(`Failed to save job updates: ${err.message || 'Error'}`);
        setTimeout(() => setDiscoveryNotification(null), 4000);
      }
    },
    [updateJob],
  );

  // Handle archiving or permanently deleting a job with feedback
  const handleConfirmArchive = useCallback(
    async (job: TrackedJobApplication, feedback: ArchiveFeedback) => {
      try {
        const result = await archiveJob(job.identityHash, feedback);
        if (feedback.permanentDelete) {
          setDiscoveryNotification(`Permanently deleted ${job.title} at ${job.company}.`);
        } else if (result?.memoryUpdated && result.exclusionsAppended && result.exclusionsAppended.length > 0) {
          setDiscoveryNotification(
            `Archived ${job.company}! Atlas updated your Search Brief memory with exclusion: [${result.exclusionsAppended.join(', ')}].`,
          );
        } else if (result?.memoryUpdated) {
          setDiscoveryNotification(`Archived ${job.company}! Atlas noted your feedback in long-term memory.`);
        } else {
          setDiscoveryNotification(`Archived ${job.company}.`);
        }
      } catch (err: any) {
        setDiscoveryNotification(`Failed to archive ${job.company}. Rolled back changes.`);
      } finally {
        setTimeout(() => setDiscoveryNotification(null), 5000);
      }

      if (selectedJobId === job.identityHash) {
        setSelectedJobId(null);
      }
    },
    [archiveJob, selectedJobId],
  );

  // Trigger Artemis Background Discovery
  const handleTriggerDiscovery = async () => {
    if (isDiscovering || isLoading) return;
    setIsDiscovering(true);
    setDiscoveryNotification(null);

    try {
      const res = await triggerDiscovery();
      setDiscoveryNotification(res.message);
    } catch (err: any) {
      setDiscoveryNotification(`Discovery scan failed: ${err.message || 'Network error'}`);
    } finally {
      setIsDiscovering(false);
      setTimeout(() => setDiscoveryNotification(null), 6000);
    }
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
    // FR-004: New jobs in Inbox sort by retrieval timestamp descending
    map.inbox.sort((a, b) => {
      const timeA = new Date(a.retrievedAt || a.publishedAt || 0).getTime();
      const timeB = new Date(b.retrievedAt || b.publishedAt || 0).getTime();
      return timeB - timeA;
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
          </div>

          {/* Action buttons */}
          <div className="flex items-center gap-2.5">
            <button
              onClick={() => setIsDossierOpen(true)}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-brand-outline-variant hover:bg-brand-surface-low text-brand-on-surface text-[13px] font-semibold transition-all"
              title="View Research Playbooks & Dossiers"
            >
              <Sparkles size={14} className="text-brand-primary" />
              <span>Research Playbooks</span>
            </button>

            <button
              onClick={handleTriggerDiscovery}
              disabled={isDiscovering || isLoading}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-brand-outline-variant hover:bg-brand-surface-low text-brand-on-surface text-[13px] font-semibold transition-all disabled:opacity-50 disabled:cursor-not-allowed"
              title={isLoading ? 'Connecting to pipeline...' : 'Run Artemis Scan'}
            >
              <RefreshCw size={14} className={isDiscovering || isLoading ? 'animate-spin text-brand-primary' : ''} />
              {isDiscovering ? 'Scanning boards...' : isLoading ? 'Connecting...' : 'Run Artemis Scan'}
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

        {/* Pipeline Error or Discovery Toast */}
        {(pipelineError || discoveryNotification) && (
          <div
            className={`p-3 rounded-lg border text-[13px] flex items-center justify-between animate-fadeIn ${
              pipelineError
                ? 'bg-red-50 dark:bg-red-950/40 border-red-200 dark:border-red-800 text-red-800 dark:text-red-300'
                : 'bg-blue-50 dark:bg-blue-950/40 border-blue-200 dark:border-blue-800 text-blue-800 dark:text-blue-300'
            }`}
          >
            <div className="flex items-center gap-2">
              {pipelineError ? (
                <AlertCircle size={15} className="text-red-600 dark:text-red-400 shrink-0" />
              ) : (
                <Sparkles size={15} className="text-brand-primary shrink-0" />
              )}
              <span>{pipelineError || discoveryNotification}</span>
            </div>
            <button
              onClick={() => {
                if (pipelineError) clearError();
                setDiscoveryNotification(null);
              }}
              className="text-xs font-bold hover:underline"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* Search and Filters Bar */}
        <div className="flex items-center justify-between gap-4 flex-wrap pt-1">
          <div className="relative flex-1 min-w-[200px] max-w-sm">
            <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-brand-outline" />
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

      {/* Ambient Market Intelligence Briefing Card (FR-012, SC-001) */}
      <div className="px-6 pt-4 shrink-0">
        <MarketBriefingCard />
      </div>

      {/* Kanban Board Canvas */}
      <div className="flex-1 overflow-x-auto p-6 bg-brand-surface-low/50 relative">
        {isLoading && jobs.length === 0 && (
          <div
            data-testid="pipeline-connecting-indicator"
            className="absolute top-3 left-6 z-10 flex items-center gap-2 px-3 py-1 rounded-full bg-blue-50/90 dark:bg-blue-950/80 border border-blue-200 dark:border-blue-800 text-[11px] font-medium text-blue-700 dark:text-blue-300 shadow-sm animate-pulse"
          >
            <RefreshCw size={11} className="animate-spin text-brand-primary" />
            <span>Connecting to job pipeline...</span>
          </div>
        )}
        <div className="flex gap-5 h-full min-w-max pb-2">
          {PIPELINE_STAGES.map((stageConfig) => (
            <KanbanColumn
              key={stageConfig.id}
              stage={stageConfig}
              jobs={jobsByStage[stageConfig.id]}
              onSelectJob={handleSelectJob}
              onMoveStage={handleMoveStage}
              onDiscussWithAtlas={onDiscussWithAtlas}
              onArchiveJob={handleSetArchivingJob}
            />
          ))}
        </div>
      </div>

      {/* Slide-out Sheet Detail Drawer */}
      <JobDetailDrawer
        job={selectedJob}
        isOpen={Boolean(selectedJob)}
        onClose={handleCloseSelectedJob}
        onUpdateJob={handleUpdateJob}
        onDiscussWithAtlas={handleDiscussWithAtlasDrawer}
        onArchiveJob={handleSetArchivingJob}
      />

      {/* Archive & Memory Update Modal Dialog */}
      <ArchiveJobModal
        key={archivingJob?.identityHash || 'none'}
        job={archivingJob}
        isOpen={Boolean(archivingJob)}
        onClose={handleCloseArchivingJob}
        onConfirmArchive={handleConfirmArchive}
      />

      {/* Research Intelligence Dossier Drawer (T035, SC-006, US2) */}
      <DossierDrawer
        isOpen={isDossierOpen}
        onClose={handleCloseDossier}
        dossier={researchMission.dossier}
        isLoading={researchMission.isLoading || researchMission.isPolling}
        progressState={researchMission.mission?.progressState}
        suggestedTopics={suggestedCompanies}
        onCommissionInvestigation={async (topicOrPrompt) => {
          await researchMission.commissionMission(topicOrPrompt);
        }}
        onRefreshInvestigation={async (topic) => {
          await researchMission.commissionMission(`Refresh investigation for ${topic}`);
        }}
        onSubmitFeedback={async (rating, notes, actions) => {
          return await researchMission.submitFeedback(rating, notes, actions);
        }}
      />
    </div>
  );
});
