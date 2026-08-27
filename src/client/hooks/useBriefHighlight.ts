/* Extracted custom hook to manage reactive highlighting state for search brief sections. */
import { useState, useEffect, useRef } from 'react';
import { SearchBrief, SEARCH_BRIEF_DESCRIPTOR, SearchBriefSection } from '../types';

export function useBriefHighlight(brief: SearchBrief | undefined) {
  const [highlightedSections, setHighlightedSections] = useState<Set<string>>(new Set());
  const prevBriefRef = useRef<SearchBrief | undefined>(brief);

  // M3: Reactive highlight when deltas modify sections in real time
  useEffect(() => {
    if (!prevBriefRef.current || !brief) {
      prevBriefRef.current = brief;
      return;
    }

    const changed = new Set<string>();

    if (brief.overview?.text !== prevBriefRef.current.overview?.text) {
      changed.add('overview');
    }

    for (const [sectionKey, config] of Object.entries(SEARCH_BRIEF_DESCRIPTOR) as [SearchBriefSection, { array: readonly string[]; scalar: readonly string[] }][]) {
      const oldSec = (prevBriefRef.current as any)[sectionKey] || {};
      const newSec = (brief as any)[sectionKey] || {};

      for (const sub of config.array) {
        const oldLen = oldSec[sub]?.length || 0;
        const newLen = newSec[sub]?.length || 0;
        if (oldLen !== newLen || JSON.stringify(oldSec[sub]) !== JSON.stringify(newSec[sub])) {
          changed.add(sectionKey);
        }
      }

      for (const scalarKey of config.scalar) {
        if (oldSec[scalarKey]?.value !== newSec[scalarKey]?.value) {
          changed.add(sectionKey);
        }
      }
    }

    if (changed.size > 0) {
      setHighlightedSections(changed);
      const timer = setTimeout(() => {
        setHighlightedSections(new Set());
      }, 3000);
      prevBriefRef.current = brief;
      return () => clearTimeout(timer);
    }

    prevBriefRef.current = brief;
  }, [brief]);

  const getHighlightClass = (sectionName: string) => {
    return highlightedSections.has(sectionName)
      ? 'bg-blue-50/80 ring-2 ring-blue-300 rounded-lg p-2.5 -mx-2.5 transition-all duration-500'
      : 'transition-all duration-500';
  };

  return { highlightedSections, getHighlightClass };
}
