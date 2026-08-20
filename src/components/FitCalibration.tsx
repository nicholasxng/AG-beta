import React from 'react';
import { Plus, X } from 'lucide-react';
import { SearchBrief } from '../types';

interface FitCalibrationProps {
  searchBrief?: SearchBrief;
  isReadOnly?: boolean;
  activeInput: { section: string; subField: string } | null;
  inputValue: string;
  setInputValue: (value: string) => void;
  setActiveInput: (active: { section: string; subField: string } | null) => void;
  handleAddSignal: (section: keyof SearchBrief, subField: string) => void;
  handleRemoveSignal: (section: keyof SearchBrief, subField: string, index: number) => void;
  getSubFieldBadge: (field: string) => string;
  formatSubFieldLabel: (field: string) => string;
}

/**
 * Renders the Fit Calibration matrix for candidate preferences.
 * Extracted from SearchBriefView to enforce single responsibility.
 */
export const FitCalibration: React.FC<FitCalibrationProps> = ({
  searchBrief,
  isReadOnly,
  activeInput,
  inputValue,
  setInputValue,
  setActiveInput,
  handleAddSignal,
  handleRemoveSignal,
  getSubFieldBadge,
  formatSubFieldLabel,
}) => {
  return (
    <div className="p-5 rounded-xl border border-neutral-200 bg-white shadow-xs space-y-4">
      <h4 className="text-sm font-bold text-neutral-900 border-b border-neutral-100 pb-2">Fit Calibration</h4>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        {(['excellent', 'good', 'borderline', 'notAFit'] as const).map((sub) => (
          <div key={sub} className="p-3 rounded-lg bg-neutral-50/50 border border-neutral-200 space-y-2">
            <div className="flex items-center justify-between">
              <span className={`text-[10px] font-bold px-2 py-0.5 rounded border ${getSubFieldBadge(sub)}`}>
                {formatSubFieldLabel(sub)}
              </span>
              {!isReadOnly && (
                <button
                  onClick={() => { setActiveInput({ section: 'fitCalibration', subField: sub }); setInputValue(''); }}
                  className="text-xs text-blue-600 hover:text-blue-800 font-medium"
                >
                  <Plus size={12} />
                </button>
              )}
            </div>
            <div className="flex flex-wrap gap-1">
              {(searchBrief?.fitCalibration?.[sub] || []).map((sig, idx) => (
                <span
                  key={idx}
                  className={`inline-flex items-center gap-1 text-[11px] px-2 py-0.5 rounded border ${
                    sub === 'notAFit' ? 'bg-rose-50 border-rose-200 text-rose-800' : 'bg-white border-neutral-200 text-neutral-800'
                  }`}
                >
                  {sig.text}
                  {!isReadOnly && (
                    <button onClick={() => handleRemoveSignal('fitCalibration', sub, idx)} className="hover:text-rose-600">
                      <X size={10} />
                    </button>
                  )}
                </span>
              ))}
            </div>
            {activeInput?.section === 'fitCalibration' && activeInput?.subField === sub && (
              <div className="flex items-center gap-1 mt-1">
                <input
                  type="text"
                  value={inputValue}
                  onChange={(e) => setInputValue(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && handleAddSignal('fitCalibration', sub)}
                  placeholder="Criteria..."
                  className="text-xs p-1 rounded border border-neutral-300 flex-1"
                  autoFocus
                />
                <button onClick={() => handleAddSignal('fitCalibration', sub)} className="px-1.5 py-1 text-xs bg-blue-600 text-white rounded">OK</button>
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
};
