/**
 * Extracted from SearchBriefView to enforce single responsibility and simplify the main view.
 * Renders a single criteria pill (signal) with an optional remove button.
 */
import React from 'react';
import { X } from 'lucide-react';

interface SignalPillProps {
  text: string;
  isHardStop?: boolean;
  isFitCalibration?: boolean;
  isFitCalibrationNotAFit?: boolean;
  isReadOnly?: boolean;
  onRemove: () => void;
}

export const SignalPill: React.FC<SignalPillProps> = ({
  text,
  isHardStop = false,
  isFitCalibration = false,
  isFitCalibrationNotAFit = false,
  isReadOnly = false,
  onRemove,
}) => {
  if (isFitCalibration) {
    return (
      <span
        className={`inline-flex items-center gap-1 text-[11px] px-2 py-0.5 rounded border ${
          isFitCalibrationNotAFit ? 'bg-rose-50 border-rose-200 text-rose-800' : 'bg-white border-neutral-200 text-neutral-800'
        }`}
      >
        {text}
        {!isReadOnly && (
          <button onClick={onRemove} className="hover:text-rose-600">
            <X size={10} />
          </button>
        )}
      </span>
    );
  }

  return (
    <span
      className={`inline-flex items-center gap-1 text-xs px-2.5 py-1 rounded-md border ${
        isHardStop ? 'bg-rose-50 border-rose-200 text-rose-800' : 'bg-neutral-50 border-neutral-200 text-neutral-800'
      }`}
    >
      {text}
      {!isReadOnly && (
        <button onClick={onRemove} className="hover:text-rose-600">
          <X size={12} />
        </button>
      )}
    </span>
  );
};
