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
  AlertTriangle,
} from 'lucide-react';
import { KanbanColumn } from '../jobs/KanbanColumn';
import { JobDetailDrawer } from '../jobs/JobDetailDrawer';
import { ArchiveJobModal, ArchiveFeedback } from '../jobs/ArchiveJobModal';
import { MOCK_TRACKED_JOBS } from '../../mocks/jobMocks';
import { TrackedJobApplication, TrackedJobApplicationPatch, PipelineStage, PIPELINE_STAGES } from '../../types/jobs';
import { useJobPipeline } from '../../hooks/useJobPipeline';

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
    reverifyJobs,
    clearError,
  } = useJobPipeline(initialJobs);

  const [selectedJobId, setSelectedJobId] = useState<string | null>(null);
  const [archivingJob, setArchivingJob] = useState<TrackedJobApplication | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [filterType, setFilterType] = useState<'all' | 'remote' | 'high_match' | 'staff'>('all');
  const [isDiscovering, setIsDiscovering] = useState(false);
  const [isReverifying, setIsReverifying] = useState(false);
  const [discoveryNotification, setDiscoveryNotification] = useState<string | null>(null);
  const [discoveryTone, setDiscoveryTone] = useState<'info' | 'warning'>('info');

  // Selected job instance
  const selectedJob = useMemo(() => jobs.find((j) => j.identityHash === selectedJobId) || null, [jobs, selectedJobId]);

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
  // Select job and clear unread indicator silently per FR-004
  const handleSelectJob = useCallback(
    (job: TrackedJobApplication) => {
      setSelectedJobId(job.identityHash);
      if (job.isUnread) {
        updateJob(job.identityHash, { isUnread: false }, { silent: true }).catch(() => {});
      }
    },
    [updateJob],
  );

  const handleReverifyJobs = useCallback(async () => {
    if (isReverifying) return;
    setIsReverifying(true);
    setDiscoveryTone('info');
    setDiscoveryNotification('Re-checking job application links for staleness...');
    try {
      const res = await reverifyJobs();
      if (res.staleCount > 0) {
        setDiscoveryTone('warning');
        setDiscoveryNotification(
          `Re-check complete: ${res.staleCount} listing${res.staleCount === 1 ? ' is' : 's are'} closed or unavailable.`,
        );
      } else {
        setDiscoveryTone('info');
        setDiscoveryNotification(
          `Re-check complete: All ${res.scanned} active job links are verified and open.`,
        );
      }
      setTimeout(() => setDiscoveryNotification(null), 6000);
    } catch (err: any) {
      setDiscoveryTone('warning');
      setDiscoveryNotification(`Link check failed: ${err.message || 'Unknown error'}`);
      setTimeout(() => setDiscoveryNotification(null), 5000);
    } finally {
      setIsReverifying(false);
    }
  }, [reverifyJobs, isReverifying]);

  // Handle stage transitions with optimistic rollback
  const handleMoveStage = useCallback(
    async (jobId: string, newStage: PipelineStage) => {
      try {
        await moveJobStage(jobId, newStage);
      } catch (err: any) {
        setDiscoveryTone('warning');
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
        setDiscoveryTone('warning');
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
        setDiscoveryTone('info');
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
        setDiscoveryTone('warning');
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
    setDiscoveryTone('info');

    try {
      const res = await triggerDiscovery();
      setDiscoveryNotification(res.message);
      setDiscoveryTone(res.tone);
    } catch (err: any) {
      setDiscoveryTone('warning');
      setDiscoveryNotification(`Discovery scan failed: ${err.message || 'Network error'}`);
    } finally {
      setIsDiscovering(false);
    }
  };

  // Filtered jobs
  const filteredJobs = useMemo(() => {
    // ⚡ Bolt: Cache lowercase query outside the loop to reduce O(N) string conversions to O(1)
    // Impact: Prevents N redundant lowercase operations on every keystroke
    const lowerQuery = searchQuery.toLowerCase();
    return jobs.filter((job) => {
      // Search matching
      const matchesSearch =
        // ⚡ Bolt: Short-circuit search check when query is empty to avoid O(2N) redundant string allocations
        !lowerQuery ||
        job.title.toLowerCase().includes(lowerQuery) ||
        job.company.toLowerCase().includes(lowerQuery);

      if (!matchesSearch) return false;

      // Filter chips
      if (filterType === 'remote') return job.location.isRemote;
      if (filterType === 'high_match') {
        return job.scoringDetails.jev
          ? job.scoringDetails.jev.defensibility === 'exceptional_direct_hire'
          : job.scoringDetails.compositeScore >= 90;
      }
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
    // ⚡ Bolt: Replace O(N log N) expensive Date parsing inside sort with O(1) lexicographical ISO string comparison
    map.inbox.sort((a, b) => {
      const timeA = a.retrievedAt || a.publishedAt || "";
      const timeB = b.retrievedAt || b.publishedAt || "";
      if (timeA < timeB) return 1;
      if (timeA > timeB) return -1;
      return 0;
    });
    return map;
  }, [filteredJobs]);

  // ⚡ Bolt: Memoize counts in a single pass to prevent O(3N) recalculation on every render
  const { activeCount, interviewingCount, offerCount } = useMemo(() => {
    let active = 0, interviewing = 0, offer = 0;
    for (let i = 0; i < jobs.length; i++) {
      const stage = jobs[i].stage;
      if (stage !== 'archived') active++;
      if (stage === 'interviewing') interviewing++;
      if (stage === 'offer') offer++;
    }
    return { activeCount: active, interviewingCount: interviewing, offerCount: offer };
  }, [jobs]);

  const isWarning = discoveryTone === 'warning';

  return (
    <div className="h-full flex flex-col bg-brand-surface-low overflow-hidden">
      {/* Top Header Bar */}
      <header className="px-4 sm:px-6 py-3 border-b border-gray-200 dark:border-brand-outline-variant bg-white dark:bg-brand-surface flex items-center justify-between gap-2 shrink-0 min-h-[64px]">
        <div className="flex items-center gap-2 shrink-0">
          <h2 className="text-base sm:text-lg font-bold font-['Epilogue',sans-serif] text-brand-on-surface tracking-tight whitespace-nowrap">Job Pipeline</h2>
          <span className="bg-gray-100 dark:bg-brand-surface-high text-brand-on-surface text-[11px] font-bold px-2 py-0.5 rounded-full shrink-0">
            {activeCount} Active
          </span>
        </div>

        {/* Action buttons */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleTriggerDiscovery}
            disabled={isDiscovering || isLoading}
            className="h-9 px-3 py-1.5 rounded-lg bg-brand-primary hover:bg-blue-700 text-white text-xs font-semibold shadow-2xs inline-flex items-center justify-center gap-1.5 transition-all disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer shrink-0"
            title={isLoading ? 'Connecting to pipeline...' : 'Run Artemis Scan'}
          >
            <RefreshCw size={13} className={isDiscovering || isLoading ? 'animate-spin text-white' : ''} />
            <span className="hidden sm:inline">{isDiscovering ? 'Scanning...' : isLoading ? 'Connecting...' : 'Run Artemis Scan'}</span>
            <span className="sm:hidden">{isDiscovering ? 'Scanning...' : 'Scan'}</span>
          </button>

          <button
            type="button"
            onClick={handleReverifyJobs}
            disabled={isReverifying || isDiscovering || isLoading}
            className="h-9 px-2.5 sm:px-3 py-1.5 rounded-lg bg-brand-surface-container hover:bg-brand-surface-high text-brand-on-surface text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-all disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer shrink-0"
            title="Re-verify job links for closed or expired postings"
          >
            <RefreshCw size={13} className={isReverifying ? 'animate-spin text-brand-primary' : ''} />
            <span className="hidden sm:inline">{isReverifying ? 'Verifying...' : 'Re-check Links'}</span>
            <span className="sm:hidden">{isReverifying ? '...' : 'Check Links'}</span>
          </button>

          {onToggleMaximize && (
            <button
              type="button"
              onClick={onToggleMaximize}
              className="h-9 flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-brand-surface-container hover:bg-brand-surface-high text-brand-on-surface text-[13px] font-semibold transition-colors"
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
      </header>

      {/* Sub-toolbar: Error banner & Search/Filter Controls */}
      <div className="px-6 py-3.5 border-b border-gray-200 dark:border-brand-outline-variant bg-white dark:bg-brand-surface shrink-0 space-y-3">

        {/* Pipeline Error or Discovery Toast */}
        {(pipelineError || discoveryNotification) && (
          <div
            role="status"
            aria-live="polite"
            aria-atomic="true"
            className={`p-3 rounded-lg border text-[13px] flex items-center justify-between animate-fadeIn ${
              pipelineError
                ? 'bg-red-50 dark:bg-red-950/40 border-red-200 dark:border-red-800 text-red-800 dark:text-red-300'
                : isWarning
                  ? 'bg-amber-50 dark:bg-amber-950/40 border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-300'
                  : 'bg-blue-50 dark:bg-blue-950/40 border-blue-200 dark:border-blue-800 text-blue-800 dark:text-blue-300'
            }`}
          >
            <div className="flex items-center gap-2">
              {pipelineError ? (
                <AlertCircle size={15} className="text-red-600 dark:text-red-400 shrink-0" />
              ) : isWarning ? (
                <AlertTriangle size={15} className="text-amber-600 dark:text-amber-400 shrink-0" />
              ) : (
                <Sparkles size={15} className="text-brand-primary shrink-0" />
              )}
              <span>{pipelineError || discoveryNotification}</span>
            </div>
            <button
              type="button"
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
    </div>
  );
});
