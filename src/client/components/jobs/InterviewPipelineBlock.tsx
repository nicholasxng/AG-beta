import React from 'react';
import { CalendarPlus, Trash2 } from 'lucide-react';
import { TrackedJobApplication } from '../../types/jobs';

/**
 * InterviewPipelineBlock — Extracted from JobDetailDrawer.tsx.
 *
 * Purpose: This component handles the rendering and state input mapping for the
 * Interview Rounds tracking section within a tracked job detail view.
 * Extracting this enforces single responsibility and significantly reduces the
 * size of the overgrown layout component (JobDetailDrawer).
 */
export interface InterviewPipelineBlockProps {
  job: TrackedJobApplication;
  showAddInterview: boolean;
  setShowAddInterview: (show: boolean) => void;
  newInterviewName: string;
  setNewInterviewName: (val: string) => void;
  newInterviewDate: string;
  setNewInterviewDate: (val: string) => void;
  newInterviewInterviewer: string;
  setNewInterviewInterviewer: (val: string) => void;
  handleAddInterview: (e: React.FormEvent) => void;
  handleToggleInterviewStatus: (id: string) => void;
  handleDeleteInterview: (id: string) => void;
}

export function InterviewPipelineBlock({
  job,
  showAddInterview,
  setShowAddInterview,
  newInterviewName,
  setNewInterviewName,
  newInterviewDate,
  setNewInterviewDate,
  newInterviewInterviewer,
  setNewInterviewInterviewer,
  handleAddInterview,
  handleToggleInterviewStatus,
  handleDeleteInterview,
}: InterviewPipelineBlockProps) {
  return (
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
  );
}
