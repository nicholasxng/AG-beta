import React, { useState, useRef, useEffect, useCallback } from 'react';
import { Plus, Lock, Sparkles } from 'lucide-react';
import { SearchBrief, SearchBriefSignal, SEARCH_BRIEF_DESCRIPTOR, SearchBriefSection } from '../types';
import { createEmptySearchBrief, normalize } from '@/shared/lib/mergeSearchBrief';
import { SignalPill } from './SignalPill';

interface SearchBriefViewProps {
  searchBrief?: SearchBrief;
  onUpdateSearchBrief: (updated: SearchBrief) => void;
  isReadOnly?: boolean;
}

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

const AddSignalInput = React.memo(function AddSignalInput({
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
        className="px-2.5 py-1 text-xs bg-brand-primary hover:bg-blue-700 text-white rounded-lg font-medium transition-colors shadow-xs"
      >
        {saveText}
      </button>
      {onCancel && (
        <button
          type="button"
          onClick={onCancel}
          className="px-2 py-1 text-xs text-neutral-500 dark:text-brand-on-surface-variant hover:text-neutral-800 dark:hover:text-brand-on-surface transition-colors"
        >
          Cancel
        </button>
      )}
    </div>
  );
});

export const SearchBriefView: React.FC<SearchBriefViewProps> = ({
  searchBrief = createEmptySearchBrief(),
  onUpdateSearchBrief,
  isReadOnly = false,
}) => {
  const [activeInput, setActiveInput] = useState<{ section: string; subField: string } | null>(null);

  // Use ref to keep latest searchBrief to prevent stale closures in handleRemoveSignal without triggering re-renders
  const latestBrief = useRef(searchBrief);
  useEffect(() => {
    latestBrief.current = searchBrief;
  }, [searchBrief]);

  const handleCancelInput = useCallback(() => setActiveInput(null), []);

  const handleOverviewChange = (newText: string) => {
    onUpdateSearchBrief({
      ...searchBrief,
      overview: {
        text: newText,
        provenance: 'user',
        updatedAt: new Date().toISOString(),
      },
    });
  };

  const handleScalarChange = (section: 'targetJobs' | 'compensation', field: 'levelFloor' | 'minimum', value: string) => {
    onUpdateSearchBrief({
      ...searchBrief,
      [section]: {
        ...searchBrief[section],
        [field]: {
          value,
          provenance: 'user',
          updatedAt: new Date().toISOString(),
        },
      },
    });
  };

  const handleAddSignal = useCallback((section: keyof SearchBrief, subField: string, value: string) => {
    if (!value.trim()) return;
    const currentBrief = latestBrief.current;
    const sectionObj = (currentBrief as any)[section] || {};
    const currentList: SearchBriefSignal[] = sectionObj[subField] || [];

    if (currentList.some((s) => normalize(s.text) === normalize(value))) {
      setActiveInput(null);
      return;
    }

    const updatedBrief = {
      ...currentBrief,
      [section]: {
        ...sectionObj,
        [subField]: [
          ...currentList,
          { text: value.trim(), provenance: 'user' as const, evidence: 'Manual entry' },
        ],
      },
    };

    onUpdateSearchBrief(updatedBrief);
    setActiveInput(null);
  }, [onUpdateSearchBrief]);

  const handleRemoveSignal = useCallback((section: keyof SearchBrief, subField: string, index: number) => {
    const currentBrief = latestBrief.current;
    const sectionObj = (currentBrief as any)[section];
    if (!sectionObj || !Array.isArray(sectionObj[subField])) return;

    const updatedList = sectionObj[subField].filter((_: any, i: number) => i !== index);
    const updatedBrief = {
      ...currentBrief,
      [section]: {
        ...sectionObj,
        [subField]: updatedList,
      },
    };

    onUpdateSearchBrief(updatedBrief);
  }, [onUpdateSearchBrief]);

  const isHardStop = (field: string) => field === 'exclusions' || field === 'notAFit' || field === 'minimum' || field === 'levelFloor';

  const getSubFieldBadge = (field: string) => {
    switch (field) {
      case 'ideal':
      case 'mustHave':
      case 'wantsToWorkWith':
      case 'similarTo':
      case 'excellent':
        return 'bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800/60';
      case 'openTo':
      case 'wouldLike':
      case 'expected':
      case 'good':
        return 'bg-blue-50 text-blue-800 border-blue-200 dark:bg-blue-950/40 dark:text-blue-300 dark:border-blue-800/60';
      case 'borderline':
        return 'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800/60';
      case 'exclusions':
      case 'notAFit':
        return 'bg-rose-50 text-rose-800 border-rose-200 dark:bg-rose-950/40 dark:text-rose-300 dark:border-rose-800/60';
      case 'minimum':
      case 'levelFloor':
        return 'bg-amber-50 text-amber-900 border-amber-300 font-semibold dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800/60';
      default:
        return 'bg-neutral-50 text-neutral-800 border-neutral-200 dark:bg-brand-surface-container dark:text-brand-on-surface dark:border-brand-outline-variant';
    }
  };

  const formatSubFieldLabel = (field: string) => {
    switch (field) {
      case 'ideal': return 'Ideal';
      case 'openTo': return 'Open to';
      case 'exclusions': return 'Exclusions (Hard Stop)';
      case 'similarTo': return 'Similar to';
      case 'wouldLike': return 'Would like';
      case 'exampleRoleTitles': return 'Example Role Titles';
      case 'levelFloor': return 'Level Floor (Hard Stop)';
      case 'mustHave': return 'Must have';
      case 'minimum': return 'Minimum Base (Hard Stop)';
      case 'expected': return 'Expected';
      case 'wantsToWorkWith': return 'Wants to work with';
      case 'excellent': return 'Excellent Fit';
      case 'good': return 'Good Fit';
      case 'borderline': return 'Borderline';
      case 'notAFit': return 'Not a Fit (Hard Stop)';
      default: return field;
    }
  };

  return (
    <div data-testid="search-brief-view" className="space-y-6 font-['Epilogue',sans-serif]">
      {/* Top Banner & Header */}
      <div className="flex items-center justify-between">
        <div>
          <h3 className="text-lg font-bold text-neutral-900 dark:text-brand-on-surface">Search Brief</h3>
          <p className="text-xs text-neutral-500 dark:text-brand-on-surface-variant">
            The durable truth about candidate preferences and hard constraints.
          </p>
        </div>
        {isReadOnly && (
          <span className="flex items-center gap-1.5 text-xs text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/60 px-3 py-1 rounded-lg font-medium">
            <Lock size={12} /> AI Signals Locked During Chat
          </span>
        )}
      </div>

      {/* Description Callout */}
      <div className="p-3.5 rounded-xl bg-neutral-50 dark:bg-brand-surface-container border border-neutral-200 dark:border-brand-outline-variant font-mono text-xs text-neutral-600 dark:text-brand-on-surface-variant leading-relaxed">
        <span className="text-neutral-900 dark:text-brand-on-surface font-semibold">description:</span> The durable truth about what this candidate wants from their next role. Paragraphs carry the nuance, lists grade the fit; only Exclusions lines, the compensation Minimum, and the Target jobs Level floor are hard stops.
      </div>

      {/* Block 1: Overview Narrative */}
      <div className="p-5 rounded-xl border border-neutral-200 dark:border-brand-outline-variant bg-white dark:bg-brand-surface shadow-xs space-y-2">
        <div className="flex items-center justify-between">
          <label className="text-sm font-bold text-neutral-900 dark:text-brand-on-surface flex items-center gap-2">
            Overview Summary
            {searchBrief?.overview?.provenance === 'ai' && (
              <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-brand-primary dark:text-blue-300 bg-brand-primary-container px-2 py-0.5 rounded-full border border-blue-200 dark:border-brand-outline-variant">
                <Sparkles size={10} /> AI Synthesized
              </span>
            )}
          </label>
        </div>
        <textarea
          data-testid="search-brief-overview-input"
          value={searchBrief?.overview?.text || ''}
          onChange={(e) => handleOverviewChange(e.target.value)}
          placeholder="Candidate background, seniority, and strategic positioning..."
          rows={3}
          disabled={isReadOnly}
          className="w-full text-sm p-3 rounded-lg border border-neutral-200 dark:border-brand-outline-variant bg-white dark:bg-brand-surface-low text-neutral-900 dark:text-brand-on-surface focus:outline-hidden focus:ring-2 focus:ring-brand-primary leading-relaxed resize-y"
        />
      </div>

      {/* Section Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* Block 2: Target Sectors */}
        <div className="p-5 rounded-xl border border-neutral-200 dark:border-brand-outline-variant bg-white dark:bg-brand-surface shadow-xs space-y-4">
          <h4 className="text-sm font-bold text-neutral-900 dark:text-brand-on-surface border-b border-neutral-100 dark:border-brand-outline-variant pb-2">Target Sectors</h4>
          {(['ideal', 'openTo', 'exclusions'] as const).map((sub) => (
            <div key={sub} className="space-y-1.5">
              <div className="flex items-center justify-between">
                <span className={`text-[11px] font-bold px-2 py-0.5 rounded border ${getSubFieldBadge(sub)}`}>
                  {formatSubFieldLabel(sub)}
                </span>
                {!isReadOnly && (
                  <button
                    type="button"
                    onClick={() => { setActiveInput({ section: 'targetSectors', subField: sub }); }}
                    className="text-xs text-brand-primary hover:text-blue-700 flex items-center gap-1 font-medium transition-colors"
                  >
                    <Plus size={12} /> Add
                  </button>
                )}
              </div>
              <div className="flex flex-wrap gap-1.5">
                {(searchBrief?.targetSectors?.[sub] || []).map((sig, idx) => (
                  <SignalPill
                    key={idx}
                    text={sig.text}
                    isHardStop={isHardStop(sub)}
                    isReadOnly={isReadOnly}
                    section="targetSectors" subField={sub} index={idx} onRemove={handleRemoveSignal}
                  />
                ))}
              </div>
              {activeInput?.section === 'targetSectors' && activeInput?.subField === sub && (
                <AddSignalInput section="targetSectors" subField={sub} onSave={handleAddSignal} onCancel={handleCancelInput} placeholder="Enter industry or sector..." />
              )}
            </div>
          ))}
        </div>

        {/* Block 3: Target Companies */}
        <div className="p-5 rounded-xl border border-neutral-200 dark:border-brand-outline-variant bg-white dark:bg-brand-surface shadow-xs space-y-4">
          <h4 className="text-sm font-bold text-neutral-900 dark:text-brand-on-surface border-b border-neutral-100 dark:border-brand-outline-variant pb-2">Target Companies</h4>
          {(['similarTo', 'wouldLike', 'exclusions'] as const).map((sub) => (
            <div key={sub} className="space-y-1.5">
              <div className="flex items-center justify-between">
                <span className={`text-[11px] font-bold px-2 py-0.5 rounded border ${getSubFieldBadge(sub)}`}>
                  {formatSubFieldLabel(sub)}
                </span>
                {!isReadOnly && (
                  <button
                    type="button"
                    onClick={() => { setActiveInput({ section: 'targetCompanies', subField: sub }); }}
                    className="text-xs text-brand-primary hover:text-blue-700 flex items-center gap-1 font-medium transition-colors"
                  >
                    <Plus size={12} /> Add
                  </button>
                )}
              </div>
              <div className="flex flex-wrap gap-1.5">
                {(searchBrief?.targetCompanies?.[sub] || []).map((sig, idx) => (
                  <SignalPill
                    key={idx}
                    text={sig.text}
                    isHardStop={isHardStop(sub)}
                    isReadOnly={isReadOnly}
                    section="targetCompanies" subField={sub} index={idx} onRemove={handleRemoveSignal}
                  />
                ))}
              </div>
              {activeInput?.section === 'targetCompanies' && activeInput?.subField === sub && (
                <AddSignalInput section="targetCompanies" subField={sub} onSave={handleAddSignal} onCancel={handleCancelInput} placeholder="Enter company or stage..." />
              )}
            </div>
          ))}
        </div>

        {/* Block 4: Target Jobs */}
        <div className="p-5 rounded-xl border border-neutral-200 dark:border-brand-outline-variant bg-white dark:bg-brand-surface shadow-xs space-y-4">
          <h4 className="text-sm font-bold text-neutral-900 dark:text-brand-on-surface border-b border-neutral-100 dark:border-brand-outline-variant pb-2">Target Jobs</h4>
          
          {/* Level floor scalar */}
          <div className="space-y-1">
            <span className={`text-[11px] font-bold px-2 py-0.5 rounded border ${getSubFieldBadge('levelFloor')}`}>
              Level Floor (Hard Stop)
            </span>
            <input
              type="text"
              value={searchBrief?.targetJobs?.levelFloor?.value || ''}
              onChange={(e) => handleScalarChange('targetJobs', 'levelFloor', e.target.value)}
              placeholder="e.g. Senior Technical Program Manager — Mid-level and below out"
              disabled={isReadOnly}
              className="w-full text-xs p-2 rounded-lg border border-neutral-200 dark:border-brand-outline-variant bg-white dark:bg-brand-surface-low text-neutral-900 dark:text-brand-on-surface focus:ring-1 focus:ring-brand-primary"
            />
          </div>

          {(['exampleRoleTitles', 'exclusions'] as const).map((sub) => (
            <div key={sub} className="space-y-1.5">
              <div className="flex items-center justify-between">
                <span className={`text-[11px] font-bold px-2 py-0.5 rounded border ${getSubFieldBadge(sub)}`}>
                  {formatSubFieldLabel(sub)}
                </span>
                {!isReadOnly && (
                  <button
                    type="button"
                    onClick={() => { setActiveInput({ section: 'targetJobs', subField: sub }); }}
                    className="text-xs text-brand-primary hover:text-blue-700 flex items-center gap-1 font-medium transition-colors"
                  >
                    <Plus size={12} /> Add
                  </button>
                )}
              </div>
              <div className="flex flex-wrap gap-1.5">
                {(searchBrief?.targetJobs?.[sub] || []).map((sig, idx) => (
                  <SignalPill
                    key={idx}
                    text={sig.text}
                    isHardStop={isHardStop(sub)}
                    isReadOnly={isReadOnly}
                    section="targetJobs" subField={sub} index={idx} onRemove={handleRemoveSignal}
                  />
                ))}
              </div>
              {activeInput?.section === 'targetJobs' && activeInput?.subField === sub && (
                <AddSignalInput section="targetJobs" subField={sub} onSave={handleAddSignal} onCancel={handleCancelInput} placeholder="Enter role title or exclusion..." />
              )}
            </div>
          ))}
        </div>

        {/* Block 5: Location */}
        <div className="p-5 rounded-xl border border-neutral-200 dark:border-brand-outline-variant bg-white dark:bg-brand-surface shadow-xs space-y-4">
          <h4 className="text-sm font-bold text-neutral-900 dark:text-brand-on-surface border-b border-neutral-100 dark:border-brand-outline-variant pb-2">Location</h4>
          {(['mustHave', 'wouldLike', 'exclusions'] as const).map((sub) => (
            <div key={sub} className="space-y-1.5">
              <div className="flex items-center justify-between">
                <span className={`text-[11px] font-bold px-2 py-0.5 rounded border ${getSubFieldBadge(sub)}`}>
                  {formatSubFieldLabel(sub)}
                </span>
                {!isReadOnly && (
                  <button
                    type="button"
                    onClick={() => { setActiveInput({ section: 'location', subField: sub }); }}
                    className="text-xs text-brand-primary hover:text-blue-700 flex items-center gap-1 font-medium transition-colors"
                  >
                    <Plus size={12} /> Add
                  </button>
                )}
              </div>
              <div className="flex flex-wrap gap-1.5">
                {(searchBrief?.location?.[sub] || []).map((sig, idx) => (
                  <SignalPill
                    key={idx}
                    text={sig.text}
                    isHardStop={isHardStop(sub)}
                    isReadOnly={isReadOnly}
                    section="location" subField={sub} index={idx} onRemove={handleRemoveSignal}
                  />
                ))}
              </div>
              {activeInput?.section === 'location' && activeInput?.subField === sub && (
                <AddSignalInput section="location" subField={sub} onSave={handleAddSignal} onCancel={handleCancelInput} placeholder="Enter location criteria..." />
              )}
            </div>
          ))}
        </div>

        {/* Block 6: Compensation */}
        <div className="p-5 rounded-xl border border-neutral-200 dark:border-brand-outline-variant bg-white dark:bg-brand-surface shadow-xs space-y-4">
          <h4 className="text-sm font-bold text-neutral-900 dark:text-brand-on-surface border-b border-neutral-100 dark:border-brand-outline-variant pb-2">Compensation</h4>
          
          {/* Minimum scalar */}
          <div className="space-y-1">
            <span className={`text-[11px] font-bold px-2 py-0.5 rounded border ${getSubFieldBadge('minimum')}`}>
              Minimum Base (Hard Stop)
            </span>
            <input
              type="text"
              value={searchBrief?.compensation?.minimum?.value || ''}
              onChange={(e) => handleScalarChange('compensation', 'minimum', e.target.value)}
              placeholder="e.g. $180,000"
              disabled={isReadOnly}
              className="w-full text-xs p-2 rounded-lg border border-neutral-200 dark:border-brand-outline-variant bg-white dark:bg-brand-surface-low text-neutral-900 dark:text-brand-on-surface focus:ring-1 focus:ring-brand-primary font-semibold"
            />
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <span className={`text-[11px] font-bold px-2 py-0.5 rounded border ${getSubFieldBadge('expected')}`}>
                Expected Total Comp
              </span>
              {!isReadOnly && (
                <button
                  type="button"
                  onClick={() => { setActiveInput({ section: 'compensation', subField: 'expected' }); }}
                  className="text-xs text-brand-primary hover:text-blue-700 flex items-center gap-1 font-medium transition-colors"
                >
                  <Plus size={12} /> Add
                </button>
              )}
            </div>
            <div className="flex flex-wrap gap-1.5">
              {(searchBrief?.compensation?.expected || []).map((sig, idx) => (
                <SignalPill
                  key={idx}
                  text={sig.text}
                  isHardStop={false}
                  isReadOnly={isReadOnly}
                  section="compensation" subField="expected" index={idx} onRemove={handleRemoveSignal}
                />
              ))}
            </div>
            {activeInput?.section === 'compensation' && activeInput?.subField === 'expected' && (
              <AddSignalInput section="compensation" subField="expected" onSave={handleAddSignal} onCancel={handleCancelInput} placeholder="e.g. $200,000 base + equity" />
            )}
          </div>
        </div>

        {/* Block 7: Skills and Tools */}
        <div className="p-5 rounded-xl border border-neutral-200 dark:border-brand-outline-variant bg-white dark:bg-brand-surface shadow-xs space-y-4">
          <h4 className="text-sm font-bold text-neutral-900 dark:text-brand-on-surface border-b border-neutral-100 dark:border-brand-outline-variant pb-2">Skills & Tools</h4>
          {(['wantsToWorkWith', 'exclusions'] as const).map((sub) => (
            <div key={sub} className="space-y-1.5">
              <div className="flex items-center justify-between">
                <span className={`text-[11px] font-bold px-2 py-0.5 rounded border ${getSubFieldBadge(sub)}`}>
                  {formatSubFieldLabel(sub)}
                </span>
                {!isReadOnly && (
                  <button
                    type="button"
                    onClick={() => { setActiveInput({ section: 'skillsAndTools', subField: sub }); }}
                    className="text-xs text-brand-primary hover:text-blue-700 flex items-center gap-1 font-medium transition-colors"
                  >
                    <Plus size={12} /> Add
                  </button>
                )}
              </div>
              <div className="flex flex-wrap gap-1.5">
                {(searchBrief?.skillsAndTools?.[sub] || []).map((sig, idx) => (
                  <SignalPill
                    key={idx}
                    text={sig.text}
                    isHardStop={isHardStop(sub)}
                    isReadOnly={isReadOnly}
                    section="skillsAndTools" subField={sub} index={idx} onRemove={handleRemoveSignal}
                  />
                ))}
              </div>
              {activeInput?.section === 'skillsAndTools' && activeInput?.subField === sub && (
                <AddSignalInput section="skillsAndTools" subField={sub} onSave={handleAddSignal} onCancel={handleCancelInput} placeholder="Enter tool or technology..." />
              )}
            </div>
          ))}
        </div>
      </div>

      {/* Block 8: Fit Calibration (Full Width Stacked Rows) */}
      <div className="p-5 rounded-xl border border-neutral-200 dark:border-brand-outline-variant bg-white dark:bg-brand-surface shadow-xs space-y-4">
        <h4 className="text-sm font-bold text-neutral-900 dark:text-brand-on-surface border-b border-neutral-100 dark:border-brand-outline-variant pb-2">Fit Calibration</h4>
        <div className="flex flex-col gap-3">
          {(['excellent', 'good', 'borderline', 'notAFit'] as const).map((sub) => (
            <div
              key={sub}
              className="p-3.5 rounded-xl bg-neutral-50/70 dark:bg-brand-surface-low border border-neutral-200 dark:border-brand-outline-variant flex flex-col gap-2.5 overflow-hidden"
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
    </div>
  );
};
