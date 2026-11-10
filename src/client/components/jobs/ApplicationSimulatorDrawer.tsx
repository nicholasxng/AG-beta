import { useState, useEffect, useRef, useContext, useMemo, useCallback } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import ReactMarkdown from 'react-markdown';
import { formatJobDescriptionMarkdown } from './jobDescriptionFormatter';
import { X, ExternalLink, Sparkles, CheckCircle2, AlertTriangle, AlertCircle, Copy, Check, RefreshCw, Info, Shield, Archive, FileText, CalendarPlus, Trash2, Plus } from 'lucide-react';
import { TrackedJobApplication, getVerdictBadgeConfig, PIPELINE_STAGES } from '../../types/jobs';
import { useJobDetailForm } from '../../hooks/useJobDetailForm';
import { replaceResume } from '../../lib/resumeUpload';
import { AuthContext } from '../../hooks/useAuth';
import { WorkflowStateContext } from '../../hooks/useAgentWorkflow';
import { ATS_TRUTH_GUARDRAIL_NOTICE } from '../../../server/agents/job-finder/prompts';

export interface ApplicationSimulatorDrawerProps {
  job: TrackedJobApplication | null;
  isOpen: boolean;
  onClose: () => void;
  onUpdateJob?: (updated: TrackedJobApplication) => void;
  onTogglePunchlistItem?: (
    identityHash: string,
    punchlistId: string,
    completed: boolean,
  ) => Promise<unknown> | unknown;
  onResimulate?: (identityHash: string) => Promise<unknown> | unknown;
  onDiscussWithAtlas?: (job: TrackedJobApplication) => void;
  onArchiveJob?: (job: TrackedJobApplication) => void;
}

