import { useState, useEffect } from 'react';
import { progressStore, type ProgressState } from '../lib/ProgressStore';

export function useProgressStore() {
  const [state, setState] = useState<ProgressState>(progressStore.getState());
  
  useEffect(() => {
    return progressStore.subscribe(setState);
  }, []);

  return state;
}
