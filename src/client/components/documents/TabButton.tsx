/**
 * TabButton — document view tab pill.
 * Extracted from JackAndJillLayout.tsx per AGY-59.
 */
import React from 'react';

export interface TabButtonProps {
  label: string;
  active?: boolean;
}

// ⚡ Bolt: Memoize TabButton to prevent unnecessary re-renders in DocumentsView lists
export const TabButton = React.memo(function TabButton({ label, active }: TabButtonProps) {
  return (
    <button
      className={`px-4 py-1.5 text-[13px] font-medium rounded-full ${active ? 'bg-white dark:bg-brand-surface-lowest border border-gray-200 dark:border-brand-outline-variant shadow-sm text-brand-on-surface' : 'text-gray-500 dark:text-brand-on-surface-variant hover:bg-gray-100 dark:hover:bg-brand-surface-container'}`}
    >
      {label}
    </button>
  );
});
