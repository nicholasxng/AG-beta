/**
 * Encapsulates the UI and local state for displaying and editing a list of search brief signals (pills).
 * Extracts repetitive inline state management from SearchBriefView to enforce single responsibility.
 */
import React, { useState } from 'react';
import { Plus, X } from 'lucide-react';
import { SearchBriefSignal } from '../types';

interface SearchBriefSignalGroupProps {
  label: string;
  badgeClass: string;
  signals: SearchBriefSignal[];
  isReadOnly: boolean;
  isHardStop: boolean;
  isCompact?: boolean; // For fit calibration block
  onAdd: (text: string) => void;
  onRemove: (index: number) => void;
}

export const SearchBriefSignalGroup: React.FC<SearchBriefSignalGroupProps> = ({
  label,
  badgeClass,
  signals,
  isReadOnly,
  isHardStop,
  isCompact = false,
  onAdd,
  onRemove,
}) => {
  const [isAdding, setIsAdding] = useState(false);
  const [inputValue, setInputValue] = useState('');

  const handleAdd = () => {
    if (inputValue.trim()) {
      onAdd(inputValue);
      setInputValue('');
    }
    setIsAdding(false);
  };

  const handleCancel = () => {
    setIsAdding(false);
    setInputValue('');
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      handleAdd();
    } else if (e.key === 'Escape') {
      handleCancel();
    }
  };

  if (isCompact) {
    return (
      <div className="flex flex-col gap-2 h-full">
        <div className="flex items-center justify-between">
          <span className={`text-[10px] font-bold px-2 py-0.5 rounded border ${badgeClass}`}>
            {label}
          </span>
          {!isReadOnly && (
            <button
              onClick={() => setIsAdding(true)}
              className="text-xs text-blue-600 hover:text-blue-800 font-medium p-1 -mr-1"
            >
              <Plus size={12} />
            </button>
          )}
        </div>
        <div className="flex flex-wrap gap-1">
          {signals.map((sig, idx) => (
            <span
              key={idx}
              className={`inline-flex items-center gap-1 text-[11px] px-2 py-0.5 rounded border ${
                isHardStop ? 'bg-rose-50 border-rose-200 text-rose-800' : 'bg-white border-neutral-200 text-neutral-800'
              }`}
            >
              {sig.text}
              {!isReadOnly && (
                <button onClick={() => onRemove(idx)} className="hover:text-rose-600">
                  <X size={10} />
                </button>
              )}
            </span>
          ))}
        </div>
        {isAdding && (
          <div className="flex items-center gap-1 mt-1">
            <input
              type="text"
              value={inputValue}
              onChange={(e) => setInputValue(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder="Criteria..."
              className="text-xs p-1 rounded border border-neutral-300 flex-1 min-w-0 focus:ring-1 focus:ring-blue-500 focus:outline-hidden"
              autoFocus
            />
            <button onClick={handleAdd} className="px-1.5 py-1 text-xs bg-blue-600 text-white rounded shrink-0">OK</button>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between">
        <span className={`text-[11px] font-bold px-2 py-0.5 rounded border ${badgeClass}`}>
          {label}
        </span>
        {!isReadOnly && (
          <button
            onClick={() => setIsAdding(true)}
            className="text-xs text-blue-600 hover:text-blue-800 flex items-center gap-1 font-medium"
          >
            <Plus size={12} /> Add
          </button>
        )}
      </div>
      <div className="flex flex-wrap gap-1.5">
        {signals.map((sig, idx) => (
          <span
            key={idx}
            className={`inline-flex items-center gap-1 text-xs px-2.5 py-1 rounded-md border ${
              isHardStop ? 'bg-rose-50 border-rose-200 text-rose-800' : 'bg-neutral-50 border-neutral-200 text-neutral-800'
            }`}
          >
            {sig.text}
            {!isReadOnly && (
              <button onClick={() => onRemove(idx)} className="hover:text-rose-600 focus:outline-hidden">
                <X size={12} />
              </button>
            )}
          </span>
        ))}
      </div>
      {isAdding && (
        <div className="flex items-center gap-2 mt-2">
          <input
            type="text"
            value={inputValue}
            onChange={(e) => setInputValue(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Enter value..."
            className="text-xs p-1.5 rounded border border-neutral-300 flex-1 focus:ring-1 focus:ring-blue-500 focus:outline-hidden"
            autoFocus
          />
          <button onClick={handleAdd} className="px-2 py-1 text-xs bg-blue-600 text-white rounded font-medium focus:outline-hidden">Save</button>
          <button onClick={handleCancel} className="px-2 py-1 text-xs text-neutral-500 hover:text-neutral-800 focus:outline-hidden">Cancel</button>
        </div>
      )}
    </div>
  );
};
