/**
 * TabButton — document view tab pill.
 * Extracted from JackAndJillLayout.tsx per AGY-59.
 */
import React from 'react';

export interface TabButtonProps {
  label: string;
  active?: boolean;
}

export function TabButton({ label, active }: TabButtonProps) {
  return (
    <button
      className={`px-4 py-1.5 text-[13px] font-medium rounded-full ${active ? 'bg-white border border-gray-200 shadow-sm text-gray-900' : 'text-gray-500 hover:bg-gray-100'}`}
    >
      {label}
    </button>
  );
}
