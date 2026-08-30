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
  containerClassName = 'flex items-center gap-2 mt-2',
  inputClassName = 'text-xs p-1.5 rounded border border-neutral-300 flex-1 focus:ring-1 focus:ring-blue-500',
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
      <button onClick={() => onSave(section, subField, value)} className={saveText === 'OK' ? "px-1.5 py-1 text-xs bg-blue-600 text-white rounded" : "px-2 py-1 text-xs bg-blue-600 text-white rounded font-medium"}>
        {saveText}
      </button>
      {onCancel && (
        <button onClick={onCancel} className="px-2 py-1 text-xs text-neutral-500 hover:text-neutral-800">
          Cancel
        </button>
      )}
    </div>
  );
});
