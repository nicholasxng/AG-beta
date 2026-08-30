import React from 'react';
import { X } from 'lucide-react';
import { SearchBrief } from '../types';

interface SignalPillProps {
  text: string;
  isHardStop: boolean;
  isReadOnly: boolean;
  section: keyof SearchBrief;
  subField: string;
  index: number;
  onRemove: (section: keyof SearchBrief, subField: string, index: number) => void;
  customClasses?: string;
  removeIconSize?: number;
}

export const SignalPill = React.memo(
  function SignalPill({
    text,
    isHardStop,
    isReadOnly,
    section,
    subField,
    index,
    onRemove,
    customClasses,
    removeIconSize = 12,
  }: SignalPillProps) {
    const baseClasses = customClasses
      ? `inline-flex items-center gap-1.5 max-w-full break-words whitespace-normal text-left ${customClasses}`
      : `inline-flex items-center gap-1.5 text-xs px-2.5 py-1 rounded-lg border max-w-full break-words whitespace-normal text-left ${
          isHardStop
            ? 'bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-800/60 text-rose-800 dark:text-rose-300'
            : 'bg-neutral-50 dark:bg-brand-surface-container border-neutral-200 dark:border-brand-outline-variant text-neutral-800 dark:text-brand-on-surface'
        }`;

    return (
      <span className={baseClasses}>
        {text}
        {!isReadOnly && (
          <button
            type="button"
            onClick={() => onRemove(section, subField, index)}
            className="shrink-0 p-0.5 rounded hover:bg-black/5 dark:hover:bg-white/10 hover:text-rose-600 transition-colors"
            aria-label={`Remove ${text}`}
          >
            <X size={removeIconSize} />
          </button>
        )}
      </span>
    );
  }
);
