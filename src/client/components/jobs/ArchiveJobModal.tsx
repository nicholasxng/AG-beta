import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  X,
  Archive,
  Trash2,
  Sparkles,
  MapPin,
  DollarSign,
  Code2,
  Building2,
  Clock,
  ThumbsDown,
  AlertTriangle,
} from 'lucide-react';
import { TrackedJobApplication, ArchiveFeedback, ArchiveReasonChip } from '../../types/jobs';

export type { ArchiveFeedback };

interface ArchiveJobModalProps {
  job: TrackedJobApplication | null;
  isOpen: boolean;
  onClose: () => void;
  onConfirmArchive: (job: TrackedJobApplication, feedback: ArchiveFeedback) => void;
}

const REASON_PRESETS: { id: ArchiveReasonChip; label: string; icon: any }[] = [
  { id: 'location', label: 'Location / In-Office Requirement', icon: MapPin },
  { id: 'comp', label: 'Compensation Below Floor', icon: DollarSign },
  { id: 'tech', label: 'Tech Stack Mismatch', icon: Code2 },
  { id: 'company', label: 'Company / Industry Exclusion', icon: Building2 },
  { id: 'level', label: 'Role Level / Wrong Scope', icon: AlertTriangle },
  { id: 'closed', label: 'Expired / Closed Role', icon: Clock },
  { id: 'culture', label: 'Not Interested / Culture', icon: ThumbsDown },
];