export function ApplicationSimulatorDrawer({
  job,
  isOpen,
  onClose,
  onUpdateJob,
  onTogglePunchlistItem,
  onResimulate,
  onDiscussWithAtlas,
  onArchiveJob,
}: ApplicationSimulatorDrawerProps) {
  // Read the app-level contexts directly rather than through useAuth()/
  // useWorkflowState() so the drawer still renders in isolation (component
  // tests, storybook-style previews) without the providers mounted.
  const auth = useContext(AuthContext);
  const workflow = useContext(WorkflowStateContext);
  const resumeFileInputRef = useRef<HTMLInputElement>(null);
  const [isResumeUploading, setIsResumeUploading] = useState(false);
  const [resumeError, setResumeError] = useState<string | null>(null);

  const [showEmpathyPopover, setShowEmpathyPopover] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [isResimulating, setIsResimulating] = useState(false);
  const [activeResimulateStep, setActiveResimulateStep] = useState<number | null>(null);

  const noopUpdate = useCallback((_j: TrackedJobApplication) => {}, []);
  const {
    activeTab,
    setActiveTab,
    newNote,
    setNewNote,
    targetSalaryInput,
    setTargetSalaryInput,
    newTaskText,
    setNewTaskText,
    newInterviewName,
    setNewInterviewName,
    newInterviewDate,
    setNewInterviewDate,
    newInterviewInterviewer,
    setNewInterviewInterviewer,
    showAddInterview,
    setShowAddInterview,
    handleSaveNotes,
    handleClose,
    handleStageChange,
    handleToggleChecklist,
    handleAddChecklistTask,
    handleDeleteChecklistTask,
    handleAddInterview,
    handleToggleInterviewStatus,
    handleDeleteInterview,
  } = useJobDetailForm(job, onUpdateJob || noopUpdate, onClose);

  const formattedDescription = useMemo(
    () => (job?.descriptionText ? formatJobDescriptionMarkdown(job.descriptionText) : ''),
    [job?.descriptionText],
  );

  // Keyboard accessibility: Escape key listener
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        handleClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, handleClose]);

  const simulation = job?.simulation;
  const simulationProgress = job?.simulationProgress;
  const completedIds = useMemo(
    () => simulationProgress?.completedPunchlistIds || [],
    [simulationProgress?.completedPunchlistIds],
  );

  const punchlist = useMemo(
    () => simulation?.tailoringPunchlist || [],
    [simulation?.tailoringPunchlist],
  );

  const completedCount = useMemo(
    () => punchlist.filter((item) => completedIds.includes(item.id)).length,
    [punchlist, completedIds],
  );

  const dimensionalBreakdown = useMemo(() => {
    const rawBreakdown = (simulation as any)?.dimensionalBreakdown || (simulation as any)?.breakdown;
    return {
      roleAlignmentPoints:
        rawBreakdown?.roleAlignmentPoints ?? rawBreakdown?.roleAlignmentDefensibility ?? 0,
      functionalDepthPoints:
        rawBreakdown?.functionalDepthPoints ?? rawBreakdown?.functionalDepthScore ?? 0,
      locationStatus: rawBreakdown?.locationStatus ?? 'pass',
      compensationStatus: rawBreakdown?.compensationStatus ?? 'pass',
    };
  }, [simulation]);

  const functionalDepthLevel = useMemo(() => {
    const raw = (simulation as any)?.functionalDepthLevel ?? (simulation as any)?.breakdown?.functionalDepthLevel;
    return typeof raw === 'number' ? raw : undefined;
  }, [simulation]);

  const atsDiagnosis = useMemo(() => {
    const rawAts = (simulation as any)?.atsScreenDiagnosis || (simulation as any)?.atsDiagnosis;
    const isVulnerable = rawAts?.isVulnerable ?? rawAts?.atsScreenVulnerable ?? false;
    const missingKeywords: string[] = rawAts?.missingKeywords || [];
    const analogousBridges: any[] = rawAts?.analogousBridges || [];
    const guidance: string = ATS_TRUTH_GUARDRAIL_NOTICE;
    return {
      isVulnerable,
      missingKeywords,
      analogousBridges,
      guidance,
    };
  }, [simulation]);

  const handleCopy = useCallback(async (id: string, text?: string) => {
    if (!text) return;
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(text);
      } else {
        const textArea = document.createElement('textarea');
        textArea.value = text;
        document.body.appendChild(textArea);
        textArea.select();
        document.execCommand('copy');
        document.body.removeChild(textArea);
      }
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 2000);
    } catch (err) {
      console.warn('Clipboard write warning (falling back to visual confirmation):', err);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 2000);
    }
  }, []);

  const handleResimulateClick = useCallback(async () => {
    if (!job || !onResimulate || isResimulating) return;
    setIsResimulating(true);

    // Live stepper animation sequence
    setActiveResimulateStep(1);
    const t1 = setTimeout(() => setActiveResimulateStep(2), 250);
    const t2 = setTimeout(() => setActiveResimulateStep(3), 500);
    const t3 = setTimeout(() => setActiveResimulateStep(4), 750);

    try {
      await onResimulate(job.identityHash);
    } catch (err) {
      console.error('Re-simulate error', err);
    } finally {
      clearTimeout(t1);
      clearTimeout(t2);
      clearTimeout(t3);
      setIsResimulating(false);
      setActiveResimulateStep(null);
    }
  }, [job, onResimulate, isResimulating]);

  const handleResumeFileChange = useCallback(
    async (event: React.ChangeEvent<HTMLInputElement>) => {
      const file = event.target.files?.[0];
      if (!file || !job) return;

      const threadId = workflow?.workflowThreadId ?? null;
      const userId = auth?.user?.uid;

      setIsResumeUploading(true);
      setResumeError(null);
      try {
        const result = await replaceResume(threadId, userId, file);
        if (!result.ok) {
          setResumeError(result.warning);
          return;
        }
        // Same refresh path as "Re-simulate with updated CV" so the drawer
        // picks up the verified evaluation now that a resume exists.
        await handleResimulateClick();
      } catch (err: any) {
        setResumeError(err?.message || 'Could not upload your resume. Please try again.');
      } finally {
        setIsResumeUploading(false);
        if (resumeFileInputRef.current) {
          resumeFileInputRef.current.value = '';
        }
      }
    },
    [job, workflow?.workflowThreadId, auth?.user?.uid, handleResimulateClick],
  );

  if (!job) return null;

  const verdict = simulation?.verdict || 'mismatch';
  const baseVerdictConfig = getVerdictBadgeConfig(verdict);
  const isProvisional = simulation?.evaluationMode === 'provisional_no_resume';
  const isHeuristic =
    simulation?.evaluationMode === 'heuristic_fallback' || job.needsResimulation;
  const isProvisionalVerdict =
    isProvisional ||
    isHeuristic ||
    job.needsResimulation === true ||
    simulation?.needsResimulation === true ||
    simulation === undefined;

  const verdictConfig = isProvisionalVerdict
    ? {
        ...baseVerdictConfig,
        label: `${baseVerdictConfig.label} (Provisional)`,
        badgeClassName: `${baseVerdictConfig.badgeBg} ${baseVerdictConfig.badgeText} border border-dashed ${baseVerdictConfig.badgeBorder}`,
      }
    : baseVerdictConfig;

  return (
    <AnimatePresence>
      {isOpen && (
        <>
          {/* Backdrop */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 0.35 }}
            exit={{ opacity: 0 }}
            onClick={handleClose}
            className="fixed inset-0 bg-black z-40"
          />

          {/* Slide-out Drawer */}
          <motion.div
            data-testid="application-simulator-drawer"
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ type: 'spring', damping: 28, stiffness: 280 }}
            className="fixed right-0 top-0 bottom-0 w-full max-w-xl bg-white dark:bg-brand-surface shadow-2xl z-50 border-l border-brand-outline-variant flex flex-col overflow-hidden font-sans"
          >
            <div data-testid="simulator-drawer" className="contents">
            {/* Drawer Header */}
            <div className="p-5 border-b border-gray-200 dark:border-brand-outline-variant bg-brand-surface-low shrink-0">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 mb-1 flex-wrap">
                    <span className="text-[11px] font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-brand-primary/10 text-brand-primary dark:text-blue-400">
                      {job.level}
                    </span>
                    <span className="text-[11px] font-semibold px-2 py-0.5 rounded bg-gray-100 dark:bg-brand-surface-high text-brand-on-surface-variant">
                      {job.source.atsProvider ? job.source.atsProvider.toUpperCase() : 'SEARCH'}
                    </span>
                    {job.location.isRemote && (
                      <span className="text-[11px] font-semibold px-2 py-0.5 rounded bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300">
                        Remote
                      </span>
                    )}
                  </div>
                  <h3 className="text-lg font-bold text-brand-on-surface leading-tight truncate">
                    {job.title}
                  </h3>
                  <p className="text-sm font-semibold text-brand-on-surface-variant flex items-center gap-2 mt-0.5">
                    <span>{job.company}</span>
                    {job.publishedSalary?.raw && (
                      <>
                        <span className="text-brand-outline">·</span>
                        <span className="text-emerald-700 dark:text-emerald-400 font-medium text-xs">
                          {job.publishedSalary.raw}
                        </span>
                      </>
                    )}
                  </p>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  {job.applicationUrl && (
                    <a
                      href={job.applicationUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      title="Open application URL"
                      className="p-1.5 rounded-lg hover:bg-gray-100 dark:hover:bg-brand-surface-high text-brand-outline hover:text-brand-primary transition-colors"
                    >
                      <ExternalLink size={18} />
                    </a>
                  )}
                  {onArchiveJob && (
                    <button
                      type="button"
                      onClick={() => onArchiveJob(job)}
                      title="Archive or dismiss this role"
                      className="p-1.5 rounded-lg hover:bg-red-50 dark:hover:bg-brand-surface-high text-brand-outline hover:text-red-600 transition-colors"
                    >
                      <Archive size={18} />
                    </button>
                  )}
                  <button
                    data-testid="close-drawer-btn"
                    onClick={handleClose}
                    title="Close drawer (Esc)"
                    className="p-1.5 rounded-lg hover:bg-gray-100 dark:hover:bg-brand-surface-high text-brand-outline hover:text-brand-on-surface transition-colors"
                  >
                    <X size={20} />
                  </button>
                </div>
              </div>

              {/* Edge Mode Banners */}
              {isProvisional && (
                <div
                  data-testid="provisional-banner"
                  className="mt-3 p-2.5 rounded-lg bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-900/40 text-xs"
                >
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2 text-blue-800 dark:text-blue-200">
                      <Info size={16} className="shrink-0 text-blue-600" />
                      <span>Resume Needed — Evaluated using your career preferences and memories.</span>
                    </div>
                    <button
                      data-testid="upload-cv-cta"
                      type="button"
                      onClick={() => resumeFileInputRef.current?.click()}
                      disabled={isResumeUploading}
                      className="px-2.5 py-1 rounded bg-blue-600 text-white font-semibold text-[11px] hover:bg-blue-700 transition-colors shrink-0 flex items-center gap-1 disabled:opacity-60"
                    >
                      {isResumeUploading ? (
                        <>
                          <RefreshCw size={12} className="animate-spin" />
                          Uploading…
                        </>
                      ) : (
                        'Add your resume →'
                      )}
                    </button>
                    <input
                      ref={resumeFileInputRef}
                      data-testid="drawer-resume-input"
                      type="file"
                      accept="application/pdf,.pdf"
                      className="hidden"
                      onChange={handleResumeFileChange}
                    />
                  </div>
                  {resumeError && (
                    <p
                      data-testid="drawer-resume-error"
                      role="alert"
                      className="mt-2 flex items-start gap-1.5 text-[11px] font-medium text-red-700 dark:text-red-300"
                    >
                      <AlertCircle size={13} className="shrink-0 mt-0.5" />
                      <span>{resumeError}</span>
                    </p>
                  )}
                </div>
              )}

              {isHeuristic && !isProvisional && (
                <div
                  data-testid="heuristic-banner"
                  className="mt-3 p-2 rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900/40 flex items-center gap-2 text-xs text-amber-800 dark:text-amber-300"
                >
                  <AlertTriangle size={15} className="shrink-0 text-amber-600" />
                  <span>Heuristic Screening — Run on-demand re-simulation to compute fresh rubrics.</span>
                </div>
              )}
            </div>

            {/* Navigation Tabs */}
            <div className="flex border-b border-brand-outline-variant bg-white dark:bg-brand-surface px-6 shrink-0">
              <button
                type="button"
                onClick={() => setActiveTab('fit')}
                className={`py-3 px-4 text-[13px] font-semibold border-b-2 transition-colors flex items-center gap-2 ${
                  activeTab === 'fit'
                    ? 'border-brand-primary text-brand-primary'
                    : 'border-transparent text-brand-on-surface-variant hover:text-brand-on-surface'
                }`}
              >
                <Sparkles size={15} />
                Simulation & Fit
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('tracker')}
                className={`py-3 px-4 text-[13px] font-semibold border-b-2 transition-colors flex items-center gap-2 ${
                  activeTab === 'tracker'
                    ? 'border-brand-primary text-brand-primary'
                    : 'border-transparent text-brand-on-surface-variant hover:text-brand-on-surface'
                }`}
              >
                <CheckCircle2 size={15} />
                Application Tracker
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('description')}
                className={`py-3 px-4 text-[13px] font-semibold border-b-2 transition-colors flex items-center gap-2 ${
                  activeTab === 'description'
                    ? 'border-brand-primary text-brand-primary'
                    : 'border-transparent text-brand-on-surface-variant hover:text-brand-on-surface'
                }`}
              >
                <FileText size={15} />
                Job Posting
              </button>
            </div>

            {activeTab === 'fit' && (
              <>
            {/* 4-Step Stepper Header */}
            <div
              data-testid="resimulate-stepper"
              data-resimulating={isResimulating ? 'true' : 'false'}
              data-active-step={activeResimulateStep ?? ''}
              className="bg-gray-50/80 dark:bg-brand-surface-lowest border-b border-gray-200 dark:border-brand-outline-variant px-5 py-2.5"
            >
              <div className="grid grid-cols-4 gap-2 text-[11px] font-semibold text-brand-on-surface-variant text-center">
                <div
                  data-testid="stepper-step-1"
                  data-active={activeResimulateStep === 1 ? 'true' : 'false'}
                  className={`py-1 rounded border transition-colors ${
                    activeResimulateStep === 1
                      ? 'bg-blue-600 text-white border-blue-600 animate-pulse'
                      : 'bg-white dark:bg-brand-surface border-gray-200 dark:border-brand-outline-variant/60'
                  }`}
                >
                  1. Hygiene & Dealbreakers
                </div>
                <div
                  data-testid="stepper-step-2"
                  data-active={activeResimulateStep === 2 ? 'true' : 'false'}
                  className={`py-1 rounded border transition-colors ${
                    activeResimulateStep === 2
                      ? 'bg-blue-600 text-white border-blue-600 animate-pulse'
                      : 'bg-white dark:bg-brand-surface border-gray-200 dark:border-brand-outline-variant/60'
                  }`}
                >
                  2. Role & Depth Scoring
                </div>
                <div
                  data-testid="stepper-step-3"
                  data-active={activeResimulateStep === 3 ? 'true' : 'false'}
                  className={`py-1 rounded border transition-colors ${
                    activeResimulateStep === 3
                      ? 'bg-blue-600 text-white border-blue-600 animate-pulse'
                      : 'bg-white dark:bg-brand-surface border-gray-200 dark:border-brand-outline-variant/60'
                  }`}
                >
                  3. ATS Keyword Screen
                </div>
                <div
                  data-testid="stepper-step-4"
                  data-active={activeResimulateStep === 4 ? 'true' : 'false'}
                  className={`py-1 rounded border transition-colors ${
                    activeResimulateStep === 4
                      ? 'bg-blue-600 text-white border-blue-600 animate-pulse'
                      : 'bg-white dark:bg-brand-surface border-gray-200 dark:border-brand-outline-variant/60'
                  }`}
                >
                  4. Tailoring Punchlist
                </div>
              </div>
            </div>

            {/* Drawer Body (Scrollable) */}
            <div className="flex-1 overflow-y-auto p-5 space-y-6">
              {/* STEP 1: Hygiene & Dealbreakers */}
              <div className="p-4 rounded-xl border border-gray-200 dark:border-brand-outline-variant bg-white dark:bg-brand-surface-lowest shadow-sm space-y-2.5">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-brand-on-surface-variant flex items-center gap-1.5">
                    <Shield size={14} className="text-blue-600" />
                    Stage 1: Ingestion, Hygiene & Dealbreakers
                  </h4>
                  {isProvisional ? (
                    <span
                      data-testid="hygiene-badge"
                      className="text-[11px] font-bold text-amber-700 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/40 px-2 py-0.5 rounded-full border border-dashed border-amber-200 dark:border-amber-900/40 flex items-center gap-1"
                    >
                      <AlertCircle size={12} />
                      Provisional (Preferences Only)
                    </span>
                  ) : isHeuristic ? (
                    <span
                      data-testid="hygiene-badge"
                      className="text-[11px] font-bold text-amber-700 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/40 px-2 py-0.5 rounded-full border border-amber-200 dark:border-amber-900/40 flex items-center gap-1"
                    >
                      <AlertCircle size={12} />
                      Heuristic Screening
                    </span>
                  ) : (
                    <span
                      data-testid="hygiene-badge"
                      className="text-[11px] font-bold text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/40 px-2 py-0.5 rounded-full border border-emerald-200 dark:border-emerald-900/40 flex items-center gap-1"
                    >
                      <CheckCircle2 size={12} />
                      Verified Pass
                    </span>
                  )}
                </div>
                <div className="grid grid-cols-2 gap-2 text-xs text-brand-on-surface-variant pt-1">
                  <div className="flex items-center gap-1.5">
                    <Check size={13} className="text-emerald-600 shrink-0" />
                    <span>30-Day Freshness Filter Passed</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <Check size={13} className="text-emerald-600 shrink-0" />
                    <span>Link Disposition Verified (&lt;3000ms)</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <Check size={13} className="text-emerald-600 shrink-0" />
                    <span>Location: {dimensionalBreakdown.locationStatus === 'pass' ? 'Match' : 'Neutral'}</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <Check size={13} className="text-emerald-600 shrink-0" />
                    <span>Compensation: {dimensionalBreakdown.compensationStatus === 'pass' ? 'Target Matched' : 'Neutral / Unlisted'}</span>
                  </div>
                </div>
              </div>

              {/* STEP 2: Role & Depth Scoring */}
              <div className="p-4 rounded-xl border border-gray-200 dark:border-brand-outline-variant bg-white dark:bg-brand-surface-lowest shadow-sm space-y-3.5">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <h4 className="text-xs font-bold uppercase tracking-wider text-brand-on-surface-variant">
                      Stage 2: Shift-Left Simulation & Verdict
                    </h4>
                    <div className="text-[12px] font-semibold uppercase tracking-wider text-blue-700 dark:text-blue-300">
                      Overall Artemis Compatibility
                    </div>
                    <div className="flex items-center gap-2 mt-1">
                      <span
                        data-testid="drawer-verdict-pill"
                        className={`text-xs font-extrabold px-2.5 py-0.5 rounded-full border ${verdictConfig.badgeClassName}`}
                      >
                        {verdictConfig.label}
                      </span>
                      <button
                        data-testid="verdict-empathy-trigger"
                        onClick={() => setShowEmpathyPopover((v) => !v)}
                        className="text-[11px] text-blue-600 hover:text-blue-800 dark:text-blue-400 font-semibold flex items-center gap-0.5 underline underline-offset-2"
                      >
                        <Info size={13} />
                        Why this verdict?
                      </button>
                    </div>
                  </div>

                  <div className="text-right">
                    <span className="text-[10px] uppercase font-bold text-brand-outline block">
                      Substantive Score
                    </span>
                    <span
                      data-testid="drawer-substantive-score"
                      className="text-2xl font-black text-brand-on-surface"
                    >
                      {simulation?.substantiveScore ?? 0}
                    </span>
                    <span className="text-[11px] font-bold text-brand-outline"> / 100</span>
                  </div>
                </div>

                {/* Empathy Popover / Rationale Panel */}
                {showEmpathyPopover && simulation && (
                  <div
                    data-testid="verdict-empathy-content"
                    className="p-3 rounded-lg bg-blue-50/70 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-900/40 text-xs text-brand-on-surface space-y-1.5"
                  >
                    <p className="font-semibold text-blue-900 dark:text-blue-200">
                      {simulation.verdictRationale}
                    </p>
                    <p className="italic text-brand-on-surface-variant">
                      {simulation.boardPlacementReason}
                    </p>
                  </div>
                )}

                {/* Rubric Breakdown Points */}
                <div className="grid grid-cols-2 gap-3 pt-1 border-t border-gray-100 dark:border-brand-outline-variant/60 text-xs">
                  <div>
                    <span className="text-[11px] text-brand-outline block font-medium">
                      Role Alignment Defensibility
                    </span>
                    <span className="font-bold text-brand-on-surface">
                      {dimensionalBreakdown.roleAlignmentPoints}
                    </span>
                    <span className="text-brand-outline"> / 50 pts</span>
                  </div>
                  <div>
                    <span className="text-[11px] text-brand-outline block font-medium">
                      Functional Competency Depth
                    </span>
                    <span className="font-bold text-brand-on-surface">
                      {functionalDepthLevel !== undefined ? (
                        <>Level {functionalDepthLevel} ({dimensionalBreakdown.functionalDepthPoints} / 50 pts)</>
                      ) : (
                        <>{dimensionalBreakdown.functionalDepthPoints} / 50 pts</>
                      )}
                    </span>
                  </div>
                </div>
              </div>

              {/* STEP 3: ATS Keyword Screen */}
              <div className="p-4 rounded-xl border border-gray-200 dark:border-brand-outline-variant bg-white dark:bg-brand-surface-lowest shadow-sm space-y-3">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-brand-on-surface-variant flex items-center gap-1.5">
                    <Sparkles size={14} className="text-blue-600" />
                    Stage 3: ATS Keyword Screen Reality Check
                  </h4>
                  <span
                    data-testid="ats-vulnerability-badge"
                    className={`text-[11px] font-bold px-2 py-0.5 rounded-full border ${
                      isProvisional
                        ? 'bg-amber-50 text-amber-800 dark:bg-amber-950/40 dark:text-amber-300 border-amber-200 border-dashed'
                        : isHeuristic
                        ? 'bg-amber-50 text-amber-800 dark:bg-amber-950/40 dark:text-amber-300 border-amber-200'
                        : atsDiagnosis.isVulnerable
                        ? 'bg-amber-50 text-amber-800 dark:bg-amber-950/40 dark:text-amber-300 border-amber-200'
                        : 'bg-emerald-50 text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300 border-emerald-200'
                    }`}
                  >
                    {isProvisional
                      ? 'Unverified (No CV Uploaded)'
                      : isHeuristic
                      ? 'Heuristic Screen (Timeout Fallback)'
                      : atsDiagnosis.isVulnerable
                      ? 'Vulnerable to ATS Drop'
                      : 'Low Screen Vulnerability'}
                  </span>
                </div>

                {/* Missing Keywords Chips */}
                <div>
                  <span className="text-[11px] font-bold uppercase tracking-wider text-brand-outline block mb-1.5">
                    Missing Screening Keywords in CV
                  </span>
                  {isProvisional ? (
                    <p className="text-xs text-amber-700 dark:text-amber-300 italic">
                      CV not uploaded. Upload your resume to perform genuine ATS keyword screening and vulnerability analysis.
                    </p>
                  ) : atsDiagnosis.missingKeywords.length > 0 ? (
                    <div className="flex flex-wrap gap-1.5">
                      {atsDiagnosis.missingKeywords.map((kw, i) => (
                        <span
                          key={i}
                          className="px-2 py-0.5 rounded-md text-xs font-semibold bg-red-50 text-red-700 dark:bg-red-950/40 dark:text-red-300 border border-red-200 dark:border-red-900/40"
                        >
                          {kw}
                        </span>
                      ))}
                    </div>
                  ) : (
                    <p className="text-xs text-brand-outline italic">
                      No critical keyword terms omitted from resume.
                    </p>
                  )}
                </div>

                {/* Transferable Competency Bridges */}
                {atsDiagnosis.analogousBridges.length > 0 && (
                  <div className="pt-2 border-t border-gray-100 dark:border-brand-outline-variant/60">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-brand-outline block mb-1">
                      Analogous Competency Bridges
                    </span>
                    <ul className="text-xs text-blue-900 dark:text-blue-300 space-y-1 list-disc list-inside">
                      {atsDiagnosis.analogousBridges.map((bridge: any, i: number) => {
                        const bridgeText =
                          typeof bridge === 'string'
                            ? bridge
                            : `${bridge.jobRequirement} -> ${bridge.candidateAnalog}: "${bridge.verbatimBridgeText}"`;
                        return <li key={i}>{bridgeText}</li>;
                      })}
                    </ul>
                  </div>
                )}

                {/* Mandatory Verbatim Truth Notice */}
                <div
                  data-testid="ats-truth-guardrail-notice"
                  className="p-3 rounded-lg bg-gray-50 dark:bg-brand-surface-high/40 border border-gray-200 dark:border-brand-outline-variant text-[11px] text-brand-on-surface-variant italic"
                >
                  <span className="font-bold not-italic text-brand-on-surface mr-1">
                    Truth Guardrail:
                  </span>
                  {ATS_TRUTH_GUARDRAIL_NOTICE}
                </div>
              </div>

              {/* STEP 4: Interactive Tailoring Punchlist */}
              <div className="p-4 rounded-xl border border-gray-200 dark:border-brand-outline-variant bg-white dark:bg-brand-surface-lowest shadow-sm space-y-3.5">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-brand-on-surface-variant">
                    Stage 4: Interactive Tailoring Punchlist
                  </h4>
                  <span
                    data-testid="punchlist-progress-badge"
                    className="text-xs font-bold px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 dark:bg-blue-950/40 dark:text-blue-300 border border-blue-200 dark:border-blue-800"
                  >
                    {completedCount}/{punchlist.length} marked done
                  </span>
                </div>

                {punchlist.length === 0 ? (
                  <p className="text-xs text-brand-outline italic">
                    {verdict === 'mismatch'
                      ? 'No tailoring punchlist generated for mismatch listings.'
                      : 'No punchlist items generated.'}
                  </p>
                ) : (
                  <div className="space-y-3">
                    {punchlist.map((item) => {
                      const isDone = completedIds.includes(item.id);
                      return (
                        <div
                          key={item.id}
                          className={`p-3 rounded-xl border transition-all ${
                            isDone
                              ? 'bg-emerald-50/40 dark:bg-emerald-950/20 border-emerald-200 dark:border-emerald-800/40'
                              : 'bg-white dark:bg-brand-surface border-gray-200 dark:border-brand-outline-variant shadow-sm'
                          }`}
                        >
                          <div className="flex items-start gap-3">
                            <input
                              type="checkbox"
                              data-testid={`punchlist-checkbox-${item.id}`}
                              checked={isDone}
                              onChange={() =>
                                onTogglePunchlistItem &&
                                onTogglePunchlistItem(job.identityHash, item.id, !isDone)
                              }
                              className="mt-1 h-4 w-4 rounded border-gray-300 text-blue-600 focus:ring-blue-500 cursor-pointer"
                            />
                            <div className="flex-1 min-w-0">
                              <span className="text-[10px] font-bold uppercase tracking-wider text-brand-outline">
                                Step {(item as any).stepNumber ?? 1}
                              </span>
                              <h5
                                className={`text-xs font-bold text-brand-on-surface ${
                                  isDone ? 'line-through text-brand-outline' : ''
                                }`}
                              >
                                {(item as any).title || (item as any).actionItem || 'Action Item'}
                              </h5>
                              <p className="text-xs text-brand-on-surface-variant mt-0.5">
                                {(item as any).description || (item as any).section || ''}
                              </p>

                              {/* Pre-drafted headline / summary rewrite copy */}
                              {item.suggestedContent && (
                                <div className="mt-2.5 p-2.5 rounded-lg bg-gray-50 dark:bg-brand-surface-high/40 border border-gray-200 dark:border-brand-outline-variant relative group">
                                  <div className="text-[11px] font-medium text-brand-on-surface select-all pr-8">
                                    "{item.suggestedContent}"
                                  </div>
                                  <button
                                    data-testid={`punchlist-copy-${item.id}`}
                                    onClick={() => handleCopy(item.id, item.suggestedContent)}
                                    title="Copy rewrite to clipboard"
                                    className="absolute right-2 top-2 p-1 rounded hover:bg-gray-200 dark:hover:bg-brand-surface text-brand-outline hover:text-brand-primary transition-colors"
                                  >
                                    {copiedId === item.id ? (
                                      <Check size={14} className="text-emerald-600" />
                                    ) : (
                                      <Copy size={14} />
                                    )}
                                  </button>
                                </div>
                              )}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
            </>
            )}

            {activeTab === 'tracker' && (
              <div className="flex-1 overflow-y-auto p-6 space-y-6">
                {/* Stage Switcher Bar */}
                <div className="pt-2 border-b border-brand-outline-variant pb-4 flex items-center justify-between gap-2 overflow-x-auto">
                  <span className="text-[11px] font-semibold text-brand-outline shrink-0 uppercase tracking-wider">
                    Stage:
                  </span>
                  <div className="flex items-center gap-1 flex-1">
                    {PIPELINE_STAGES.map((s) => {
                      const isActive = job.stage === s.id;
                      return (
                        <button
                          key={s.id}
                          type="button"
                          onClick={() => handleStageChange(s.id)}
                          className={`text-[11px] font-semibold px-2.5 py-1 rounded-md transition-all shrink-0 ${
                            isActive
                              ? 'bg-brand-on-surface text-white dark:bg-white dark:text-black shadow-sm'
                              : 'bg-brand-surface-container text-brand-on-surface-variant hover:bg-brand-surface-high'
                          }`}
                        >
                          {s.shortLabel}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Interview Pipeline section */}
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <h4 className="text-[13px] font-bold text-brand-on-surface uppercase tracking-wider">
                      Interview Rounds
                    </h4>
                    <button
                      type="button"
                      onClick={() => setShowAddInterview(!showAddInterview)}
                      className="flex items-center gap-1 text-[12px] font-semibold text-brand-primary hover:underline"
                    >
                      <CalendarPlus size={14} />
                      {showAddInterview ? 'Cancel' : 'Schedule Round'}
                    </button>
                  </div>

                  {/* Schedule New Interview Form */}
                  {showAddInterview && (
                    <form
                      onSubmit={handleAddInterview}
                      className="p-3.5 rounded-xl border border-brand-primary/40 bg-blue-50/40 dark:bg-blue-950/20 space-y-3"
                    >
                      <div className="text-[12px] font-bold text-brand-on-surface">
                        Schedule New Interview Round
                      </div>
                      <div className="space-y-2">
                        <input
                          type="text"
                          placeholder="Round name (e.g. System Design)"
                          value={newInterviewName}
                          onChange={(e) => setNewInterviewName(e.target.value)}
                          required
                          className="w-full text-[13px] p-2 rounded-lg border border-brand-outline-variant bg-brand-surface focus:outline-none focus:border-brand-primary text-brand-on-surface"
                        />
                        <div className="grid grid-cols-2 gap-2">
                          <input
                            type="text"
                            placeholder="Date (YYYY-MM-DD)"
                            value={newInterviewDate}
                            onChange={(e) => setNewInterviewDate(e.target.value)}
                            className="w-full text-[13px] p-2 rounded-lg border border-brand-outline-variant bg-brand-surface focus:outline-none focus:border-brand-primary text-brand-on-surface"
                          />
                          <input
                            type="text"
                            placeholder="Interviewer name or panel"
                            value={newInterviewInterviewer}
                            onChange={(e) => setNewInterviewInterviewer(e.target.value)}
                            className="w-full text-[13px] p-2 rounded-lg border border-brand-outline-variant bg-brand-surface focus:outline-none focus:border-brand-primary text-brand-on-surface"
                          />
                        </div>
                      </div>
                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setShowAddInterview(false)}
                          className="text-[12px] font-semibold px-3 py-1.5 rounded-lg border border-brand-outline-variant hover:bg-brand-surface-high text-brand-on-surface-variant"
                        >
                          Cancel
                        </button>
                        <button
                          type="submit"
                          className="text-[12px] font-semibold px-3 py-1.5 rounded-lg bg-brand-primary text-white hover:bg-blue-700 transition-colors shadow-sm"
                        >
                          Schedule Round
                        </button>
                      </div>
                    </form>
                  )}

                  {job.interviews && job.interviews.length > 0 ? (
                    <div className="space-y-2">
                      {job.interviews.map((iv) => (
                        <div
                          key={iv.id}
                          className="p-3 rounded-lg border border-brand-outline-variant bg-brand-surface-low flex items-center justify-between group"
                        >
                          <div className="flex items-center gap-3">
                            <button
                              type="button"
                              onClick={() => handleToggleInterviewStatus(iv.id)}
                              title={iv.status === 'completed' ? 'Mark as scheduled' : 'Mark as completed'}
                              className={`w-3 h-3 rounded-full transition-all cursor-pointer ${
                                iv.status === 'completed'
                                  ? 'bg-emerald-500 ring-2 ring-emerald-200 dark:ring-emerald-900/60'
                                  : iv.status === 'scheduled'
                                  ? 'bg-blue-500 ring-4 ring-blue-100 dark:ring-blue-900/40'
                                  : 'bg-gray-300 dark:bg-gray-700'
                              }`}
                            />
                            <div>
                              <div className="text-[13px] font-semibold text-brand-on-surface flex items-center gap-2">
                                <span>{iv.name}</span>
                                <span
                                  className={`text-[10px] uppercase font-bold px-1.5 py-0.5 rounded ${
                                    iv.status === 'completed'
                                      ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                                      : 'bg-blue-100 text-blue-800 dark:bg-blue-950/60 dark:text-blue-300'
                                  }`}
                                >
                                  {iv.status}
                                </span>
                              </div>
                              {iv.interviewerName && (
                                <div className="text-[12px] text-brand-on-surface-variant">
                                  Interviewer: {iv.interviewerName}
                                </div>
                              )}
                              {iv.notes && (
                                <div className="text-[12px] text-brand-on-surface-variant italic">
                                  {iv.notes}
                                </div>
                              )}
                            </div>
                          </div>
                          <div className="flex items-center gap-2">
                            {iv.date && (
                              <span className="text-[12px] text-brand-outline font-medium">
                                {iv.date}
                              </span>
                            )}
                            <button
                              type="button"
                              onClick={() => handleDeleteInterview(iv.id)}
                              title="Remove interview round"
                              className="opacity-0 group-hover:opacity-100 p-1 text-brand-outline hover:text-red-500 transition-opacity"
                            >
                              <Trash2 size={13} />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-[13px] text-brand-outline italic">
                      No interview rounds scheduled yet.
                    </p>
                  )}
                </div>

                {/* Preparation Checklist */}
                <div className="space-y-3">
                  <h4 className="text-[13px] font-bold text-brand-on-surface uppercase tracking-wider">
                    Application Tasks
                  </h4>
                  <div className="space-y-2">
                    {(job.checklist || []).map((item) => (
                      <div
                        key={item.id}
                        className="flex items-center justify-between gap-3 p-3 rounded-lg border border-brand-outline-variant bg-brand-surface-low group hover:bg-brand-surface-container transition-colors"
                      >
                        <label className="flex items-center gap-3 flex-1 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={item.completed}
                            onChange={() => handleToggleChecklist(item.id)}
                            className="w-4 h-4 rounded text-brand-primary focus:ring-brand-primary border-gray-300 cursor-pointer"
                          />
                          <span
                            className={`text-[13px] flex-1 ${
                              item.completed
                                ? 'line-through text-brand-outline'
                                : 'text-brand-on-surface font-medium'
                            }`}
                          >
                            {item.task}
                          </span>
                        </label>
                        <button
                          type="button"
                          onClick={() => handleDeleteChecklistTask(item.id)}
                          title="Delete task"
                          className="opacity-0 group-hover:opacity-100 p-1 text-brand-outline hover:text-red-500 transition-opacity"
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                    ))}
                  </div>

                  {/* Add Custom Task Form */}
                  <form onSubmit={handleAddChecklistTask} className="flex gap-2 pt-1">
                    <input
                      type="text"
                      placeholder="Add custom preparation task..."
                      value={newTaskText}
                      onChange={(e) => setNewTaskText(e.target.value)}
                      className="flex-1 text-[13px] p-2 rounded-lg border border-brand-outline-variant bg-brand-surface focus:outline-none focus:border-brand-primary text-brand-on-surface"
                    />
                    <button
                      type="submit"
                      disabled={!newTaskText.trim()}
                      className="flex items-center gap-1 text-[12px] font-semibold px-3 py-2 rounded-lg bg-brand-surface-high hover:bg-brand-surface-container border border-brand-outline-variant text-brand-on-surface disabled:opacity-40 transition-colors"
                    >
                      <Plus size={14} />
                      Add Task
                    </button>
                  </form>
                </div>

                {/* Target Salary & Notes */}
                <div className="space-y-4 pt-2">
                  <div>
                    <label className="block text-[12px] font-semibold text-brand-on-surface mb-1">
                      Target Compensation
                    </label>
                    <input
                      type="text"
                      value={targetSalaryInput}
                      onChange={(e) => setTargetSalaryInput(e.target.value)}
                      onBlur={handleSaveNotes}
                      placeholder="e.g. $240,000 + Equity"
                      className="w-full text-[13px] p-2.5 rounded-lg border border-brand-outline-variant bg-brand-surface focus:outline-none focus:border-brand-primary text-brand-on-surface"
                    />
                  </div>

                  <div>
                    <label className="block text-[12px] font-semibold text-brand-on-surface mb-1">
                      Personal Work Notes & Contacts
                    </label>
                    <textarea
                      rows={4}
                      value={newNote}
                      onChange={(e) => setNewNote(e.target.value)}
                      onBlur={handleSaveNotes}
                      placeholder="Add recruiter notes, referral names, or discussion topics..."
                      className="w-full text-[13px] p-3 rounded-lg border border-brand-outline-variant bg-brand-surface focus:outline-none focus:border-brand-primary text-brand-on-surface"
                    />
                    <div className="text-[11px] text-brand-outline mt-1">
                      Changes are saved automatically on blur and drawer close.
                    </div>
                  </div>
                </div>
              </div>
            )}

            {activeTab === 'description' && (
              <div className="flex-1 overflow-y-auto p-6 space-y-4">
                <div className="p-5 rounded-xl bg-brand-surface-low border border-brand-outline-variant">
                  <h4 className="text-[14px] font-bold text-brand-on-surface mb-3 pb-1 border-b border-brand-outline-variant/60">
                    Original Job Posting
                  </h4>
                  {formattedDescription ? (
                    <div className="prose prose-sm dark:prose-invert max-w-none text-brand-on-surface-variant leading-relaxed text-[13px]">
                      <ReactMarkdown>{formattedDescription}</ReactMarkdown>
                    </div>
                  ) : (
                    <p className="text-[13px] text-brand-outline italic">
                      No job description available for this role.
                    </p>
                  )}
                </div>
              </div>
            )}

            {/* Footer Action Bar */}
            <div className="p-4 border-t border-gray-200 dark:border-brand-outline-variant bg-white dark:bg-brand-surface shrink-0 flex items-center justify-between gap-3">
              <button
                data-testid="resimulate-cv-btn"
                onClick={handleResimulateClick}
                disabled={isResimulating}
                className="px-3 py-2 rounded-xl border border-gray-300 dark:border-brand-outline-variant text-xs font-semibold text-brand-on-surface hover:bg-gray-50 dark:hover:bg-brand-surface-high transition-colors flex items-center gap-1.5 disabled:opacity-50"
              >
                <RefreshCw size={13} className={isResimulating ? 'animate-spin' : ''} />
                {isResimulating ? 'Simulating...' : 'Re-simulate with updated CV'}
              </button>

              {onDiscussWithAtlas && (
                <button
                  data-testid="discuss-with-atlas-btn"
                  onClick={() => {
                    handleClose();
                    onDiscussWithAtlas(job);
                  }}
                  className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold transition-all shadow-sm hover:shadow flex items-center gap-1.5"
                >
                  <Sparkles size={14} />
                  Discuss with Atlas in Chat
                </button>
              )}
            </div>
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}
