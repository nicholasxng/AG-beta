import React from 'react';
import { SearchBrief } from '../types';
import { SearchBriefView } from './SearchBriefView';

interface SearchBriefMatrixProps {
  searchBrief?: SearchBrief;
  onUpdateSearchBrief: (updated: SearchBrief) => void;
  isReadOnly?: boolean;
}

export const SearchBriefMatrix: React.FC<SearchBriefMatrixProps> = (props) => {
  return <SearchBriefView {...props} />;
};
