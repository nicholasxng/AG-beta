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
      ? customClasses
      : `inline-flex items-center gap-1 text-xs px-2.5 py-1 rounded-md border ${
          isHardStop
            ? 'bg-rose-50 border-rose-200 text-rose-800'
            : 'bg-neutral-50 border-neutral-200 text-neutral-800'
        }`;

    return (
      <span className={baseClasses}>
        {text}
        {!isReadOnly && (
          <button onClick={() => onRemove(section, subField, index)} className="hover:text-rose-600">
            <X size={removeIconSize} />
          </button>
        )}
      </span>
    );
  }
);
