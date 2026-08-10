/**
 * SignalPill - A small UI component representing a saved preference/signal.
 *
 * Refactoring rationale: Extracted from SearchBriefMatrix.tsx to improve
 * readability and enforce single responsibility. Isolating this component
 * makes the parent matrix layout cleaner and allows the pill to be tested
 * or reused independently.
 */
import React from 'react';
import { X } from 'lucide-react';
import { FitLevel } from '../types';

// ⚡ Bolt: Memoize signals in the search matrix to prevent re-rendering all signals on every keystroke
export const SignalPill = React.memo(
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
        className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[12px] font-medium border border-gray-100 dark:border-brand-outline-variant shadow-xxs ${pillColor}`}
      >
        {signal}
        {!isReadOnly && (
          <button
            aria-label={`Remove signal: ${signal}`}
            onClick={() => onRemove(catId, levelId, idx)}
            className="text-brand-outline hover:text-brand-on-surface-variant transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary rounded-full p-0.5"
          >
            <X size={12} />
          </button>
        )}
      </span>
    );
  },
);
