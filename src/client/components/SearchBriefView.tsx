import React, { useState } from 'react';
import { Plus, X, Lock, ShieldAlert, Sparkles } from 'lucide-react';
import { SearchBrief, SearchBriefSignal, SEARCH_BRIEF_DESCRIPTOR, SearchBriefSection } from '../types';
import { createEmptySearchBrief, normalize } from '@/shared/lib/mergeSearchBrief';

interface SearchBriefViewProps {
  searchBrief?: SearchBrief;
  onUpdateSearchBrief: (updated: SearchBrief) => void;
  isReadOnly?: boolean;
}

export const SearchBriefView: React.FC<SearchBriefViewProps> = ({
  searchBrief = createEmptySearchBrief(),
  onUpdateSearchBrief,
  isReadOnly = false,
}) => {
  const [activeInput, setActiveInput] = useState<{ section: string; subField: string } | null>(null);
  const [inputValue, setInputValue] = useState('');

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

  const handleAddSignal = (section: keyof SearchBrief, subField: string) => {
    if (!inputValue.trim()) return;
    const sectionObj = (searchBrief as any)[section] || {};
    const currentList: SearchBriefSignal[] = sectionObj[subField] || [];

    if (currentList.some((s) => normalize(s.text) === normalize(inputValue))) {
      setActiveInput(null);
      setInputValue('');
      return;
    }

    const updatedBrief = {
      ...searchBrief,
      [section]: {
        ...sectionObj,
        [subField]: [
          ...currentList,
          { text: inputValue.trim(), provenance: 'user' as const, evidence: 'Manual entry' },
        ],
      },
    };

    onUpdateSearchBrief(updatedBrief);
    setActiveInput(null);
    setInputValue('');
  };

  const handleRemoveSignal = (section: keyof SearchBrief, subField: string, index: number) => {
    const sectionObj = (searchBrief as any)[section];
    if (!sectionObj || !Array.isArray(sectionObj[subField])) return;

    const updatedList = sectionObj[subField].filter((_: any, i: number) => i !== index);
    const updatedBrief = {
      ...searchBrief,
      [section]: {
        ...sectionObj,
        [subField]: updatedList,
      },
    };

    onUpdateSearchBrief(updatedBrief);
  };

  const isHardStop = (field: string) => field === 'exclusions' || field === 'notAFit' || field === 'minimum' || field === 'levelFloor';

  const getSubFieldBadge = (field: string) => {
    switch (field) {
      case 'ideal':
      case 'mustHave':
      case 'wantsToWorkWith':
      case 'similarTo':
      case 'excellent':
        return 'bg-emerald-50 text-emerald-800 border-emerald-200';
      case 'openTo':
      case 'wouldLike':
      case 'expected':
      case 'good':
        return 'bg-blue-50 text-blue-800 border-blue-200';
      case 'borderline':
        return 'bg-amber-50 text-amber-800 border-amber-200';
      case 'exclusions':
      case 'notAFit':
        return 'bg-rose-50 text-rose-800 border-rose-200';
      case 'minimum':
      case 'levelFloor':
        return 'bg-amber-50 text-amber-900 border-amber-300 font-semibold';
      default:
        return 'bg-neutral-50 text-neutral-800 border-neutral-200';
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
          <h3 className="text-lg font-bold text-neutral-900">Search Brief</h3>
          <p className="text-xs text-neutral-500">The durable truth about candidate preferences and hard constraints.</p>
        </div>
        {isReadOnly && (
          <span className="flex items-center gap-1.5 text-xs text-amber-700 bg-amber-50 border border-amber-200 px-3 py-1 rounded-md font-medium">
            <Lock size={12} /> AI Signals Locked During Chat
          </span>
        )}
      </div>

      {/* Description Callout */}
      <div className="p-3.5 rounded-lg bg-neutral-50 border border-neutral-200 font-mono text-xs text-neutral-600 leading-relaxed">
        <span className="text-neutral-900 font-semibold">description:</span> The durable truth about what this candidate wants from their next role. Paragraphs carry the nuance, lists grade the fit; only Exclusions lines, the compensation Minimum, and the Target jobs Level floor are hard stops.
      </div>

      {/* Block 1: Overview Narrative */}
      <div className="p-5 rounded-xl border border-neutral-200 bg-white shadow-xs space-y-2">
        <div className="flex items-center justify-between">
          <label className="text-sm font-bold text-neutral-900 flex items-center gap-2">
            Overview Summary
            {searchBrief?.overview?.provenance === 'ai' && (
              <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-blue-700 bg-blue-50 px-2 py-0.5 rounded-full border border-blue-200">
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
          className="w-full text-sm p-3 rounded-lg border border-neutral-200 focus:outline-hidden focus:ring-2 focus:ring-blue-500 focus:border-transparent leading-relaxed resize-y"
        />
      </div>

      {/* Section Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* Block 2: Target Sectors */}
        <div className="p-5 rounded-xl border border-neutral-200 bg-white shadow-xs space-y-4">
          <h4 className="text-sm font-bold text-neutral-900 border-b border-neutral-100 pb-2">Target Sectors</h4>
          {(['ideal', 'openTo', 'exclusions'] as const).map((sub) => (
            <div key={sub} className="space-y-1.5">
              <div className="flex items-center justify-between">
                <span className={`text-[11px] font-bold px-2 py-0.5 rounded border ${getSubFieldBadge(sub)}`}>
                  {formatSubFieldLabel(sub)}
                </span>
                {!isReadOnly && (
                  <button
                    onClick={() => { setActiveInput({ section: 'targetSectors', subField: sub }); setInputValue(''); }}
                    className="text-xs text-blue-600 hover:text-blue-800 flex items-center gap-1 font-medium"
                  >
                    <Plus size={12} /> Add
                  </button>
                )}
              </div>
              <div className="flex flex-wrap gap-1.5">
                {(searchBrief?.targetSectors?.[sub] || []).map((sig, idx) => (
                  <span
                    key={idx}
                    className={`inline-flex items-center gap-1 text-xs px-2.5 py-1 rounded-md border ${
                      isHardStop(sub) ? 'bg-rose-50 border-rose-200 text-rose-800' : 'bg-neutral-50 border-neutral-200 text-neutral-800'
                    }`}
                  >
                    {sig.text}
                    {!isReadOnly && (
                      <button aria-label={`Remove ${sig.text}`} onClick={() => handleRemoveSignal('targetSectors', sub, idx)} className="hover:text-rose-600">
                        <X size={12} />
                      </button>
                    )}
                  </span>
                ))}
              </div>
              {activeInput?.section === 'targetSectors' && activeInput?.subField === sub && (
                <div className="flex items-center gap-2 mt-2">
                  <input
                    type="text"
                    value={inputValue}
                    onChange={(e) => setInputValue(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && handleAddSignal('targetSectors', sub)}
                    placeholder="Enter industry or sector..."
                    className="text-xs p-1.5 rounded border border-neutral-300 flex-1 focus:ring-1 focus:ring-blue-500"
                    autoFocus
                  />
                  <button onClick={() => handleAddSignal('targetSectors', sub)} className="px-2 py-1 text-xs bg-blue-600 text-white rounded font-medium">Save</button>
                  <button onClick={() => setActiveInput(null)} className="px-2 py-1 text-xs text-neutral-500 hover:text-neutral-800">Cancel</button>
                </div>
              )}
            </div>
          ))}
        </div>

        {/* Block 3: Target Companies */}
        <div className="p-5 rounded-xl border border-neutral-200 bg-white shadow-xs space-y-4">
          <h4 className="text-sm font-bold text-neutral-900 border-b border-neutral-100 pb-2">Target Companies</h4>
          {(['similarTo', 'wouldLike', 'exclusions'] as const).map((sub) => (
            <div key={sub} className="space-y-1.5">
              <div className="flex items-center justify-between">
                <span className={`text-[11px] font-bold px-2 py-0.5 rounded border ${getSubFieldBadge(sub)}`}>
                  {formatSubFieldLabel(sub)}
                </span>
                {!isReadOnly && (
                  <button
                    onClick={() => { setActiveInput({ section: 'targetCompanies', subField: sub }); setInputValue(''); }}
                    className="text-xs text-blue-600 hover:text-blue-800 flex items-center gap-1 font-medium"
                  >
                    <Plus size={12} /> Add
                  </button>
                )}
              </div>
              <div className="flex flex-wrap gap-1.5">
                {(searchBrief?.targetCompanies?.[sub] || []).map((sig, idx) => (
                  <span
                    key={idx}
                    className={`inline-flex items-center gap-1 text-xs px-2.5 py-1 rounded-md border ${
                      isHardStop(sub) ? 'bg-rose-50 border-rose-200 text-rose-800' : 'bg-neutral-50 border-neutral-200 text-neutral-800'
                    }`}
                  >
                    {sig.text}
                    {!isReadOnly && (
                      <button aria-label={`Remove ${sig.text}`} onClick={() => handleRemoveSignal('targetCompanies', sub, idx)} className="hover:text-rose-600">
                        <X size={12} />
                      </button>
                    )}
                  </span>
                ))}
              </div>
              {activeInput?.section === 'targetCompanies' && activeInput?.subField === sub && (
                <div className="flex items-center gap-2 mt-2">
                  <input
                    type="text"
                    value={inputValue}
                    onChange={(e) => setInputValue(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && handleAddSignal('targetCompanies', sub)}
                    placeholder="Enter company or stage..."
                    className="text-xs p-1.5 rounded border border-neutral-300 flex-1 focus:ring-1 focus:ring-blue-500"
                    autoFocus
                  />
                  <button onClick={() => handleAddSignal('targetCompanies', sub)} className="px-2 py-1 text-xs bg-blue-600 text-white rounded font-medium">Save</button>
                  <button onClick={() => setActiveInput(null)} className="px-2 py-1 text-xs text-neutral-500 hover:text-neutral-800">Cancel</button>
                </div>
              )}
            </div>
          ))}
        </div>

        {/* Block 4: Target Jobs */}
        <div className="p-5 rounded-xl border border-neutral-200 bg-white shadow-xs space-y-4">
          <h4 className="text-sm font-bold text-neutral-900 border-b border-neutral-100 pb-2">Target Jobs</h4>
          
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
              className="w-full text-xs p-2 rounded-md border border-neutral-200 focus:ring-1 focus:ring-blue-500"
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
                    onClick={() => { setActiveInput({ section: 'targetJobs', subField: sub }); setInputValue(''); }}
                    className="text-xs text-blue-600 hover:text-blue-800 flex items-center gap-1 font-medium"
                  >
                    <Plus size={12} /> Add
                  </button>
                )}
              </div>
              <div className="flex flex-wrap gap-1.5">
                {(searchBrief?.targetJobs?.[sub] || []).map((sig, idx) => (
                  <span
                    key={idx}
                    className={`inline-flex items-center gap-1 text-xs px-2.5 py-1 rounded-md border ${
                      isHardStop(sub) ? 'bg-rose-50 border-rose-200 text-rose-800' : 'bg-neutral-50 border-neutral-200 text-neutral-800'
                    }`}
                  >
                    {sig.text}
                    {!isReadOnly && (
                      <button aria-label={`Remove ${sig.text}`} onClick={() => handleRemoveSignal('targetJobs', sub, idx)} className="hover:text-rose-600">
                        <X size={12} />
                      </button>
                    )}
                  </span>
                ))}
              </div>
              {activeInput?.section === 'targetJobs' && activeInput?.subField === sub && (
                <div className="flex items-center gap-2 mt-2">
                  <input
                    type="text"
                    value={inputValue}
                    onChange={(e) => setInputValue(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && handleAddSignal('targetJobs', sub)}
                    placeholder="Enter role title or exclusion..."
                    className="text-xs p-1.5 rounded border border-neutral-300 flex-1 focus:ring-1 focus:ring-blue-500"
                    autoFocus
                  />
                  <button onClick={() => handleAddSignal('targetJobs', sub)} className="px-2 py-1 text-xs bg-blue-600 text-white rounded font-medium">Save</button>
                  <button onClick={() => setActiveInput(null)} className="px-2 py-1 text-xs text-neutral-500 hover:text-neutral-800">Cancel</button>
                </div>
              )}
            </div>
          ))}
        </div>

        {/* Block 5: Location */}
        <div className="p-5 rounded-xl border border-neutral-200 bg-white shadow-xs space-y-4">
          <h4 className="text-sm font-bold text-neutral-900 border-b border-neutral-100 pb-2">Location</h4>
          {(['mustHave', 'wouldLike', 'exclusions'] as const).map((sub) => (
            <div key={sub} className="space-y-1.5">
              <div className="flex items-center justify-between">
                <span className={`text-[11px] font-bold px-2 py-0.5 rounded border ${getSubFieldBadge(sub)}`}>
                  {formatSubFieldLabel(sub)}
                </span>
                {!isReadOnly && (
                  <button
                    onClick={() => { setActiveInput({ section: 'location', subField: sub }); setInputValue(''); }}
                    className="text-xs text-blue-600 hover:text-blue-800 flex items-center gap-1 font-medium"
                  >
                    <Plus size={12} /> Add
                  </button>
                )}
              </div>
              <div className="flex flex-wrap gap-1.5">
                {(searchBrief?.location?.[sub] || []).map((sig, idx) => (
                  <span
                    key={idx}
                    className={`inline-flex items-center gap-1 text-xs px-2.5 py-1 rounded-md border ${
                      isHardStop(sub) ? 'bg-rose-50 border-rose-200 text-rose-800' : 'bg-neutral-50 border-neutral-200 text-neutral-800'
                    }`}
                  >
                    {sig.text}
                    {!isReadOnly && (
                      <button aria-label={`Remove ${sig.text}`} onClick={() => handleRemoveSignal('location', sub, idx)} className="hover:text-rose-600">
                        <X size={12} />
                      </button>
                    )}
                  </span>
                ))}
              </div>
              {activeInput?.section === 'location' && activeInput?.subField === sub && (
                <div className="flex items-center gap-2 mt-2">
                  <input
                    type="text"
                    value={inputValue}
                    onChange={(e) => setInputValue(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && handleAddSignal('location', sub)}
                    placeholder="Enter location criteria..."
                    className="text-xs p-1.5 rounded border border-neutral-300 flex-1 focus:ring-1 focus:ring-blue-500"
                    autoFocus
                  />
                  <button onClick={() => handleAddSignal('location', sub)} className="px-2 py-1 text-xs bg-blue-600 text-white rounded font-medium">Save</button>
                  <button onClick={() => setActiveInput(null)} className="px-2 py-1 text-xs text-neutral-500 hover:text-neutral-800">Cancel</button>
                </div>
              )}
            </div>
          ))}
        </div>

        {/* Block 6: Compensation */}
        <div className="p-5 rounded-xl border border-neutral-200 bg-white shadow-xs space-y-4">
          <h4 className="text-sm font-bold text-neutral-900 border-b border-neutral-100 pb-2">Compensation</h4>
          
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
              className="w-full text-xs p-2 rounded-md border border-neutral-200 focus:ring-1 focus:ring-blue-500 font-semibold"
            />
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <span className={`text-[11px] font-bold px-2 py-0.5 rounded border ${getSubFieldBadge('expected')}`}>
                Expected Total Comp
              </span>
              {!isReadOnly && (
                <button
                  onClick={() => { setActiveInput({ section: 'compensation', subField: 'expected' }); setInputValue(''); }}
                  className="text-xs text-blue-600 hover:text-blue-800 flex items-center gap-1 font-medium"
                >
                  <Plus size={12} /> Add
                </button>
              )}
            </div>
            <div className="flex flex-wrap gap-1.5">
              {(searchBrief?.compensation?.expected || []).map((sig, idx) => (
                <span
                  key={idx}
                  className="inline-flex items-center gap-1 text-xs px-2.5 py-1 rounded-md border bg-neutral-50 border-neutral-200 text-neutral-800"
                >
                  {sig.text}
                  {!isReadOnly && (
                    <button aria-label={`Remove ${sig.text}`} onClick={() => handleRemoveSignal('compensation', 'expected', idx)} className="hover:text-rose-600">
                      <X size={12} />
                    </button>
                  )}
                </span>
              ))}
            </div>
            {activeInput?.section === 'compensation' && activeInput?.subField === 'expected' && (
              <div className="flex items-center gap-2 mt-2">
                <input
                  type="text"
                  value={inputValue}
                  onChange={(e) => setInputValue(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && handleAddSignal('compensation', 'expected')}
                  placeholder="e.g. $200,000 base + equity"
                  className="text-xs p-1.5 rounded border border-neutral-300 flex-1 focus:ring-1 focus:ring-blue-500"
                  autoFocus
                />
                <button onClick={() => handleAddSignal('compensation', 'expected')} className="px-2 py-1 text-xs bg-blue-600 text-white rounded font-medium">Save</button>
                <button onClick={() => setActiveInput(null)} className="px-2 py-1 text-xs text-neutral-500 hover:text-neutral-800">Cancel</button>
              </div>
            )}
          </div>
        </div>

        {/* Block 7: Skills and Tools */}
        <div className="p-5 rounded-xl border border-neutral-200 bg-white shadow-xs space-y-4">
          <h4 className="text-sm font-bold text-neutral-900 border-b border-neutral-100 pb-2">Skills & Tools</h4>
          {(['wantsToWorkWith', 'exclusions'] as const).map((sub) => (
            <div key={sub} className="space-y-1.5">
              <div className="flex items-center justify-between">
                <span className={`text-[11px] font-bold px-2 py-0.5 rounded border ${getSubFieldBadge(sub)}`}>
                  {formatSubFieldLabel(sub)}
                </span>
                {!isReadOnly && (
                  <button
                    onClick={() => { setActiveInput({ section: 'skillsAndTools', subField: sub }); setInputValue(''); }}
                    className="text-xs text-blue-600 hover:text-blue-800 flex items-center gap-1 font-medium"
                  >
                    <Plus size={12} /> Add
                  </button>
                )}
              </div>
              <div className="flex flex-wrap gap-1.5">
                {(searchBrief?.skillsAndTools?.[sub] || []).map((sig, idx) => (
                  <span
                    key={idx}
                    className={`inline-flex items-center gap-1 text-xs px-2.5 py-1 rounded-md border ${
                      isHardStop(sub) ? 'bg-rose-50 border-rose-200 text-rose-800' : 'bg-neutral-50 border-neutral-200 text-neutral-800'
                    }`}
                  >
                    {sig.text}
                    {!isReadOnly && (
                      <button aria-label={`Remove ${sig.text}`} onClick={() => handleRemoveSignal('skillsAndTools', sub, idx)} className="hover:text-rose-600">
                        <X size={12} />
                      </button>
                    )}
                  </span>
                ))}
              </div>
              {activeInput?.section === 'skillsAndTools' && activeInput?.subField === sub && (
                <div className="flex items-center gap-2 mt-2">
                  <input
                    type="text"
                    value={inputValue}
                    onChange={(e) => setInputValue(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && handleAddSignal('skillsAndTools', sub)}
                    placeholder="Enter tool or technology..."
                    className="text-xs p-1.5 rounded border border-neutral-300 flex-1 focus:ring-1 focus:ring-blue-500"
                    autoFocus
                  />
                  <button onClick={() => handleAddSignal('skillsAndTools', sub)} className="px-2 py-1 text-xs bg-blue-600 text-white rounded font-medium">Save</button>
                  <button onClick={() => setActiveInput(null)} className="px-2 py-1 text-xs text-neutral-500 hover:text-neutral-800">Cancel</button>
                </div>
              )}
            </div>
          ))}
        </div>
      </div>

      {/* Block 8: Fit Calibration (Full Width) */}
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
                    aria-label={`Add ${formatSubFieldLabel(sub)}`}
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
                      <button aria-label={`Remove ${sig.text}`} onClick={() => handleRemoveSignal('fitCalibration', sub, idx)} className="hover:text-rose-600">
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
    </div>
  );
};
