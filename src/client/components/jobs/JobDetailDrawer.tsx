import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import ReactMarkdown from 'react-markdown';
import { formatJobDescriptionMarkdown } from './jobDescriptionFormatter';
import {
  X,
  ExternalLink,
  Sparkles,
  FileText,
  Calendar,
  CheckCircle2,
  Clock,
  Building2,
  MapPin,
  DollarSign,
  Briefcase,
  ChevronRight,
  Plus,
  Trash2,
  Edit3,
  Archive,
  UserCheck,
  AlertTriangle,
  CalendarPlus,
} from 'lucide-react';
import {
  TrackedJobApplication,
  PipelineStage,
  PIPELINE_STAGES,
  InterviewRound,
  ApplicationChecklistItem,
} from '../../types/jobs';

interface JobDetailDrawerProps {
  job: TrackedJobApplication | null;
  isOpen: boolean;
  onClose: () => void;
  onUpdateJob: (updated: TrackedJobApplication) => void;
  onDiscussWithAtlas: (job: TrackedJobApplication) => void;
  onArchiveJob?: (job: TrackedJobApplication) => void;
}

export function JobDetailDrawer({
  job,
  isOpen,
  onClose,
  onUpdateJob,
  onDiscussWithAtlas,
  onArchiveJob,
}: JobDetailDrawerProps) {
  // Rules of Hooks: All hooks declared before any conditional early returns
  const [activeTab, setActiveTab] = useState<'fit' | 'tracker' | 'description'>('fit');
  const [newNote, setNewNote] = useState(job?.userNotes || '');
  const [targetSalaryInput, setTargetSalaryInput] = useState(job?.targetSalary || '');
  const [newTaskText, setNewTaskText] = useState('');
  const [newInterviewName, setNewInterviewName] = useState('');
  const [newInterviewDate, setNewInterviewDate] = useState('');
  const [newInterviewInterviewer, setNewInterviewInterviewer] = useState('');
  const [showAddInterview, setShowAddInterview] = useState(false);

  // Track last dispatched notes/salary to prevent duplicate PATCH requests on blur + close
  const lastSavedRef = useRef({
    notes: job?.userNotes || '',
    salary: job?.targetSalary || '',
  });

  // Sync inputs when active job changes
  useEffect(() => {
    if (job) {
      setNewNote(job.userNotes || '');
      setTargetSalaryInput(job.targetSalary || '');
      lastSavedRef.current = {
        notes: job.userNotes || '',
        salary: job.targetSalary || '',
      };
    }
  }, [job?.identityHash, job?.userNotes, job?.targetSalary]);

  const formattedDescription = useMemo(
    () => (job?.descriptionText ? formatJobDescriptionMarkdown(job.descriptionText) : ''),
    [job?.descriptionText],
  );

  // Helper to merge the latest unblurred input state into any outbound update
  const getLatestJobState = (): TrackedJobApplication | null => {
    if (!job) return null;
    return {
      ...job,
      userNotes: newNote,
      targetSalary: targetSalaryInput,
    };
  };

  const handleSaveNotes = () => {
    if (!job) return;
    if (
      newNote !== lastSavedRef.current.notes ||
      targetSalaryInput !== lastSavedRef.current.salary
    ) {
      lastSavedRef.current = { notes: newNote, salary: targetSalaryInput };
      const latest = getLatestJobState();
      if (latest) onUpdateJob(latest);
    }
  };

  const handleClose = useCallback(() => {
    if (job) {
      // Keystroke safety: auto-save notes and salary on drawer close if modified and not yet saved
      if (
        newNote !== lastSavedRef.current.notes ||
        targetSalaryInput !== lastSavedRef.current.salary
      ) {
        lastSavedRef.current = { notes: newNote, salary: targetSalaryInput };
        const latest = getLatestJobState();
        if (latest) onUpdateJob(latest);
      }
    }
    onClose();
  }, [job, newNote, targetSalaryInput, getLatestJobState, onUpdateJob, onClose]);

  const handleCloseRef = useRef(handleClose);
  handleCloseRef.current = handleClose;

  // Keyboard accessibility: Escape key listener (only re-binds on drawer open/close)
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        handleCloseRef.current();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen]);

  if (!job) return null;

  // Dual backgroundFit location: read scoringDetails.backgroundFit or root backgroundFit
  const backgroundFit = job.scoringDetails?.backgroundFit || job.backgroundFit;

  const dimensions = [
    {
      key: 'roleAlignment',
      label: 'Role Alignment',
      score: job.scoringDetails.dimensions.roleAlignment.score,
      max: job.scoringDetails.dimensions.roleAlignment.weightUsed,
      rationale: job.scoringDetails.dimensions.roleAlignment.rationale,
    },
    {
      key: 'technicalCompetencies',
      label: 'Technical Competencies',
      score: job.scoringDetails.dimensions.technicalCompetencies.score,
      max: job.scoringDetails.dimensions.technicalCompetencies.weightUsed,
      rationale: job.scoringDetails.dimensions.technicalCompetencies.rationale,
    },
    {
      key: 'locationArrangement',
      label: 'Location & Arrangement',
      score: job.scoringDetails.dimensions.locationArrangement.score,
      max: job.scoringDetails.dimensions.locationArrangement.weightUsed,
      rationale: job.scoringDetails.dimensions.locationArrangement.rationale,
    },
    {
      key: 'compensationFit',
      label: 'Compensation Fit',
      score: job.scoringDetails.dimensions.compensationFit.score,
      max: job.scoringDetails.dimensions.compensationFit.weightUsed,
      rationale: job.scoringDetails.dimensions.compensationFit.rationale,
    },
    {
      key: 'culturalFit',
      label: 'Culture & Environment',
      score: job.scoringDetails.dimensions.culturalFit.score,
      max: job.scoringDetails.dimensions.culturalFit.weightUsed,
      rationale: job.scoringDetails.dimensions.culturalFit.rationale,
    },
  ];

  const handleStageChange = (newStage: PipelineStage) => {
    const latest = getLatestJobState();
    if (!latest) return;
    onUpdateJob({
      ...latest,
      stage: newStage,
      presentationStatus: newStage === 'inbox' ? 'PENDING_PRESENTATION' : 'PRESENTED',
    });
  };

  const handleToggleChecklist = (id: string) => {
    const latest = getLatestJobState();
    if (!latest) return;
    const updatedChecklist = (latest.checklist || []).map((item) =>
      item.id === id ? { ...item, completed: !item.completed } : item,
    );
    onUpdateJob({
      ...latest,
      checklist: updatedChecklist,
    });
  };

  const handleAddChecklistTask = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!newTaskText.trim()) return;
    const latest = getLatestJobState();
    if (!latest) return;
    const newTask: ApplicationChecklistItem = {
      id: `task-${Date.now()}`,
      task: newTaskText.trim(),
      completed: false,
    };
    onUpdateJob({
      ...latest,
      checklist: [...(latest.checklist || []), newTask],
    });
    setNewTaskText('');
  };

  const handleDeleteChecklistTask = (id: string) => {
    const latest = getLatestJobState();
    if (!latest) return;
    const updatedChecklist = (latest.checklist || []).filter((item) => item.id !== id);
    onUpdateJob({
      ...latest,
      checklist: updatedChecklist,
    });
  };

  const handleAddInterview = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!newInterviewName.trim()) return;
    const latest = getLatestJobState();
    if (!latest) return;
    const newRound: InterviewRound = {
      id: `iv-${Date.now()}`,
      name: newInterviewName.trim(),
      date: newInterviewDate.trim() || undefined,
      interviewerName: newInterviewInterviewer.trim() || undefined,
      status: 'scheduled',
    };
    onUpdateJob({
      ...latest,
      interviews: [...(latest.interviews || []), newRound],
    });
    setNewInterviewName('');
    setNewInterviewDate('');
    setNewInterviewInterviewer('');
    setShowAddInterview(false);
  };

  const handleToggleInterviewStatus = (id: string) => {
    const latest = getLatestJobState();
    if (!latest) return;
    const updatedInterviews = (latest.interviews || []).map((iv) =>
      iv.id === id
        ? {
            ...iv,
            status: (iv.status === 'completed' ? 'scheduled' : 'completed') as InterviewRound['status'],
          }
        : iv,
    );
    onUpdateJob({
      ...latest,
      interviews: updatedInterviews,
    });
  };

  const handleDeleteInterview = (id: string) => {
    const latest = getLatestJobState();
    if (!latest) return;
    const updatedInterviews = (latest.interviews || []).filter((iv) => iv.id !== id);
    onUpdateJob({
      ...latest,
      interviews: updatedInterviews,
    });
  };

  // Grounded fallback alignment summary based on actual composite score
  const alignmentSummary =
    job.scoringDetails.compositeScore >= 80
      ? `High compatibility (${job.scoringDetails.compositeScore}%) based on candidate background, role seniority (${job.level}), and technical competencies.`
      : `Moderate alignment (${job.scoringDetails.compositeScore}%). Review specific dimension rationales above for growth areas or experience deltas.`;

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

          {/* Drawer Container */}
          <motion.div
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ type: 'spring', damping: 28, stiffness: 280 }}
            className="fixed right-0 top-0 bottom-0 w-full max-w-xl bg-white dark:bg-brand-surface shadow-2xl z-50 border-l border-brand-outline-variant flex flex-col overflow-hidden"
          >
            {/* Header */}
            <div className="p-6 border-b border-brand-outline-variant bg-brand-surface-low shrink-0">
              <div className="flex items-start justify-between gap-4">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 mb-1.5 flex-wrap">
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
                  <h2 className="text-xl font-bold text-brand-on-surface leading-tight truncate">
                    {job.title}
                  </h2>
                  <div className="flex items-center gap-3 text-[13px] text-brand-on-surface-variant mt-1.5 flex-wrap">
                    <span className="font-semibold text-brand-on-surface flex items-center gap-1">
                      <Building2 size={14} className="text-brand-outline" />
                      {job.company}
                    </span>
                    <span>•</span>
                    <span className="flex items-center gap-1">
                      <MapPin size={14} className="text-brand-outline" />
                      {job.location.city ? `${job.location.city}, ${job.location.state || job.location.country}` : 'Remote'}
                    </span>
                    {job.publishedSalary?.raw && (
                      <>
                        <span>•</span>
                        <span className="flex items-center gap-1 text-emerald-700 dark:text-emerald-400 font-medium">
                          <DollarSign size={14} />
                          {job.publishedSalary.raw}
                        </span>
                      </>
                    )}
                  </div>
                </div>

                <button
                  onClick={handleClose}
                  className="p-1.5 rounded-lg text-brand-outline hover:text-brand-on-surface hover:bg-brand-surface-high transition-colors"
                  aria-label="Close drawer"
                >
                  <X size={20} />
                </button>
              </div>

              {/* Action Buttons: Discuss with Atlas & External Link */}
              <div className="mt-4 flex items-center gap-2.5 flex-wrap">
                <button
                  onClick={() => {
                    handleClose();
                    onDiscussWithAtlas(job);
                  }}
                  className="flex-1 min-w-[200px] flex items-center justify-center gap-2 py-2 px-4 rounded-lg bg-brand-primary hover:bg-blue-700 text-white font-semibold text-[13px] shadow-sm transition-all active:scale-[0.98]"
                >
                  <Sparkles size={16} />
                  Discuss with Atlas in Chat
                </button>

                <a
                  href={job.applicationUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center gap-1.5 py-2 px-3.5 rounded-lg border border-brand-outline-variant hover:bg-brand-surface text-brand-on-surface font-medium text-[13px] transition-colors"
                >
                  Apply on ATS <ExternalLink size={14} />
                </a>

                {onArchiveJob && (
                  <button
                    onClick={() => onArchiveJob(job)}
                    className="flex items-center gap-1.5 py-2 px-3 rounded-lg border border-brand-outline-variant hover:bg-red-50 dark:hover:bg-red-950/30 text-brand-outline hover:text-red-600 dark:hover:text-red-400 hover:border-red-200 font-medium text-[13px] transition-colors"
                    title="Archive or dismiss this role"
                  >
                    <Archive size={14} />
                    Archive
                  </button>
                )}
              </div>

              {/* Stage Switcher Bar */}
              <div className="mt-4 pt-4 border-t border-brand-outline-variant flex items-center justify-between gap-2 overflow-x-auto pb-1">
                <span className="text-[11px] font-semibold text-brand-outline shrink-0 uppercase tracking-wider">
                  Stage:
                </span>
                <div className="flex items-center gap-1 flex-1">
                  {PIPELINE_STAGES.map((s) => {
                    const isActive = job.stage === s.id;
                    return (
                      <button
                        key={s.id}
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
            </div>

            {/* Navigation Tabs */}
            <div className="flex border-b border-brand-outline-variant bg-white dark:bg-brand-surface px-6 shrink-0">
              <button
                onClick={() => setActiveTab('fit')}
                className={`py-3 px-4 text-[13px] font-semibold border-b-2 transition-colors flex items-center gap-2 ${
                  activeTab === 'fit'
                    ? 'border-brand-primary text-brand-primary'
                    : 'border-transparent text-brand-on-surface-variant hover:text-brand-on-surface'
                }`}
              >
                <Sparkles size={15} />
                Artemis Fit ({job.scoringDetails.compositeScore}%)
              </button>
              <button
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

            {/* Content Body */}
            <div className="flex-1 overflow-y-auto p-6 space-y-6">
              {activeTab === 'fit' && (
                <div className="space-y-5">
                  {/* Overall Summary Card */}
                  <div className="p-4 rounded-xl bg-blue-50/50 dark:bg-blue-950/20 border border-blue-100 dark:border-blue-900/50 flex items-center justify-between">
                    <div>
                      <div className="text-[12px] font-semibold uppercase tracking-wider text-blue-700 dark:text-blue-300">
                        Overall Artemis Compatibility
                      </div>
                      <div className="text-[13px] text-brand-on-surface-variant mt-0.5">
                        Scored across 5 standardized candidate dimensions
                      </div>
                    </div>
                    <div className="text-3xl font-extrabold text-blue-600 dark:text-blue-400 font-mono">
                      {job.scoringDetails.compositeScore}
                      <span className="text-sm font-normal text-brand-outline">/100</span>
                    </div>
                  </div>

                  {/* Candidate Background vs Role Fit Comparison Section (FR-005 / T014) */}
                  <div className="p-4 rounded-xl border border-brand-outline-variant bg-brand-surface-low space-y-3">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <div className="p-1 rounded-md bg-blue-100 dark:bg-blue-900/40 text-brand-primary">
                          <UserCheck size={16} />
                        </div>
                        <h4 className="text-[13px] font-bold text-brand-on-surface uppercase tracking-wider">
                          Candidate Background vs. Role Fit
                        </h4>
                      </div>
                      <span className="text-[11px] font-semibold text-brand-outline">
                        Grounded AI Alignment
                      </span>
                    </div>

                    {backgroundFit ? (
                      <div className="space-y-3 pt-1">
                        {/* Strengths / Direct Overlaps */}
                        <div className="space-y-1.5">
                          <div className="text-[12px] font-bold text-emerald-700 dark:text-emerald-400 flex items-center gap-1.5">
                            <CheckCircle2 size={13} />
                            <span>Core Profile Strengths & Overlaps</span>
                          </div>
                          <ul className="space-y-1 pl-4 list-disc text-[12px] text-brand-on-surface-variant leading-relaxed">
                            {backgroundFit.strengths.map((str: string, i: number) => (
                              <li key={i}>{str}</li>
                            ))}
                          </ul>
                        </div>

                        {/* Gaps / Growth Areas */}
                        {backgroundFit.gaps && backgroundFit.gaps.length > 0 && (
                          <div className="space-y-1.5 pt-2 border-t border-brand-outline-variant/60">
                            <div className="text-[12px] font-bold text-amber-700 dark:text-amber-400 flex items-center gap-1.5">
                              <AlertTriangle size={13} />
                              <span>Growth Areas & Potential Gaps</span>
                            </div>
                            <ul className="space-y-1 pl-4 list-disc text-[12px] text-brand-on-surface-variant leading-relaxed">
                              {backgroundFit.gaps.map((gap: string, i: number) => (
                                <li key={i}>{gap}</li>
                              ))}
                            </ul>
                          </div>
                        )}
                      </div>
                    ) : (
                      /* Grounded Fallback derived from dimensional scoring */
                      <div className="space-y-3 pt-1">
                        <div className="space-y-1.5">
                          <div className="text-[12px] font-bold text-emerald-700 dark:text-emerald-400 flex items-center gap-1.5">
                            <CheckCircle2 size={13} />
                            <span>Key Profile Overlaps</span>
                          </div>
                          <ul className="space-y-1 pl-4 list-disc text-[12px] text-brand-on-surface-variant leading-relaxed">
                            <li>{job.scoringDetails.dimensions.roleAlignment.rationale}</li>
                            <li>{job.scoringDetails.dimensions.technicalCompetencies.rationale}</li>
                          </ul>
                        </div>
                        <div className="space-y-1 pt-2 border-t border-brand-outline-variant/60">
                          <div className="text-[12px] font-bold text-blue-700 dark:text-blue-400 flex items-center gap-1.5">
                            <Sparkles size={13} />
                            <span>Alignment Note</span>
                          </div>
                          <p className="text-[12px] text-brand-on-surface-variant leading-relaxed pl-4">
                            {alignmentSummary}
                          </p>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* 5-Dimension Visual Breakdown */}
                  <div className="space-y-4">
                    <h4 className="text-[13px] font-bold text-brand-on-surface uppercase tracking-wider">
                      Dimensional Score Breakdown
                    </h4>
                    {dimensions.map((dim) => {
                      // Clamp percentage between 0 and 100
                      const percentage = Math.min(
                        100,
                        Math.max(0, Math.round((dim.score / (dim.max || 20)) * 100)),
                      );
                      return (
                        <div
                          key={dim.key}
                          className="p-3.5 rounded-xl border border-brand-outline-variant bg-brand-surface-low space-y-2"
                        >
                          <div className="flex items-center justify-between text-[13px]">
                            <span className="font-semibold text-brand-on-surface">{dim.label}</span>
                            <span className="font-mono font-bold text-brand-on-surface">
                              {dim.score} / {dim.max}
                            </span>
                          </div>
                          {/* Progress Bar */}
                          <div className="w-full h-2 rounded-full bg-brand-surface-container overflow-hidden">
                            <div
                              className="h-full rounded-full bg-brand-primary transition-all duration-500"
                              style={{ width: `${percentage}%` }}
                            />
                          </div>
                          <p className="text-[12px] text-brand-on-surface-variant leading-relaxed">
                            {dim.rationale}
                          </p>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {activeTab === 'tracker' && (
                <div className="space-y-6">
                  {/* Interview Pipeline section (FR-006 / T015) */}
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <h4 className="text-[13px] font-bold text-brand-on-surface uppercase tracking-wider">
                        Interview Rounds
                      </h4>
                      <button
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
                        className="p-3.5 rounded-xl border border-brand-primary/40 bg-blue-50/40 dark:bg-blue-950/20 space-y-3 animate-fadeIn"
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

                  {/* Preparation Checklist (FR-007 / T015) */}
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

                  {/* Target Salary & Notes (FR-008 / T014) */}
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
                <div className="space-y-4">
                  <div className="p-5 rounded-xl bg-brand-surface-low border border-brand-outline-variant">
                    <h4 className="text-[14px] font-bold text-brand-on-surface mb-3 pb-1 border-b border-brand-outline-variant/60">
                      Role Overview
                    </h4>
                    <div className="text-[13px] text-brand-on-surface-variant leading-relaxed">
                      <ReactMarkdown
                        components={{
                          h3: ({ node, ...props }) => (
                            <h3
                              className="font-bold text-[14px] text-brand-on-surface mt-5 mb-2 pb-1 border-b border-gray-200 dark:border-brand-outline-variant first:mt-0 tracking-tight"
                              {...props}
                            />
                          ),
                          p: ({ node, ...props }) => <p className="mb-3 leading-relaxed" {...props} />,
                          ul: ({ node, ...props }) => (
                            <ul className="list-disc pl-5 my-2 space-y-1.5 marker:text-brand-primary" {...props} />
                          ),
                          li: ({ node, ...props }) => <li className="leading-relaxed" {...props} />,
                          a: ({ node, ...props }) => (
                            <a
                              className="text-brand-primary hover:underline font-medium break-all"
                              target="_blank"
                              rel="noopener noreferrer"
                              {...props}
                            />
                          ),
                        }}
                      >
                        {formattedDescription}
                      </ReactMarkdown>
                    </div>
                  </div>
                  <div className="text-[12px] text-brand-outline">
                    Discovered via {job.source.sourcePlatform} • Verified reachable on {new Date(job.verifiedAt).toLocaleDateString()}
                  </div>
                </div>
              )}
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}
