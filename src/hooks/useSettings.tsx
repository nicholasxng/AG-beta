import React, { useState, useEffect } from 'react';
import { doc, getDocFromServer, getDoc, setDoc, serverTimestamp } from 'firebase/firestore';
import { db } from '../lib/auth';
import { useAuth } from './useAuth';
import { handleFirestoreError, OperationType } from '../lib/firestoreErrors';

export interface SettingsContextType {
  docId: string;
  setDocId: React.Dispatch<React.SetStateAction<string>>;
  sheetId: string;
  setSheetId: React.Dispatch<React.SetStateAction<string>>;
  isSettingsLoading: boolean;
  setIsSettingsLoading: React.Dispatch<React.SetStateAction<boolean>>;
  useFallback: boolean;
  setUseFallback: React.Dispatch<React.SetStateAction<boolean>>;
  saveSettings: (sId: string, dId: string) => Promise<void>;
  clearSettings: () => void;
}

export const SettingsContext = React.createContext<SettingsContextType | null>(null);

export function SettingsProvider({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();

  const [docId, setDocId] = useState('');
  const [sheetId, setSheetId] = useState('');
  const [isSettingsLoading, setIsSettingsLoading] = useState(true);
  const [useFallback, setUseFallback] = useState(false);
  const [prevUser, setPrevUser] = useState(user);

  // Synchronously derive loading state to prevent 1-frame/2-second flickers
  if (user !== prevUser) {
    setPrevUser(user);
    if (user) {
      setIsSettingsLoading(true);
    }
  }

  // Load cached settings
  useEffect(() => {
    async function loadSettings() {
      if (!user) {
        setIsSettingsLoading(false);
        return;
      }

      // 1. Immediately hydrate from local storage cache for instant UI rendering
      const localSheet = localStorage.getItem(`recruiter_sheetId_${user.uid}`);
      const localDoc = localStorage.getItem(`recruiter_docId_${user.uid}`);

      if (localSheet) setSheetId(localSheet);
      if (localDoc) setDocId(localDoc);

      // 2. Test connection once per user session
      let connTimeoutId: any;
      try {
        await Promise.race([
          getDocFromServer(doc(db, '_health_check', 'connection')),
          new Promise((_, reject) => {
            connTimeoutId = setTimeout(() => reject(new Error('Firebase connection test timed out')), 2000);
          }),
        ]);
      } catch (e: any) {
        if (e.message.includes('permission-denied') || e.message.includes('NOT_FOUND')) {
          // Expected 404 or 403 on healthy connection to non-existent path
        } else {
          console.warn('Firestore might be struggling:', e.message);
        }
      } finally {
        clearTimeout(connTimeoutId);
      }

      try {
        const settingsRef = doc(db, 'user_settings', user.uid);
        let settingsSnap;
        let fetchTimeoutId: any;
        try {
          settingsSnap = await Promise.race([
            getDoc(settingsRef),
            new Promise<any>((_, reject) => {
              fetchTimeoutId = setTimeout(() => reject(new Error('Firestore settings fetch timed out')), 10000);
            }),
          ]);
        } catch (innerErr) {
          handleFirestoreError(innerErr, OperationType.GET, `user_settings/${user.uid}`);
        } finally {
          clearTimeout(fetchTimeoutId);
        }

        if (settingsSnap && typeof settingsSnap.exists === 'function' && settingsSnap.exists()) {
          const data = settingsSnap.data();
          if (data) {
            if (data.sheetId) {
              setSheetId(data.sheetId);
              localStorage.setItem(`recruiter_sheetId_${user.uid}`, data.sheetId);
            }
            if (data.docId) {
              setDocId(data.docId);
              localStorage.setItem(`recruiter_docId_${user.uid}`, data.docId);
            }
          }
        }
      } catch (err: any) {
        console.warn('Settings fetch soft-failed, falling back to local storage defaults:', err.message);
      } finally {
        setIsSettingsLoading(false);
      }
    }
    loadSettings();
  }, [user]);

  const isInitialMount = React.useRef(true);

  // Debounced auto-save for settings
  useEffect(() => {
    if (!user || isSettingsLoading) return;

    if (isInitialMount.current) {
      isInitialMount.current = false;
      return;
    }

    const timer = setTimeout(() => {
      saveSettings(sheetId, docId);
    }, 2000); // Save 2 seconds after last change

    return () => clearTimeout(timer);
  }, [sheetId, docId, user, isSettingsLoading]);

  const saveSettings = async (sId: string, dId: string) => {
    if (!user) return;
    try {
      localStorage.setItem(`recruiter_sheetId_${user.uid}`, sId);
      localStorage.setItem(`recruiter_docId_${user.uid}`, dId);

      try {
        await Promise.race([
          setDoc(
            doc(db, 'user_settings', user.uid),
            {
              sheetId: sId,
              docId: dId,
              updatedAt: serverTimestamp(),
            },
            { merge: true },
          ),
          new Promise((_, reject) => setTimeout(() => reject(new Error('Firestore settings save timed out')), 10000)),
        ]);
      } catch (innerErr) {
        handleFirestoreError(innerErr, OperationType.WRITE, `user_settings/${user.uid}`);
      }
    } catch (err: any) {
      // Use debug instead of error for transient background sync failures
      console.debug('Silent settings sync failed:', err.message);
    }
  };

  const clearSettings = () => {
    setSheetId('');
    setDocId('');
  };

  const value = {
    docId,
    setDocId,
    sheetId,
    setSheetId,
    isSettingsLoading,
    setIsSettingsLoading,
    useFallback,
    setUseFallback,
    saveSettings,
    clearSettings,
  };

  return <SettingsContext.Provider value={value}>{children}</SettingsContext.Provider>;
}

export function useSettings() {
  const context = React.useContext(SettingsContext);
  if (!context) {
    throw new Error('useSettings must be used within a SettingsProvider');
  }
  return context;
}
