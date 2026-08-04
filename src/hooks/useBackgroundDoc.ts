import { useState } from 'react';
import { progressStore } from '../lib/ProgressStore';
import { readGoogleDocApi } from '../lib/apiClient';

export interface UseBackgroundDocParams {
  token: string | null;
  docId: string;
  sheetId: string;
  saveSettings: (sheetId: string, docId: string) => void;
  setError: (err: string | null) => void;
}

export interface UseBackgroundDocResult {
  background: string;
  setBackground: React.Dispatch<React.SetStateAction<string>>;
  fetchBackgroundFromDoc: () => Promise<void>;
  resetBackground: () => void;
}

/**
 * Manages the user's professional background text — importing it from a
 * Google Doc and exposing it for downstream workflow hooks.
 */
export function useBackgroundDoc({
  token,
  docId,
  sheetId,
  saveSettings,
  setError,
}: UseBackgroundDocParams): UseBackgroundDocResult {
  const [background, setBackground] = useState('');

  const fetchBackgroundFromDoc = async () => {
    if (!docId) {
      setError('Please provide a Google Doc ID.');
      return;
    }
    progressStore.setState({
      isImporting: true,
      logs: ['Fetching background from Google Doc...'],
    });
    setError(null);
    try {
      const data = await readGoogleDocApi(docId, token!);
      setBackground(data.text);
      progressStore.setState((prev) => ({
        logs: [...prev.logs, 'Background imported successfully.'],
      }));
      saveSettings(sheetId, docId);
    } catch (err: any) {
      setError(err.message);
    } finally {
      progressStore.setState({ isImporting: false });
    }
  };

  const resetBackground = () => {
    setBackground('');
  };

  return { background, setBackground, fetchBackgroundFromDoc, resetBackground };
}
