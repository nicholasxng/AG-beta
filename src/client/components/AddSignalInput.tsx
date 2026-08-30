// Component for adding new signals to the Search Brief.
// Extracted to enforce single responsibility and simplify SearchBriefView.tsx.
import React from 'react';
import { SearchBrief } from '../types';

interface AddSignalInputProps {
  section: keyof SearchBrief;
  subField: string;
  onSave: (section: keyof SearchBrief, subField: string, value: string) => void;
  onCancel?: () => void;
  placeholder: string;
  saveText?: string;
  containerClassName?: string;
  inputClassName?: string;
}

export const AddSignalInput = React.memo(function AddSignalInput({
  section,
  subField,
  onSave,
  onCancel,
  placeholder,
  saveText = 'Save',
  containerClassName = 'flex items-center gap-2 mt-2 max-w-full',
  inputClassName = 'text-xs p-2 rounded-lg border border-neutral-300 dark:border-brand-outline-variant bg-white dark:bg-brand-surface text-neutral-900 dark:text-brand-on-surface flex-1 focus:ring-1 focus:ring-brand-primary',
}: AddSignalInputProps) {
  const [value, setValue] = React.useState('');
  return (
    <div className={containerClassName}>
      <input
        type="text"
        value={value}
        onChange={(e) => setValue(e.target.value)}
        onKeyDown={(e) => e.key === 'Enter' && onSave(section, subField, value)}
        placeholder={placeholder}
        className={inputClassName}
        autoFocus
      />
      <button
        type="button"
        onClick={() => onSave(section, subField, value)}
        className="px-2.5 py-1 text-xs bg-brand-primary hover:bg-blue-700 text-white rounded-lg font-medium transition-colors shadow-xs shrink-0"
      >
        {saveText}
      </button>
      {onCancel && (
        <button
          type="button"
          onClick={onCancel}
          className="px-2 py-1 text-xs text-neutral-500 dark:text-brand-on-surface-variant hover:text-neutral-800 dark:hover:text-brand-on-surface transition-colors shrink-0"
        >
          Cancel
        </button>
      )}
    </div>
  );
});
