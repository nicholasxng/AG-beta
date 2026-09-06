import React from 'react';
import { SearchBrief } from '../types';
import { SearchBriefView } from './SearchBriefView';

interface SearchBriefMatrixProps {
  searchBrief?: SearchBrief;
  onUpdateSearchBrief: (updated: SearchBrief) => void;
  isReadOnly?: boolean;
  initialTargetSection?: { section: string; subField?: string } | null;
  onClearTargetSection?: () => void;
}

export const SearchBriefMatrix: React.FC<SearchBriefMatrixProps> = (props) => {
  return <SearchBriefView {...props} />;
};
