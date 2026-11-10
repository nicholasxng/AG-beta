/**
 * Extracted state and network side-effects for the Onboarding workflow to decouple UI rendering from logic.
 */
import React, { useState } from 'react';
import { auth } from '../lib/auth';
import { uploadResumeToStorage } from '../lib/storage';

import { chatStore } from '../lib/ChatStore';
import { uploadResumeApi, initOnboardingThreadApi } from '../lib/apiClient';

export type Step = 'welcome' | 'intent' | 'upload' | 'loading' | 'voicemail';

interface UseOnboardingUploadOptions {
  intent: string;
  intentOptions: Array<{ id: string; label: string; icon: React.ReactNode }>;
  onComplete?: (threadId: string, profile?: any) => void;
}

export function useOnboardingUpload({ intent, intentOptions, onComplete }: UseOnboardingUploadOptions) {
  const [step, setStep] = useState<Step>('welcome');
  const [uploadResult, setUploadResult] = useState<{
    thread_id: string | null;
    profile?: any;
    extraction_warning?: string;
  } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [warning, setWarning] = useState<string | null>(null);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > 10 * 1024 * 1024) {
      setError('File is too large. Please upload a file smaller than 10MB.');
      return;
    }

    const validTypes = ['application/pdf'];
    if (!validTypes.includes(file.type) && !file.name.endsWith('.pdf')) {
      setError('Invalid file type. Please upload a PDF file.');
      return;
    }

    setStep('loading');
    setError(null);
    setWarning(null);

    try {
      // 1. Upload to Firebase Storage (AGY-67 Option A)
      const userId = auth.currentUser?.uid || 'anonymous';
      const uploaded = await uploadResumeToStorage(userId, file);

      // 2. Pass the object identity to the backend
      const intentLabel = intentOptions.find((o) => o.id === intent)?.label;
      const threadId = auth.currentUser?.uid || 'anonymous';
      const data = await uploadResumeApi(
        {
          resumeId: uploaded.resumeId,
          fileName: file.name,
          resumeStorageUrl: uploaded.downloadURL,
          mimeType: file.type,
        },
        intentLabel,
        threadId,
      );
      // Wait an extra second for smooth UX
      await new Promise((r) => setTimeout(r, 1000));

      chatStore.setState({ pendingOverrides: data.pendingOverrides || [] });
      setUploadResult(data);

      // Unreadable/scanned PDFs resolve to PENDING manual entry (FR-008/FR-009).
      // Keep the candidate on the upload step with the actionable warning so
      // they can retry or enter their details manually.
      if (data.extraction_warning) {
        setWarning(data.extraction_warning);
        setStep('upload');
        return;
      }

      setStep('voicemail');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to upload resume');
      setStep('upload'); // Go back to upload step on error
    }
  };

  const handleFinish = async () => {
    if (onComplete && uploadResult?.thread_id) {
      onComplete(uploadResult.thread_id, uploadResult.profile);
    } else if (onComplete) {
      // Fallback: user skipped upload. Initialize an empty LangGraph thread.
      try {
        setStep('loading');
        const intentLabel = intentOptions.find((o) => o.id === intent)?.label;
        const threadId = auth.currentUser?.uid || 'anonymous';
        const data = await initOnboardingThreadApi(intentLabel, threadId);
        chatStore.setState({ pendingOverrides: data.pendingOverrides || [] });
        onComplete(data.thread_id, data.profile);
      } catch (err) {
        console.error('Failed to init thread', err);
        setError(err instanceof Error ? err.message : 'Failed to initialize thread');
        setStep('upload'); // Go back to upload step to show error
      }
    }
  };

  return {
    step,
    setStep,
    error,
    warning,
    handleFileChange,
    handleFinish,
  };
}