export function ArchiveJobModal({
  job,
  isOpen,
  onClose,
  onConfirmArchive,
}: ArchiveJobModalProps) {
  const [selectedChips, setSelectedChips] = useState<ArchiveReasonChip[]>([]);
  const [note, setNote] = useState('');
  const [updateMemory, setUpdateMemory] = useState(true);
  const [isPermanentDelete, setIsPermanentDelete] = useState(false);

  const resetState = () => {
    setSelectedChips([]);
    setNote('');
    setIsPermanentDelete(false);
    setUpdateMemory(true);
  };

  const handleClose = () => {
    resetState();
    onClose();
  };

  const toggleChip = (chipId: ArchiveReasonChip) => {
    setSelectedChips((prev) =>
      prev.includes(chipId) ? prev.filter((id) => id !== chipId) : [...prev, chipId],
    );
  };

  const handleConfirm = () => {
    if (!job) return;
    onConfirmArchive(job, {
      reasonChips: selectedChips,
      note,
      updateMemory,
      permanentDelete: isPermanentDelete,
    });
    resetState();
    onClose();
  };

  if (!job) return null;

  return (
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          {/* Backdrop */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 0.45 }}
            exit={{ opacity: 0 }}
            onClick={handleClose}
            className="fixed inset-0 bg-black backdrop-blur-xs"
          />

          {/* Modal Container */}
          <motion.div
            initial={{ opacity: 0, scale: 0.95, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 12 }}
            transition={{ type: 'spring', duration: 0.35, bounce: 0.15 }}
            className="relative w-full max-w-lg rounded-2xl bg-white dark:bg-brand-surface shadow-2xl border border-brand-outline-variant overflow-hidden z-10"
          >
            {/* Header */}
            <div className="p-6 border-b border-brand-outline-variant bg-brand-surface-low">
              <div className="flex items-start justify-between gap-4">
                <div className="flex items-center gap-3">
                  <div
                    className={`w-10 h-10 rounded-xl flex items-center justify-center ${
                      isPermanentDelete
                        ? 'bg-red-50 text-red-600 dark:bg-red-950/40 dark:text-red-400'
                        : 'bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300'
                    }`}
                  >
                    {isPermanentDelete ? <Trash2 size={20} /> : <Archive size={20} />}
                  </div>
                  <div>
                    <h3 className="text-lg font-bold text-brand-on-surface">
                      {isPermanentDelete ? 'Delete Role' : 'Archive Application'}
                    </h3>
                    <p className="text-[13px] text-brand-on-surface-variant">
                      {job.title} • <span className="font-semibold">{job.company}</span>
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={handleClose}
                  aria-label="Close modal"
                  className="p-1 rounded-lg text-brand-outline hover:text-brand-on-surface hover:bg-brand-surface-high transition-colors"
                >
                  <X size={18} />
                </button>
              </div>
            </div>

            {/* Body */}
            <div className="p-6 space-y-5">
              {/* Reason Presets */}
              <div>
                <label className="block text-[12px] font-bold text-brand-on-surface uppercase tracking-wider mb-2.5">
                  Why are you dismissing this role?
                </label>
                <div className="flex flex-wrap gap-2">
                  {REASON_PRESETS.map((preset) => {
                    const isSelected = selectedChips.includes(preset.id);
                    const Icon = preset.icon;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => toggleChip(preset.id)}
                        className={`text-[12px] font-medium px-3 py-1.5 rounded-lg border flex items-center gap-1.5 transition-all ${
                          isSelected
                            ? 'bg-blue-50 border-brand-primary text-brand-primary dark:bg-blue-950/40 dark:border-blue-700 dark:text-blue-300 font-semibold shadow-xs'
                            : 'bg-brand-surface-low border-brand-outline-variant text-brand-on-surface-variant hover:border-brand-outline hover:bg-brand-surface'
                        }`}
                      >
                        <Icon size={13} />
                        {preset.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Freeform Notes Textarea */}
              <div>
                <label className="block text-[12px] font-bold text-brand-on-surface uppercase tracking-wider mb-1.5">
                  Additional Details & Nuance (Optional)
                </label>
                <textarea
                  rows={3}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="e.g. Requires 3 days in office, or Glassdoor reviews note poor engineering culture..."
                  className="w-full text-[13px] p-3 rounded-xl border border-brand-outline-variant bg-brand-surface-low text-brand-on-surface focus:outline-none focus:border-brand-primary placeholder:text-brand-outline"
                />
              </div>

              {/* Memory Update Callout & Toggle */}
              <div className="p-3.5 rounded-xl bg-blue-50/70 dark:bg-blue-950/30 border border-blue-200/80 dark:border-blue-900/50">
                <label className="flex items-start gap-3 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={updateMemory}
                    onChange={(e) => setUpdateMemory(e.target.checked)}
                    className="mt-0.5 w-4 h-4 rounded text-brand-primary focus:ring-brand-primary border-gray-300"
                  />
                  <div className="flex-1 text-[12px]">
                    <span className="font-bold text-blue-900 dark:text-blue-200 flex items-center gap-1.5">
                      <Sparkles size={14} className="text-brand-primary" />
                      Update Artemis & Atlas Long-Term Memory
                    </span>
                    <p className="text-blue-700/80 dark:text-blue-300/80 mt-0.5 leading-relaxed">
                      Encodes these rejection reasons into your Search Brief exclusions so Artemis filters out similar postings in tomorrow's scan.
                    </p>
                  </div>
                </label>
              </div>

              {/* Toggle Permanent Delete Mode */}
              <div className="flex items-center justify-between pt-1">
                <button
                  type="button"
                  onClick={() => setIsPermanentDelete((prev) => !prev)}
                  className="text-[12px] font-semibold text-brand-outline hover:text-red-600 dark:hover:text-red-400 transition-colors flex items-center gap-1"
                >
                  <Trash2 size={13} />
                  {isPermanentDelete ? 'Switch back to Archive' : 'Need to permanently delete instead?'}
                </button>
              </div>
            </div>

            {/* Footer Actions */}
            <div className="p-5 border-t border-brand-outline-variant bg-brand-surface-low flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={handleClose}
                className="px-4 py-2 rounded-lg text-[13px] font-semibold text-brand-on-surface-variant hover:bg-brand-surface-high transition-colors"
              >
                Cancel
              </button>

              <button
                type="button"
                onClick={handleConfirm}
                className={`px-4 py-2 rounded-lg text-[13px] font-semibold text-white shadow-sm transition-all flex items-center gap-1.5 ${
                  isPermanentDelete
                    ? 'bg-red-600 hover:bg-red-700 active:scale-[0.98]'
                    : 'bg-brand-primary hover:bg-blue-700 active:scale-[0.98]'
                }`}
              >
                {isPermanentDelete ? <Trash2 size={15} /> : <Archive size={15} />}
                {isPermanentDelete ? 'Delete Forever' : 'Archive & Train Agent'}
              </button>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
