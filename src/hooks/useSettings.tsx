import React, { useState, useEffect } from "react";
import { doc, getDocFromServer, getDoc, setDoc, serverTimestamp } from "firebase/firestore";
import { db } from "../lib/auth";
import { useAuth } from "./useAuth";
import type { AgentConfig } from "../types";
import { handleFirestoreError, OperationType } from "../lib/firestoreErrors";

export interface SettingsContextType {
  docId: string;
  setDocId: React.Dispatch<React.SetStateAction<string>>;
  sheetId: string;
  setSheetId: React.Dispatch<React.SetStateAction<string>>;
  isSettingsLoading: boolean;
  setIsSettingsLoading: React.Dispatch<React.SetStateAction<boolean>>;
  useFallback: boolean;
  setUseFallback: React.Dispatch<React.SetStateAction<boolean>>;
  assessmentConfig: AgentConfig;
  setAssessmentConfig: React.Dispatch<React.SetStateAction<AgentConfig>>;
  writerConfig: AgentConfig;
  setWriterConfig: React.Dispatch<React.SetStateAction<AgentConfig>>;
  applicationConfig: AgentConfig;
  setApplicationConfig: React.Dispatch<React.SetStateAction<AgentConfig>>;
  saveSettings: (sId: string, dId: string, aConf?: any, wConf?: any, apConf?: any) => Promise<void>;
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

  // Helper to migrate legacy / deprecated configurations safely
  const migrateConfig = (conf: any): AgentConfig => {
    if (!conf) return {
      model: 'gemini-3.5-flash',
      fallbackModel: 'gemini-2.5-flash',
      temperature: 0.7,
      thinkingLevel: 'HIGH'
    };
    const m = conf.model;
    const f = conf.fallbackModel;
    const isDeprecatedM = !m || m === 'gemini-2.0-flash' || m === 'gemini-1.5-flash' || m === 'gemini-1.5-pro' || m === 'gemini-pro';
    const isDeprecatedF = !f || f === 'gemini-1.5-flash' || f === 'gemini-1.5-pro' || f === 'gemini-pro';
    return {
      ...conf,
      model: isDeprecatedM ? 'gemini-3.5-flash' : m,
      fallbackModel: isDeprecatedF ? 'gemini-2.5-flash' : f,
    };
  };

  // Per-Agent Tuning Configs - default to Gemini 3.5 Flash and Gemini 2.5 Flash recovery
  const [assessmentConfig, setAssessmentConfig] = useState<AgentConfig>({
    model: 'gemini-3.5-flash',
    fallbackModel: 'gemini-2.5-flash',
    temperature: 0.7,
    thinkingLevel: 'HIGH'
  });
  const [writerConfig, setWriterConfig] = useState<AgentConfig>({
    model: 'gemini-3.5-flash',
    fallbackModel: 'gemini-2.5-flash',
    temperature: 0.7,
    thinkingLevel: 'HIGH'
  });
  const [applicationConfig, setApplicationConfig] = useState<AgentConfig>({
    model: 'gemini-3.5-flash',
    fallbackModel: 'gemini-2.5-flash',
    temperature: 0.7,
    thinkingLevel: 'HIGH'
  });

