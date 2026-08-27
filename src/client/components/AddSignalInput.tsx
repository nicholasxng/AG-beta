/* Extracted sub-component to handle signal input state locally and reduce re-renders in the main matrix layout */
import React, { useState } from 'react';
import { SearchBrief } from '../types';

interface AddSignalInputProps {
  placeholder?: string;
  section: keyof SearchBrief;
  subField: string;
  onAdd: (section: keyof SearchBrief, subField: string, value: string) => void;
  onCancel?: () => void;
}

export const AddSignalInput: React.FC<AddSignalInputProps> = React.memo(({ section, subField, onAdd, onCancel, placeholder = 'Enter value...' }) => {
  const [inputValue, setInputValue] = useState('');

  const handleSave = () => {
    if (inputValue.trim()) {
      onAdd(section, subField, inputValue.trim());
      setInputValue('');
    }
  };

  const buttonText = section === 'fitCalibration' ? 'OK' : 'Save';

  return (
    <div className="flex items-center gap-2 mt-2">
      <input
        type="text"
        value={inputValue}
        onChange={(e) => setInputValue(e.target.value)}
        onKeyDown={(e) => e.key === 'Enter' && handleSave()}
        placeholder={placeholder}
        className="text-xs p-1.5 rounded border border-neutral-300 flex-1 focus:ring-1 focus:ring-blue-500"
        autoFocus
      />
      <button
        onClick={handleSave}
        className={`text-xs bg-blue-600 text-white rounded font-medium ${section === 'fitCalibration' ? 'px-1.5 py-1' : 'px-2 py-1'}`}
      >
        {buttonText}
      </button>
      {onCancel && (
        <button onClick={onCancel} className="px-2 py-1 text-xs text-neutral-500 hover:text-neutral-800">
          Cancel
        </button>
      )}
    </div>
  );
});
