import React, { useState } from 'react';
import { Plus, X, Lock } from 'lucide-react';
import { SearchBrief, FitLevel } from '../types';
import { AddSignalModal } from './AddSignalModal';

interface SearchBriefMatrixProps {
  searchBrief?: SearchBrief;
  onUpdateSearchBrief: (updated: SearchBrief) => void;
  isReadOnly?: boolean;
}

const CATEGORIES = [
  { id: 'location', label: 'Location' },
  { id: 'compensation', label: 'Compensation' },
  { id: 'culture', label: 'Company Culture' },
  { id: 'role', label: 'Role' },
] as const;

const FIT_LEVELS = [
  {
    id: 'excellent',
    label: 'Excellent Fit',
    color: 'bg-green-50 text-green-700 border-green-100 hover:bg-green-100',
    pillColor: 'bg-green-100 text-green-800',
  },
  {
    id: 'good',
    label: 'Good Fit',
    color: 'bg-blue-50 text-blue-700 border-blue-100 hover:bg-blue-100',
    pillColor: 'bg-blue-100 text-blue-800',
  },
  {
    id: 'borderline',
    label: 'Borderline',
    color: 'bg-amber-50 text-amber-700 border-amber-100 hover:bg-amber-100',
    pillColor: 'bg-amber-100 text-amber-800',
  },
  {
    id: 'not_a_fit',
    label: 'Not a Fit',
    color: 'bg-red-50 text-red-700 border-red-100 hover:bg-red-100',
    pillColor: 'bg-red-100 text-red-800',
  },
] as const;

const DEFAULT_CATEGORY = { excellent: [], good: [], borderline: [], not_a_fit: [] };
const DEFAULT_BRIEF: SearchBrief = {
  location: { ...DEFAULT_CATEGORY },
  compensation: { ...DEFAULT_CATEGORY },
  culture: { ...DEFAULT_CATEGORY },
  role: { ...DEFAULT_CATEGORY },
};

// ⚡ Bolt: Memoize signals in the search matrix to prevent re-rendering all signals on every keystroke
const SignalPill = React.memo(
  ({
    signal,
    catId,
    levelId,
    idx,
    pillColor,
    isReadOnly,
    onRemove,
  }: {
    signal: string;
    catId: 'location' | 'compensation' | 'culture' | 'role';
    levelId: FitLevel;
    idx: number;
    pillColor: string;
    isReadOnly: boolean;
    onRemove: (cat: 'location' | 'compensation' | 'culture' | 'role', fitLevel: FitLevel, signalIndex: number) => void;
  }) => {
    return (
      <span
        className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[12px] font-medium border border-gray-100 shadow-xxs ${pillColor}`}
      >
        {signal}
        {!isReadOnly && (
          <button
            aria-label={`Remove signal: ${signal}`}
            onClick={() => onRemove(catId, levelId, idx)}
            className="text-gray-400 hover:text-gray-600 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary rounded-full p-0.5"
          >
            <X size={12} />
          </button>
        )}
      </span>
    );
  },
);

// ⚡ Bolt: Memoize SearchBriefMatrix to avoid re-rendering entire matrix on parent keystrokes (json editor)
export const SearchBriefMatrix = React.memo(function SearchBriefMatrix({
  searchBrief = DEFAULT_BRIEF,
  onUpdateSearchBrief,
  isReadOnly = false,
}: SearchBriefMatrixProps) {
  const [modalState, setModalState] = useState<{
    isOpen: boolean;
    category: 'location' | 'compensation' | 'culture' | 'role';
    fitLevel: FitLevel;
  } | null>(null);

  const handleAddSignal = (signal: string) => {
    if (!modalState) return;
    const { category, fitLevel } = modalState;

    const currentCategory = searchBrief[category] || { excellent: [], good: [], borderline: [], not_a_fit: [] };
    const currentSignals = currentCategory[fitLevel] || [];

    if (currentSignals.includes(signal)) return; // Avoid duplicates

    const updatedBrief = {
      ...searchBrief,
      [category]: {
        ...currentCategory,
        [fitLevel]: [...currentSignals, signal],
      },
    };

    onUpdateSearchBrief(updatedBrief);
  };

  const handleRemoveSignal = React.useCallback(
    (category: 'location' | 'compensation' | 'culture' | 'role', fitLevel: FitLevel, signalIndex: number) => {
      if (isReadOnly) return;

      const currentCategory = searchBrief[category];
      const currentSignals = currentCategory[fitLevel] || [];

      const updatedBrief = {
        ...searchBrief,
        [category]: {
          ...currentCategory,
          [fitLevel]: currentSignals.filter((_, i) => i !== signalIndex),
        },
      };

      onUpdateSearchBrief(updatedBrief);
    },
    [searchBrief, onUpdateSearchBrief, isReadOnly],
  );

  return (
    <div className="space-y-6 font-['Epilogue',sans-serif]">
      <div className="flex items-center justify-between">
        <h3 className="text-[15px] font-semibold text-gray-900">Search Brief Matrix</h3>
        {isReadOnly && (
          <span className="flex items-center gap-1.5 text-xs text-amber-600 bg-amber-50 border border-amber-100 px-2.5 py-1 rounded-md font-medium">
            <Lock size={12} /> Editor Locked (Chat Active)
          </span>
        )}
      </div>

      <div className="border border-gray-200 rounded-xl overflow-hidden bg-white shadow-xs">
        {CATEGORIES.map((cat, catIdx) => {
          const catData = searchBrief[cat.id] || { excellent: [], good: [], borderline: [], not_a_fit: [] };

          return (
            <div key={cat.id} className={`p-5 ${catIdx !== CATEGORIES.length - 1 ? 'border-b border-gray-200' : ''}`}>
              <h4 className="text-[14px] font-bold text-gray-900 mb-4">{cat.label}</h4>

              <div className="space-y-3.5">
                {FIT_LEVELS.map((level) => {
                  const signals = catData[level.id] || [];

                  return (
                    <div key={level.id} className="flex flex-col sm:flex-row sm:items-start gap-2.5 sm:gap-4 py-1.5">
                      <div className="sm:w-32 shrink-0">
                        <span
                          className={`inline-block text-[11px] font-bold px-2.5 py-0.5 rounded border ${level.color}`}
                        >
                          {level.label}
                        </span>
                      </div>

                      <div className="flex-1 flex flex-wrap items-center gap-2">
                        {signals.map((signal, idx) => (
                          <SignalPill
                            key={idx}
                            signal={signal}
                            catId={cat.id}
                            levelId={level.id}
                            pillColor={level.pillColor}
                            idx={idx}
                            isReadOnly={isReadOnly}
                            onRemove={handleRemoveSignal}
                          />
                        ))}

                        {!isReadOnly && (
                          <button
                            onClick={() => setModalState({ isOpen: true, category: cat.id, fitLevel: level.id })}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-medium border border-dashed border-gray-300 hover:border-gray-400 text-gray-500 hover:text-gray-700 transition-all bg-gray-50/50 hover:bg-gray-50 cursor-pointer"
                          >
                            <Plus size={11} /> Add signal
                          </button>
                        )}

                        {isReadOnly && signals.length === 0 && (
                          <span className="text-[12px] text-gray-400 italic">No signals defined</span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>

      {modalState && (
        <AddSignalModal
          isOpen={modalState.isOpen}
          category={modalState.category}
          fitLevel={modalState.fitLevel}
          onClose={() => setModalState(null)}
          onAdd={handleAddSignal}
        />
      )}
    </div>
  );
});
