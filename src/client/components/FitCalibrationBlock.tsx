/**
 * FitCalibrationBlock
 * Extracted from SearchBriefView.tsx to enforce single responsibility
 * and simplify the main layout component.
 */
import React from 'react';
import { Plus } from 'lucide-react';
import { SearchBrief } from '../types';
import { SignalPill } from './SignalPill';
import { AddSignalInput } from './AddSignalInput';

interface FitCalibrationBlockProps {
  searchBrief?: SearchBrief;
  isReadOnly: boolean;
  activeInput: { section: string; subField: string } | null;
  setActiveInput: React.Dispatch<React.SetStateAction<{ section: string; subField: string } | null>>;
  handleAddSignal: (section: keyof SearchBrief, subField: string, value: string) => void;
  handleRemoveSignal: (section: keyof SearchBrief, subField: string, index: number) => void;
  handleCancelInput: () => void;
  getSubFieldBadge: (field: string) => string;
  formatSubFieldLabel: (field: string) => string;
}

// ⚡ Bolt: Wrapped FitCalibrationBlock in React.memo to isolate its renders from the heavy SearchBriefView parent.
// Impact: Skips rendering this complex sub-section when unrelated parts of the search brief are updated.
export const FitCalibrationBlock: React.FC<FitCalibrationBlockProps> = React.memo(({
  searchBrief,
  isReadOnly,
  activeInput,
  setActiveInput,
  handleAddSignal,
  handleRemoveSignal,
  handleCancelInput,
  getSubFieldBadge,
  formatSubFieldLabel,
}) => {
  return (
    <div className="p-5 rounded-xl border border-brand-outline-variant bg-brand-surface shadow-xs space-y-4">
      <h4 className="text-sm font-bold text-brand-on-surface border-b border-brand-outline-variant pb-2">Fit Calibration</h4>
      <div className="flex flex-col gap-3">
        {(['excellent', 'good', 'borderline', 'notAFit'] as const).map((sub) => (
          <div
            key={sub}
            className="p-3.5 rounded-xl bg-brand-surface-low border border-brand-outline-variant flex flex-col gap-2.5 overflow-hidden"
          >
            <div className="flex items-center justify-between">
              <span className={`text-[11px] font-bold px-2.5 py-0.5 rounded-md border ${getSubFieldBadge(sub)}`}>
                {formatSubFieldLabel(sub)}
              </span>
              {!isReadOnly && (
                <button
                  type="button"
                  onClick={() => { setActiveInput({ section: 'fitCalibration', subField: sub }); }}
                  className="text-xs text-brand-primary hover:text-blue-700 flex items-center gap-1 font-medium transition-colors"
                >
                  <Plus size={13} /> Add
                </button>
              )}
            </div>
            <div className="flex flex-wrap gap-1.5 max-w-full">
              {(searchBrief?.fitCalibration?.[sub] || []).map((sig, idx) => (
                <SignalPill
                  key={idx}
                  text={sig.text}
                  isHardStop={sub === 'notAFit'}
                  isReadOnly={isReadOnly}
                  section="fitCalibration"
                  subField={sub}
                  index={idx}
                  onRemove={handleRemoveSignal}
                  removeIconSize={11}
                />
              ))}
            </div>
            {activeInput?.section === 'fitCalibration' && activeInput?.subField === sub && (
              <AddSignalInput
                section="fitCalibration"
                subField={sub}
                onSave={handleAddSignal}
                onCancel={handleCancelInput}
                placeholder="Enter fit criteria..."
                saveText="Save"
              />
            )}
          </div>
        ))}
      </div>
    </div>
  );
});
