/**
 * SuggestionChip — chat suggestion pill.
 * Extracted from JackAndJillLayout.tsx per AGY-59.
 */
import React from 'react';

export interface SuggestionChipProps {
  label: string;
}

// ⚡ Bolt: Memoize SuggestionChip to prevent O(n) re-renders when parent input state changes on every keystroke
export const SuggestionChip = React.memo(function SuggestionChip({ label }: SuggestionChipProps) {
  return (
    <button className="whitespace-nowrap px-4 py-2 rounded-full border border-gray-200 text-[13px] text-gray-500 hover:bg-gray-50 hover:text-gray-800 transition-colors">
      {label}
    </button>
  );
});
