/**
 * SuggestionList — renders a horizontal list of chat suggestion chips.
 * Extracted from ChatInterface.tsx to keep the main layout clean.
 */
import React from 'react';
import { SuggestionChip } from './SuggestionChip';

// ⚡ Bolt: Memoize SuggestionList to prevent re-renders when parent input changes
export const SuggestionList = React.memo(function SuggestionList() {
  return (
    <div className="flex gap-2 mb-4 overflow-x-auto pb-2 scrollbar-hide">
      <SuggestionChip label="Search for roles" />
      <SuggestionChip label="Featured roles" />
      <SuggestionChip label="Update preferences" />
      <SuggestionChip label="Salary help" />
      <SuggestionChip label="CV help" />
      <SuggestionChip label="Coaching" />
    </div>
  );
});
