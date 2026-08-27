import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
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
} from 'lucide-react';
import { TrackedJobApplication, PipelineStage, PIPELINE_STAGES } from '../../types/jobs';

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
  if (!job) return null;

  const [activeTab, setActiveTab] = useState<'fit' | 'tracker' | 'description'>('fit');
  const [newNote, setNewNote] = useState(job.userNotes || '');
  const [targetSalaryInput, setTargetSalaryInput] = useState(job.targetSalary || '');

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
    onUpdateJob({
      ...job,
      stage: newStage,
      presentationStatus: newStage === 'inbox' ? 'PENDING_PRESENTATION' : 'PRESENTED',
    });
  };

  const handleSaveNotes = () => {
    onUpdateJob({
      ...job,
      userNotes: newNote,
      targetSalary: targetSalaryInput,
    });
  };

  const handleToggleChecklist = (id: string) => {
    const updatedChecklist = (job.checklist || []).map((item) =>
      item.id === id ? { ...item, completed: !item.completed } : item,
    );
    onUpdateJob({
      ...job,
      checklist: updatedChecklist,
    });
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <>
          {/* Backdrop */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 0.35 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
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
                  onClick={onClose}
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
                    onDiscussWithAtlas(job);
                    onClose();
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
                  {/* Summary Card */}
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

                  {/* 5-Dimension Visual Breakdown */}
                  <div className="space-y-4">
                    <h4 className="text-[13px] font-bold text-brand-on-surface uppercase tracking-wider">
                      Dimensional Score Breakdown
                    </h4>
                    {dimensions.map((dim) => {
                      const percentage = Math.round((dim.score / dim.max) * 100);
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
                  {/* Interview Pipeline section */}
                  <div>
                    <h4 className="text-[13px] font-bold text-brand-on-surface uppercase tracking-wider mb-3">
                      Interview Rounds
                    </h4>
                    {job.interviews && job.interviews.length > 0 ? (
                      <div className="space-y-2">
                        {job.interviews.map((iv) => (
                          <div
                            key={iv.id}
                            className="p-3 rounded-lg border border-brand-outline-variant bg-brand-surface-low flex items-center justify-between"
                          >
                            <div className="flex items-center gap-3">
                              <div
                                className={`w-2.5 h-2.5 rounded-full ${
                                  iv.status === 'completed'
                                    ? 'bg-emerald-500'
                                    : iv.status === 'scheduled'
                                    ? 'bg-blue-500 ring-4 ring-blue-100 dark:ring-blue-900/40'
                                    : 'bg-gray-300 dark:bg-gray-700'
                                }`}
                              />
                              <div>
                                <div className="text-[13px] font-semibold text-brand-on-surface">{iv.name}</div>
                                {iv.notes && (
                                  <div className="text-[12px] text-brand-on-surface-variant">{iv.notes}</div>
                                )}
                              </div>
                            </div>
                            <span className="text-[12px] text-brand-outline font-medium">{iv.date}</span>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p className="text-[13px] text-brand-outline italic">No interview rounds scheduled yet.</p>
                    )}
                  </div>

                  {/* Preparation Checklist */}
                  <div>
                    <h4 className="text-[13px] font-bold text-brand-on-surface uppercase tracking-wider mb-3">
                      Application Tasks
                    </h4>
                    <div className="space-y-2">
                      {(job.checklist || []).map((item) => (
                        <label
                          key={item.id}
                          className="flex items-center gap-3 p-3 rounded-lg border border-brand-outline-variant bg-brand-surface-low cursor-pointer hover:bg-brand-surface-container transition-colors"
                        >
                          <input
                            type="checkbox"
                            checked={item.completed}
                            onChange={() => handleToggleChecklist(item.id)}
                            className="w-4 h-4 rounded text-brand-primary focus:ring-brand-primary border-gray-300"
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
                      ))}
                    </div>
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
                        className="w-full text-[13px] p-2.5 rounded-lg border border-brand-outline-variant bg-brand-surface focus:outline-none focus:border-brand-primary"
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
                        className="w-full text-[13px] p-3 rounded-lg border border-brand-outline-variant bg-brand-surface focus:outline-none focus:border-brand-primary"
                      />
                      <div className="text-[11px] text-brand-outline mt-1">Changes are saved automatically.</div>
                    </div>
                  </div>
                </div>
              )}

              {activeTab === 'description' && (
                <div className="space-y-4">
                  <div className="p-4 rounded-xl bg-brand-surface-low border border-brand-outline-variant">
                    <h4 className="text-[14px] font-bold text-brand-on-surface mb-2">Role Overview</h4>
                    <p className="text-[13px] text-brand-on-surface-variant leading-relaxed whitespace-pre-line">
                      {job.descriptionText}
                    </p>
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
