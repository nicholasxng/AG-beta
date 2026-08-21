/**
 * SuggestionChip — chat suggestion pill.
 * Extracted from JackAndJillLayout.tsx per AGY-59.
 */
import React from 'react';

export interface SuggestionChipProps {
  label: string;
}

// ⚡ Bolt: Memoize SuggestionChip to prevent re-renders when chat input state changes
export const SuggestionChip = React.memo(function SuggestionChip({ label }: SuggestionChipProps) {
  return (
    <button className="whitespace-nowrap px-4 py-2 rounded-full border border-gray-200 dark:border-brand-outline-variant text-[13px] text-gray-500 dark:text-brand-on-surface-variant hover:bg-gray-50 dark:hover:bg-brand-surface-low hover:text-gray-800 dark:hover:text-brand-on-surface transition-colors">
      {label}
    </button>
  );
});
