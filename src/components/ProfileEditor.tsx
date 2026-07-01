import React, { useState } from 'react';
import { Profile, SearchBrief } from '../types';
import { SearchBriefMatrix } from './SearchBriefMatrix';
import { Info, Save, AlertCircle } from 'lucide-react';

interface ProfileEditorProps {
  profile: Profile;
  onSave: (updatedProfile: Profile) => Promise<void>;
  isReadOnly?: boolean;
}

export function ProfileEditor({ profile, onSave, isReadOnly = false }: ProfileEditorProps) {
  const [jsonText, setJsonText] = useState(JSON.stringify(profile, null, 2));
  const [error, setError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  const handleJsonChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    setJsonText(e.target.value);
    setError(null);
  };

  const handleSave = async () => {
    try {
      setIsSaving(true);
      setError(null);
      const parsed = JSON.parse(jsonText);
      await onSave(parsed);
    } catch (err: any) {
      if (err.name === 'ZodError') {
        setError(`Validation Error: ${err.errors.map((e: any) => e.message).join(', ')}`);
      } else {
        setError(`Failed to save: ${err.message}`);
      }
    } finally {
      setIsSaving(false);
    }
  };

  const handleSearchBriefUpdate = async (updatedSearchBrief: SearchBrief) => {
    try {
      setIsSaving(true);
      setError(null);
      const currentProfile = JSON.parse(jsonText);
      const newProfile = { ...currentProfile, searchBrief: updatedSearchBrief };
      setJsonText(JSON.stringify(newProfile, null, 2));
      await onSave(newProfile);
    } catch (err: any) {
      setError(`Cannot update search brief: ${err.message}`);
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="w-full max-w-6xl mx-auto font-['Epilogue',sans-serif] text-[#1d1b1a]">
      {/* Job Aid Banner */}
      <div className="bg-blue-50 border border-blue-200 rounded-lg p-4 flex items-start gap-3 mb-6">
        <Info className="text-blue-600 shrink-0 mt-0.5" size={20} />
        <div>
          <h4 className="text-sm font-semibold text-blue-900 mb-1">Safe Editing Practices</h4>
          <p className="text-sm text-blue-800">
            You can manually edit your raw profile data here. Be sure to maintain valid JSON syntax.
            Changes saved here will immediately update your profile and be used by the Account Partner in future sessions.
          </p>
        </div>
      </div>

      {isReadOnly && (
        <div className="bg-amber-50 border border-amber-200 rounded-lg p-4 flex items-start gap-3 mb-6">
          <AlertCircle className="text-amber-600 shrink-0 mt-0.5" size={20} />
          <div>
            <h4 className="text-sm font-semibold text-amber-900 mb-1">Editor Locked</h4>
            <p className="text-sm text-amber-800">
              The editor is currently locked because an active chat session is running. Please wait for the chat to conclude or pause before making manual edits.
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
        />
      </div>

      {/* JSON Raw Editor Section */}
      <div className="bg-white border border-gray-200 rounded-xl overflow-hidden shadow-sm">
        <div className="bg-gray-50 border-b border-gray-200 p-4 flex items-center justify-between">
          <h3 className="text-[15px] font-semibold text-gray-900">Raw JSON Profile Data</h3>
          <button 
            onClick={handleSave}
            disabled={isReadOnly || !!error || isSaving}
            className="flex items-center gap-2 bg-black hover:bg-gray-800 text-white px-4 py-2 rounded-md text-sm font-medium transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <Save size={16} /> {isSaving ? 'Saving...' : 'Save Changes'}
          </button>
        </div>
        
        {error && (
          <div className="bg-red-50 text-red-600 p-3 text-sm font-medium border-b border-red-100">
            {error}
          </div>
        )}

        <textarea
          value={jsonText}
          onChange={handleJsonChange}
          disabled={isReadOnly}
          className="w-full h-[500px] p-4 font-mono text-[13px] text-gray-800 focus:outline-none focus:ring-2 focus:ring-inset focus:ring-blue-500 bg-gray-50 disabled:bg-gray-100"
          spellCheck={false}
        />
      </div>
    </div>
  );
}
