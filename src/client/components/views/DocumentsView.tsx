/**
 * DocumentsView — Right-panel view for the Documents tab.
 * Renders the live SearchBriefPane (search_brief.md) representing the durable truth
 * of candidate criteria.
 */
import React from 'react';
import { SearchBrief } from '../../types';
import { SearchBriefPane } from '../SearchBriefPane';

interface DocumentsViewProps {
  brief?: SearchBrief;
}

export function DocumentsView({ brief }: DocumentsViewProps) {
  return (
    <div className="h-full">
      <SearchBriefPane brief={brief} />
    </div>
  );
}
