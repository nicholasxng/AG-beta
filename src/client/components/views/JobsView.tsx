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
import { ApplicationSimulatorDrawer } from '../jobs/ApplicationSimulatorDrawer';
import { ArchiveJobModal, ArchiveFeedback } from '../jobs/ArchiveJobModal';
import { MOCK_TRACKED_JOBS } from '../../mocks/jobMocks';
import { TrackedJobApplication, TrackedJobApplicationPatch, PipelineStage, PIPELINE_STAGES, SimulationVerdict } from '../../types/jobs';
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
    counts,
    verdictFilter,
    setVerdictFilter,
    includeMismatches,
    setIncludeMismatches,
    moveJobStage,
    updateJob,
    archiveJob,
    togglePunchlistItem,
    resimulateJob,
    triggerDiscovery,
    clearError,
  } = useJobPipeline(initialJobs);

  const [selectedJobId, setSelectedJobId] = useState<string | null>(null);
  const [archivingJob, setArchivingJob] = useState<TrackedJobApplication | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [filterType, setFilterType] = useState<
    'all' | 'remote' | 'high_match' | 'staff' | 'direct_match' | 'adjacent_match' | 'stretch' | 'mismatch'
  >('all');
  const [isDiscovering, setIsDiscovering] = useState(false);
  const [discoveryNotification, setDiscoveryNotification] = useState<string | null>(null);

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

      // Mismatch visibility guard: if mismatches are excluded and the filter is not explicitly set to 'mismatch'
      if (!includeMismatches && filterType !== 'mismatch' && job.simulation?.verdict === 'mismatch') {
        return false;
      }

      // Filter chips
      if (filterType === 'remote') return job.location.isRemote;
      if (filterType === 'high_match') return (job.scoringDetails?.compositeScore ?? job.simulation?.substantiveScore ?? 0) >= 90;
      if (filterType === 'staff') return ['staff', 'principal', 'lead'].includes(job.level);
      if (filterType === 'direct_match') return job.simulation?.verdict === 'direct_match';
      if (filterType === 'adjacent_match') return job.simulation?.verdict === 'adjacent_match';
      if (filterType === 'stretch') return job.simulation?.verdict === 'stretch';
      if (filterType === 'mismatch') return job.simulation?.verdict === 'mismatch';

      return true;
    });
  }, [jobs, searchQuery, filterType, includeMismatches]);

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

  return (
    <div className="h-full flex flex-col bg-brand-surface-low overflow-hidden">
      {/* Top Header Bar */}
      <header className="px-6 py-4 border-b border-gray-200 dark:border-brand-outline-variant bg-white dark:bg-brand-surface flex items-center justify-between gap-3 shrink-0 h-16 min-h-[64px]">
        <div className="flex items-center gap-2.5 min-w-0">
          <h2 className="text-lg font-bold font-['Epilogue',sans-serif] text-brand-on-surface tracking-tight truncate">Job Pipeline</h2>
          <span className="bg-gray-100 dark:bg-brand-surface-high text-brand-on-surface text-[11px] font-bold px-2.5 py-0.5 rounded-full shrink-0">
            {activeCount} Active
          </span>
        </div>

        {/* Action buttons */}
        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={handleTriggerDiscovery}
            disabled={isDiscovering || isLoading}
            className="h-9 px-3.5 py-2 rounded-lg bg-brand-primary hover:bg-blue-700 text-white text-xs font-semibold shadow-2xs inline-flex items-center justify-center gap-1.5 transition-all disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
            title={isLoading ? 'Connecting to pipeline...' : 'Run Artemis Scan'}
          >
            <RefreshCw size={14} className={isDiscovering || isLoading ? 'animate-spin text-white' : ''} />
            <span>{isDiscovering ? 'Scanning boards...' : isLoading ? 'Connecting...' : 'Run Artemis Scan'}</span>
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
              data-testid="filter-chip-all"
              onClick={() => {
                setFilterType('all');
                setVerdictFilter('all');
              }}
              className={`text-[12px] font-semibold px-3 py-1 rounded-full transition-colors ${
                filterType === 'all'
                  ? 'bg-brand-primary text-white'
                  : 'bg-gray-100 dark:bg-brand-surface-high text-brand-on-surface-variant hover:bg-gray-200'
              }`}
            >
              All Roles
            </button>
            <button
              data-testid="filter-chip-direct"
              onClick={() => {
                const next = filterType === 'direct_match' ? 'all' : 'direct_match';
                setFilterType(next);
                setVerdictFilter(next);
              }}
              className={`text-[12px] font-semibold px-3 py-1 rounded-full transition-colors ${
                filterType === 'direct_match'
                  ? 'bg-emerald-600 text-white'
                  : 'bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800'
              }`}
            >
              Direct Match
            </button>
            <button
              data-testid="filter-chip-adjacent"
              onClick={() => {
                const next = filterType === 'adjacent_match' ? 'all' : 'adjacent_match';
                setFilterType(next);
                setVerdictFilter(next);
              }}
              className={`text-[12px] font-semibold px-3 py-1 rounded-full transition-colors ${
                filterType === 'adjacent_match'
                  ? 'bg-blue-600 text-white'
                  : 'bg-blue-50 text-blue-700 border border-blue-200 hover:bg-blue-100 dark:bg-blue-950/40 dark:text-blue-300 dark:border-blue-800'
              }`}
            >
              Adjacent
            </button>
            <button
              data-testid="filter-chip-stretch"
              onClick={() => {
                const next = filterType === 'stretch' ? 'all' : 'stretch';
                setFilterType(next);
                setVerdictFilter(next);
              }}
              className={`text-[12px] font-semibold px-3 py-1 rounded-full transition-colors ${
                filterType === 'stretch'
                  ? 'bg-amber-600 text-white'
                  : 'bg-amber-50 text-amber-700 border border-amber-200 hover:bg-amber-100 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800'
              }`}
            >
              Stretch
            </button>
            <button
              data-testid="filter-chip-remote"
              onClick={() => setFilterType(filterType === 'remote' ? 'all' : 'remote')}
              className={`text-[12px] font-semibold px-3 py-1 rounded-full transition-colors ${
                filterType === 'remote'
                  ? 'bg-brand-primary text-white'
                  : 'bg-gray-100 dark:bg-brand-surface-high text-brand-on-surface-variant hover:bg-gray-200'
              }`}
            >
              Remote
            </button>
            <button
              data-testid="filter-chip-high-match"
              onClick={() => setFilterType(filterType === 'high_match' ? 'all' : 'high_match')}
              className={`text-[12px] font-semibold px-3 py-1 rounded-full transition-colors ${
                filterType === 'high_match'
                  ? 'bg-brand-primary text-white'
                  : 'bg-gray-100 dark:bg-brand-surface-high text-brand-on-surface-variant hover:bg-gray-200'
              }`}
            >
              ✨ 90%+ Match
            </button>
            <button
              data-testid="filter-chip-staff"
              onClick={() => setFilterType(filterType === 'staff' ? 'all' : 'staff')}
              className={`text-[12px] font-semibold px-3 py-1 rounded-full transition-colors ${
                filterType === 'staff'
                  ? 'bg-brand-primary text-white'
                  : 'bg-gray-100 dark:bg-brand-surface-high text-brand-on-surface-variant hover:bg-gray-200'
              }`}
            >
              Staff / Lead
            </button>
            <button
              data-testid="filter-chip-mismatch"
              onClick={() => {
                const next = filterType === 'mismatch' ? 'all' : 'mismatch';
                setFilterType(next);
                setVerdictFilter(next);
                if (next === 'mismatch') {
                  setIncludeMismatches(true);
                }
              }}
              className={`text-[12px] font-semibold px-3 py-1 rounded-full transition-colors ${
                filterType === 'mismatch'
                  ? 'bg-slate-700 text-white'
                  : 'bg-slate-100 text-slate-700 border border-slate-200 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700'
              }`}
            >
              Mismatches {counts.mismatchCount > 0 ? `(${counts.mismatchCount})` : ''}
            </button>
          </div>
        </div>
      </div>

      {/* Pending Re-simulation Notice */}
      {counts.pendingResimulationCount > 0 && (
        <div
          data-testid="pending-resimulation-banner"
          className="mx-6 mt-3 px-4 py-2.5 rounded-xl bg-amber-50/80 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/40 flex items-center justify-between text-xs text-amber-800 dark:text-amber-200"
        >
          <div className="flex items-center gap-2">
            <AlertCircle size={15} className="shrink-0 text-amber-600 dark:text-amber-400" />
            <span>
              <strong>{counts.pendingResimulationCount} {counts.pendingResimulationCount === 1 ? 'role requires' : 'roles require'}</strong> CV upload or re-simulation for verified ATS screening.
            </span>
          </div>
          <span className="text-[11px] font-semibold text-amber-700 dark:text-amber-300">
            Open role drawer to verify
          </span>
        </div>
      )}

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

      {/* Slide-out Sheet Detail Drawer / Application Simulator Drawer */}
      {selectedJob?.simulation ? (
        <ApplicationSimulatorDrawer
          job={selectedJob}
          isOpen={Boolean(selectedJob)}
          onClose={handleCloseSelectedJob}
          onUpdateJob={handleUpdateJob}
          onTogglePunchlistItem={togglePunchlistItem}
          onResimulate={resimulateJob}
          onDiscussWithAtlas={handleDiscussWithAtlasDrawer}
          onArchiveJob={handleSetArchivingJob}
        />
      ) : (
        <JobDetailDrawer
          job={selectedJob}
          isOpen={Boolean(selectedJob)}
          onClose={handleCloseSelectedJob}
          onUpdateJob={handleUpdateJob}
          onDiscussWithAtlas={handleDiscussWithAtlasDrawer}
          onArchiveJob={handleSetArchivingJob}
        />
      )}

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
