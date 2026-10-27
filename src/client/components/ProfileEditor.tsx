import React, { useState, useRef, useEffect, useCallback } from 'react';
import { Profile, SearchBrief, ProfileZodSchema } from '../types';
import { SearchBriefMatrix } from './SearchBriefMatrix';
import { Info, Save, AlertCircle, UploadCloud, Loader2, RotateCcw } from 'lucide-react';
import { useResumeUpload } from '../hooks/useResumeUpload';

interface ProfileEditorProps {
  profile: Profile;
  onSave: (updatedProfile: Profile) => Promise<void>;
  isReadOnly?: boolean;
  threadId?: string | null;
  userId?: string;
  initialTargetSection?: { section: string; subField?: string } | null;
  onClearTargetSection?: () => void;
}

export function ProfileEditor({
  profile,
  onSave,
  isReadOnly = false,
  threadId,
  userId,
  initialTargetSection,
  onClearTargetSection,
}: ProfileEditorProps) {
  const [jsonText, setJsonText] = useState(JSON.stringify(profile, null, 2));
  const [isDirty, setIsDirty] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  // Sync jsonText when incoming profile changes, BUT only if user is not actively editing
  const prevProfileRef = useRef(profile);
  useEffect(() => {
    if (!isDirty && prevProfileRef.current !== profile) {
      setJsonText(JSON.stringify(profile, null, 2));
    }
    prevProfileRef.current = profile;
  }, [profile, isDirty]);

  // 🪨 Chisel: Extracted complex resume upload side-effects into useResumeUpload custom hook.
  const { fileInputRef, isUploading, handleFileChange } = useResumeUpload({
    threadId,
    userId,
    onSave,
    setJsonText: (newText: string) => {
      setJsonText(newText);
      setIsDirty(false);
    },
    setError,
    onMessagesReceived: async (messages) => {
      const { chatStore } = await import('../lib/ChatStore');
      messages.forEach((msg: any) => {
        chatStore.setState((prev) => ({
          messages: [
            ...prev.messages,
            {
              id: Date.now().toString() + Math.random(),
              text: msg.content,
              sender: msg.role === 'assistant' ? 'coach' : 'user',
              timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
            },
          ],
        }));
      });
    },
  });

  const handleJsonChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    setJsonText(e.target.value);
    setIsDirty(true);
    setError(null);
  };

  const handleReset = () => {
    setJsonText(JSON.stringify(profile, null, 2));
    setIsDirty(false);
    setError(null);
  };

  const handleSave = async () => {
    try {
      setIsSaving(true);
      setError(null);
      const parsed = JSON.parse(jsonText);
      const validated = ProfileZodSchema.safeParse(parsed);
      if (!validated.success) {
        const errMessages = validated.error.issues.map((e: any) => e.message).join(', ');
        setError(`Validation Error: ${errMessages}`);
        return;
      }
      await onSave(validated.data as Profile);
      setIsDirty(false);
    } catch (err: any) {
      setError(`Failed to save: ${err.message}`);
    } finally {
      setIsSaving(false);
    }
  };

  // Safe search brief update: merges into current dirty JSON if valid, or falls back to profile prop
  const handleSearchBriefUpdate = useCallback(
    async (updatedSearchBrief: SearchBrief) => {
      try {
        setIsSaving(true);
        setError(null);
        let baseProfile = profile;
        if (isDirty) {
          try {
            const parsed = JSON.parse(jsonText);
            if (parsed && typeof parsed === 'object') {
              baseProfile = parsed as Profile;
            }
          } catch {
            // Invalid in-progress JSON syntax, safely use latest valid profile prop
          }
        }
        const newProfile = { ...baseProfile, searchBrief: updatedSearchBrief };
        setJsonText(JSON.stringify(newProfile, null, 2));
        await onSave(newProfile);
      } catch (err: any) {
        setError(`Cannot update search brief: ${err.message}`);
      } finally {
        setIsSaving(false);
      }
    },
    [profile, onSave, isDirty],
  );

  return (
    <div className="w-full max-w-6xl mx-auto font-['Epilogue',sans-serif] text-brand-on-surface">
      {/* Job Aid Banner */}
      <div className="bg-brand-primary-container border border-blue-200 dark:border-brand-outline-variant rounded-xl p-4 flex items-start gap-3 mb-6">
        <Info className="text-brand-primary shrink-0 mt-0.5" size={20} />
        <div>
          <h4 className="text-sm font-semibold text-brand-on-primary-container mb-1">Safe Editing Practices</h4>
          <p className="text-sm text-brand-on-primary-container/80 leading-relaxed">
            You can manually edit your raw profile data here. Be sure to maintain valid JSON syntax. Changes saved here
            will immediately update your profile and be used by the Account Partner in future sessions.
          </p>
        </div>
      </div>

      {isReadOnly && (
        <div className="bg-amber-50 dark:bg-brand-surface-container border border-amber-200 dark:border-brand-outline-variant rounded-xl p-4 flex items-start gap-3 mb-6">
          <AlertCircle className="text-amber-600 dark:text-amber-300 shrink-0 mt-0.5" size={20} />
          <div>
            <h4 className="text-sm font-semibold text-amber-900 dark:text-amber-200 mb-1">Editor Locked</h4>
            <p className="text-sm text-amber-800 dark:text-amber-200">
              The editor is currently locked because an active chat session is running. Please wait for the chat to
              conclude or pause before making manual edits.
            </p>
          </div>
        </div>
      )}

      {/* Search Brief Section */}
      <div className="mb-8">
        <SearchBriefMatrix
          searchBrief={profile.searchBrief}
          onUpdateSearchBrief={handleSearchBriefUpdate}
          isReadOnly={isReadOnly}
          initialTargetSection={initialTargetSection}
          onClearTargetSection={onClearTargetSection}
        />
      </div>

      {/* JSON Raw Editor Section */}
      <div className="bg-brand-surface-lowest dark:bg-brand-surface border border-gray-200 dark:border-brand-outline-variant rounded-xl overflow-hidden shadow-xs">
        <div className="bg-gray-50 dark:bg-brand-surface-low border-b border-gray-200 dark:border-brand-outline-variant p-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <h3 className="text-[15px] font-semibold text-brand-on-surface">Raw JSON Profile Data</h3>
            {isDirty && (
              <span className="text-xs px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 dark:bg-amber-950/50 dark:text-amber-300 font-medium">
                Unsaved changes
              </span>
            )}
          </div>
          <div className="flex items-center gap-3">
            {isDirty && (
              <button
                type="button"
                onClick={handleReset}
                disabled={isReadOnly || isSaving}
                className="flex items-center gap-1.5 text-xs text-gray-500 hover:text-gray-800 dark:text-brand-on-surface-variant dark:hover:text-brand-on-surface font-medium px-2 py-1 transition-colors"
              >
                <RotateCcw size={13} /> Reset
              </button>
            )}
            <input
              type="file"
              accept=".pdf,application/pdf"
              ref={fileInputRef}
              onChange={handleFileChange}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={isReadOnly || isUploading}
              className="flex items-center gap-2 bg-white dark:bg-brand-surface-lowest border border-gray-300 dark:border-brand-outline-variant hover:bg-gray-50 dark:hover:bg-brand-surface-low text-gray-700 dark:text-brand-on-surface px-3.5 py-1.5 rounded-lg text-xs font-medium transition-colors disabled:opacity-50 disabled:cursor-not-allowed shadow-xs"
            >
              {isUploading ? <Loader2 size={14} className="animate-spin" /> : <UploadCloud size={14} />}
              {isUploading ? 'Uploading...' : 'Upload New Resume'}
            </button>
            <button
              type="button"
              onClick={handleSave}
              disabled={isReadOnly || !!error || isSaving}
              className="flex items-center gap-2 bg-brand-primary hover:bg-blue-700 text-white px-3.5 py-1.5 rounded-lg text-xs font-medium transition-colors disabled:opacity-50 disabled:cursor-not-allowed shadow-xs"
            >
              <Save size={14} /> {isSaving ? 'Saving...' : 'Save Changes'}
            </button>
          </div>
        </div>

        {error && (
          <div className="bg-red-50 dark:bg-brand-error-container text-brand-error p-3 text-xs font-medium border-b border-red-100 dark:border-brand-outline-variant">
            {error}
          </div>
        )}

        <textarea
          data-testid="profile-json-editor"
          value={jsonText}
          onChange={handleJsonChange}
          disabled={isReadOnly}
          className="w-full h-[500px] p-4 font-mono text-[13px] text-gray-800 dark:text-brand-on-surface focus:outline-none focus:ring-2 focus:ring-inset focus:ring-brand-primary bg-gray-50 dark:bg-brand-surface-low disabled:bg-gray-100 dark:disabled:bg-brand-surface-container"
          spellCheck={false}
        />
      </div>
    </div>
  );
}
