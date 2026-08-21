/**
 * Extracted state management and event handlers for the SearchBriefView.
 * This decouples complex UI logic (adding/removing signals, updating scalars)
 * from the presentation layer to improve readability and testability.
 */
import { useState, useCallback } from 'react';
import { SearchBrief, SearchBriefSignal } from '../types';
import { createEmptySearchBrief, normalize } from '@/shared/lib/mergeSearchBrief';

const EMPTY_BRIEF = createEmptySearchBrief();

export function useSearchBriefEditor(
  searchBrief: SearchBrief = EMPTY_BRIEF,
  onUpdateSearchBrief: (updated: SearchBrief) => void
) {
  const [activeInput, setActiveInput] = useState<{ section: string; subField: string } | null>(null);
  const [inputValue, setInputValue] = useState('');

  const handleOverviewChange = useCallback((newText: string) => {
    onUpdateSearchBrief({
      ...searchBrief,
      overview: {
        text: newText,
        provenance: 'user',
        updatedAt: new Date().toISOString(),
      },
    });
  }, [searchBrief, onUpdateSearchBrief]);

  const handleScalarChange = useCallback((section: 'targetJobs' | 'compensation', field: 'levelFloor' | 'minimum', value: string) => {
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
  }, [searchBrief, onUpdateSearchBrief]);

  const handleAddSignal = useCallback((section: keyof SearchBrief, subField: string) => {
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
  }, [searchBrief, inputValue, onUpdateSearchBrief]);

  const handleRemoveSignal = useCallback((section: keyof SearchBrief, subField: string, index: number) => {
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
  }, [searchBrief, onUpdateSearchBrief]);

  return {
    activeInput,
    setActiveInput,
    inputValue,
    setInputValue,
    handleOverviewChange,
    handleScalarChange,
    handleAddSignal,
    handleRemoveSignal,
  };
}
