import React, { useState, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { BookmarkPlus, EyeOff, Check, X, Loader2 } from 'lucide-react';
import { DISMISS_REASONS, type DismissReasonChip } from '../../types/marketIntel';

export interface SignalCurationMenuProps {
  signalId: string;
  onDismiss: (reason: DismissReasonChip, notes?: string) => Promise<void> | void;
  onSaveToPrep: () => Promise<void> | void;
  isPending?: boolean;
}

export const SignalCurationMenu: React.FC<SignalCurationMenuProps> = React.memo(
  function SignalCurationMenu({
    signalId: _signalId,
    onDismiss,
    onSaveToPrep,
    isPending = false,
  }) {
    const [isDismissOpen, setIsDismissOpen] = useState(false);
    const [isSaving, setIsSaving] = useState(false);
    const [isDismissing, setIsDismissing] = useState(false);

    const handleSave = useCallback(async () => {
      if (isSaving || isPending) return;
      try {
        setIsSaving(true);
        await onSaveToPrep();
      } finally {
        setIsSaving(false);
      }
    }, [onSaveToPrep, isSaving, isPending]);

    const handleSelectReason = useCallback(
      async (reason: DismissReasonChip) => {
        if (isDismissing || isPending) return;
        try {
          setIsDismissing(true);
          await onDismiss(reason);
          setIsDismissOpen(false);
        } finally {
          setIsDismissing(false);
        }
      },
      [onDismiss, isDismissing, isPending],
    );

    return (
      <div className="relative inline-flex flex-col items-end text-left font-sans">
        {/* Primary Action Buttons */}
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleSave}
            disabled={isSaving || isPending}
            aria-label="Save to Prep"
            className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-md border border-brand-outline-variant bg-white dark:bg-brand-surface text-brand-on-surface hover:bg-brand-primary-container hover:border-brand-primary hover:text-brand-primary transition-all disabled:opacity-50 disabled:cursor-not-allowed shadow-xs"
          >
            {isSaving ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin text-brand-primary" />
            ) : (
              <BookmarkPlus className="w-3.5 h-3.5 text-brand-primary" />
            )}
            <span>Save to Prep</span>
          </button>

          <button
            type="button"
            onClick={() => setIsDismissOpen((prev) => !prev)}
            disabled={isDismissing || isPending}
            aria-expanded={isDismissOpen}
            aria-label="Dismiss signal"
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-md border transition-all ${
              isDismissOpen
                ? 'bg-gray-100 dark:bg-brand-surface-high border-gray-400 text-brand-on-surface'
                : 'border-brand-outline-variant bg-white dark:bg-brand-surface text-brand-on-surface-variant hover:bg-red-50 hover:border-red-200 hover:text-red-700'
            } disabled:opacity-50 disabled:cursor-not-allowed shadow-xs`}
          >
            {isDismissing ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <EyeOff className="w-3.5 h-3.5" />
            )}
            <span>Dismiss</span>
          </button>
        </div>

        {/* Dismiss Reasons Popover */}
        <AnimatePresence>
          {isDismissOpen && (
            <motion.div
              initial={{ opacity: 0, y: -4, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -4, scale: 0.96 }}
              transition={{ duration: 0.15, ease: 'easeOut' }}
              className="absolute right-0 top-full mt-2 z-20 w-72 p-3 bg-white dark:bg-brand-surface border border-brand-outline-variant rounded-xl shadow-lg space-y-2.5"
            >
              <div className="flex items-center justify-between border-b border-brand-outline-variant pb-1.5">
                <span className="text-xs font-bold text-brand-on-surface">Why dismiss this signal?</span>
                <button
                  type="button"
                  onClick={() => setIsDismissOpen(false)}
                  aria-label="Cancel dismissal"
                  className="text-brand-on-surface-variant hover:text-brand-on-surface p-0.5 rounded hover:bg-gray-100 dark:hover:bg-brand-surface-high transition-colors"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>

              <div className="flex flex-col gap-1.5">
                {DISMISS_REASONS.map((reason) => (
                  <button
                    key={reason.id}
                    type="button"
                    onClick={() => handleSelectReason(reason.id)}
                    disabled={isDismissing}
                    className="flex items-center justify-between text-left text-xs px-2.5 py-1.5 rounded-lg border border-transparent hover:border-brand-outline-variant hover:bg-brand-surface-low text-brand-on-surface transition-all"
                  >
                    <span>{reason.label}</span>
                    <Check className="w-3 h-3 opacity-0 hover:opacity-100 text-brand-primary" />
                  </button>
                ))}
              </div>

              <div className="pt-1 border-t border-brand-outline-variant flex justify-end">
                <button
                  type="button"
                  onClick={() => setIsDismissOpen(false)}
                  className="text-[11px] font-semibold text-brand-on-surface-variant hover:text-brand-on-surface hover:underline px-1"
                >
                  Cancel
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    );
  },
);
