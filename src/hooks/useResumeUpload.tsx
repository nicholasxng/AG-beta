import React from "react";
import { useState, useRef } from 'react';
import { replaceResumeApi } from '../lib/apiClient';
import { uploadResumeToStorage } from '../lib/storage';

interface UseResumeUploadOptions {
  threadId?: string | null;
  userId?: string;
  onSave: (profile: any) => Promise<void>;
  setJsonText: (text: string) => void;
  setError: (error: string | null) => void;
}

export function useResumeUpload({ threadId, userId, onSave, setJsonText, setError }: UseResumeUploadOptions) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isUploading, setIsUploading] = useState(false);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!threadId || !userId) {
      setError("Cannot upload resume: Missing thread ID or user context.");
      return;
    }

    try {
      setIsUploading(true);
      setError(null);

      const MAX_FILE_SIZE = 5 * 1024 * 1024;
      if (file.size > MAX_FILE_SIZE) {
        throw new Error("File is too large. Please select a file under 5MB.");
      }

      // 1. Upload to Firebase Storage
      const downloadURL = await uploadResumeToStorage(userId, file);

      // 2. Call our backend endpoint to extract and perform Smart Merge
      const data = await replaceResumeApi(threadId, downloadURL, file.type);

      if (data.profile) {
        setJsonText(JSON.stringify(data.profile, null, 2));
        await onSave(data.profile);
      }

      if (data.messages && data.messages.length > 0) {
        const { chatStore } = await import('../lib/ChatStore');
        data.messages.forEach((msg: any) => {
          chatStore.setState((prev) => ({
            messages: [
              ...prev.messages,
              {
                id: Date.now().toString() + Math.random(),
                text: msg.content,
                sender: msg.role === 'assistant' ? 'coach' : 'user',
                timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
              }
            ]
          }));
        });
      }
    } catch (err: any) {
      setError(`Failed to upload resume: ${err.message}`);
    } finally {
      setIsUploading(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
    }
  };

  return { fileInputRef, isUploading, handleFileChange };
}