  // Load cached settings
  useEffect(() => {
    async function loadSettings() {
      if (!user) {
        setIsSettingsLoading(false);
        return;
      }

      // Test connection once per user session
      try {
        await Promise.race([
          getDocFromServer(doc(db, '_health_check', 'connection')),
          new Promise((_, reject) => setTimeout(() => reject(new Error("Firebase connection test timed out")), 2000))
        ]);
        console.log("Firestore connection verified");
      } catch (e: any) {
        if (e.message.includes('permission-denied') || e.message.includes('NOT_FOUND')) {
          // Expected 404 or 403 on healthy connection to non-existent path
          console.log("Firestore connection confirmed (gatekeepers active)");
        } else {
          console.warn("Firestore might be struggling:", e.message);
        }
      }

      const localSheet = localStorage.getItem(`recruiter_sheetId_${user.uid}`);
      const localDoc = localStorage.getItem(`recruiter_docId_${user.uid}`);
      const localAssessConfig = localStorage.getItem(`recruiter_assessmentConfig_${user.uid}`);
      const localWriterConfig = localStorage.getItem(`recruiter_writerConfig_${user.uid}`);
      const localAppConfig = localStorage.getItem(`recruiter_applicationConfig_${user.uid}`);
      
      if (localSheet) setSheetId(localSheet);
      if (localDoc) setDocId(localDoc);
      if (localAssessConfig) setAssessmentConfig(migrateConfig(JSON.parse(localAssessConfig)));
      if (localWriterConfig) setWriterConfig(migrateConfig(JSON.parse(localWriterConfig)));
      if (localAppConfig) setApplicationConfig(migrateConfig(JSON.parse(localAppConfig)));

      try {
        const settingsRef = doc(db, 'user_settings', user.uid);
        let settingsSnap;
        try {
          settingsSnap = await Promise.race([
            getDoc(settingsRef),
            new Promise<any>((_, reject) => setTimeout(() => reject(new Error("Firestore settings fetch timed out")), 10000))
          ]);
        } catch (innerErr) {
          handleFirestoreError(innerErr, OperationType.GET, `user_settings/${user.uid}`);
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
            if (data.assessmentConfig) {
              const migrated = migrateConfig(data.assessmentConfig);
              setAssessmentConfig(migrated);
              localStorage.setItem(`recruiter_assessmentConfig_${user.uid}`, JSON.stringify(migrated));
            }
            if (data.writerConfig) {
              const migrated = migrateConfig(data.writerConfig);
              setWriterConfig(migrated);
              localStorage.setItem(`recruiter_writerConfig_${user.uid}`, JSON.stringify(migrated));
            }
            if (data.applicationConfig) {
              const migrated = migrateConfig(data.applicationConfig);
              setApplicationConfig(migrated);
              localStorage.setItem(`recruiter_applicationConfig_${user.uid}`, JSON.stringify(migrated));
            }
            console.log("Cached settings loaded from Firestore");
          }
        }
      } catch (err: any) {
        console.warn("Settings fetch soft-failed, falling back to local storage defaults:", err.message);
      } finally {
        setIsSettingsLoading(false);
      }
    }
    loadSettings();
  }, [user]);

  // Debounced auto-save for settings
  useEffect(() => {
    if (!user || isSettingsLoading) return;
    
    const timer = setTimeout(() => {
      saveSettings(sheetId, docId, assessmentConfig, writerConfig, applicationConfig);
    }, 2000); // Save 2 seconds after last change

    return () => clearTimeout(timer);
  }, [sheetId, docId, assessmentConfig, writerConfig, applicationConfig, user, isSettingsLoading]);

  const saveSettings = async (sId: string, dId: string, aConf?: any, wConf?: any, apConf?: any) => {
    if (!user) return;
    try {
      localStorage.setItem(`recruiter_sheetId_${user.uid}`, sId);
      localStorage.setItem(`recruiter_docId_${user.uid}`, dId);
      if (aConf) localStorage.setItem(`recruiter_assessmentConfig_${user.uid}`, JSON.stringify(aConf));
      if (wConf) localStorage.setItem(`recruiter_writerConfig_${user.uid}`, JSON.stringify(wConf));
      if (apConf) localStorage.setItem(`recruiter_applicationConfig_${user.uid}`, JSON.stringify(apConf));

      try {
        await Promise.race([
          setDoc(doc(db, 'user_settings', user.uid), {
            sheetId: sId,
            docId: dId,
            assessmentConfig: aConf || assessmentConfig,
            writerConfig: wConf || writerConfig,
            applicationConfig: apConf || applicationConfig,
            updatedAt: serverTimestamp()
          }, { merge: true }),
          new Promise((_, reject) => setTimeout(() => reject(new Error("Firestore settings save timed out")), 10000))
        ]);
      } catch (innerErr) {
        handleFirestoreError(innerErr, OperationType.WRITE, `user_settings/${user.uid}`);
      }
    } catch (err: any) {
      // Use debug instead of error for transient background sync failures
      console.debug("Silent settings sync failed:", err.message);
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
    assessmentConfig,
    setAssessmentConfig,
    writerConfig,
    setWriterConfig,
    applicationConfig,
    setApplicationConfig,
    saveSettings,
    clearSettings
  };

  return <SettingsContext.Provider value={value}>{children}</SettingsContext.Provider>;
}

export function useSettings() {
  const context = React.useContext(SettingsContext);
  if (!context) {
    throw new Error("useSettings must be used within a SettingsProvider");
  }
  return context;
}

