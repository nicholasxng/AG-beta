import React, { useState, useRef, useEffect } from 'react';
import { Profile, SearchBrief, ProfileZodSchema } from '../types';
import { SearchBriefMatrix } from './SearchBriefMatrix';
import { Info, Save, AlertCircle, UploadCloud, Loader2, Plus, X, ChevronDown, ChevronRight, Code } from 'lucide-react';
import { useResumeUpload } from '../hooks/useResumeUpload';

interface ProfileEditorProps {
  profile: Profile;
  onSave: (updatedProfile: Profile) => Promise<void>;
  isReadOnly?: boolean;
  threadId?: string | null;
  userId?: string;
}

const resolveSummary = (p: Profile) => {
  if (p.extractedSummary && p.extractedSummary !== 'Awaiting resume ingestion to build your strategic narrative.') {
    return p.extractedSummary;
  }
  if (Array.isArray(p.experience) && p.experience[0]?.aiNote) {
    return p.experience[0].aiNote;
  }
  const exp = p.experience as unknown;
  if (typeof exp === 'string' && exp.trim()) {
    return exp;
  }
  return p.extractedSummary || '';
};

export function ProfileEditor({ profile, onSave, isReadOnly = false, threadId, userId }: ProfileEditorProps) {
  // Visual Form Draft State
  const [draftName, setDraftName] = useState(profile.name || '');
  const [draftRole, setDraftRole] = useState(profile.nextRole || '');
  const [draftSummary, setDraftSummary] = useState(resolveSummary(profile));
  const [draftSkills, setDraftSkills] = useState<string[]>(profile.skills || []);
  const [newSkillInput, setNewSkillInput] = useState('');

  // Raw JSON & Dirty Tracking State
  const [jsonText, setJsonText] = useState(JSON.stringify(profile, null, 2));
  const [isDirty, setIsDirty] = useState(false);
  const [isRawJsonOpen, setIsRawJsonOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  // ⚡ Guarded Reactive Sync: Only sync incoming profile prop when user has NO active uncommitted draft edits
  useEffect(() => {
    if (!isDirty) {
      setDraftName(profile.name || '');
      setDraftRole(profile.nextRole || '');
      setDraftSummary(resolveSummary(profile));
      setDraftSkills(profile.skills || []);
      setJsonText(JSON.stringify(profile, null, 2));
    }
  }, [profile, isDirty]);

  // Keep jsonText in sync with visual fields when visual fields change
  const syncVisualToJson = (updated: Partial<Profile>) => {
    try {
      const current = JSON.parse(jsonText);
      const merged = { ...current, ...updated };
      setJsonText(JSON.stringify(merged, null, 2));
    } catch {
      // If raw JSON was currently invalid, merge against latest visual form draft
      const merged = {
        ...profile,
        name: draftName,
        nextRole: draftRole,
        extractedSummary: draftSummary,
        skills: draftSkills,
        ...updated,
      };
      setJsonText(JSON.stringify(merged, null, 2));
    }
  };

  // 🪨 Resume Upload Hook: Resets isDirty = false after successful upload so incoming profile populates drafts
  const { fileInputRef, isUploading, handleFileChange } = useResumeUpload({
    threadId,
    userId,
    onSave: async (newProfile) => {
      setIsDirty(false);
      await onSave(newProfile);
    },
    setJsonText,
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

  const handleFieldChange = (field: 'name' | 'nextRole' | 'extractedSummary', value: string) => {
    setIsDirty(true);
    setError(null);
    if (field === 'name') setDraftName(value);
    if (field === 'nextRole') setDraftRole(value);
    if (field === 'extractedSummary') setDraftSummary(value);
    syncVisualToJson({ [field]: value });
  };

  const handleAddSkill = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const trimmed = newSkillInput.trim();
    if (!trimmed || draftSkills.includes(trimmed)) {
      setNewSkillInput('');
      return;
    }
    const updated = [...draftSkills, trimmed];
    setDraftSkills(updated);
    setNewSkillInput('');
    setIsDirty(true);
    setError(null);
    syncVisualToJson({ skills: updated });
  };

  const handleRemoveSkill = (skillToRemove: string) => {
    const updated = draftSkills.filter((s) => s !== skillToRemove);
    setDraftSkills(updated);
    setIsDirty(true);
    setError(null);
    syncVisualToJson({ skills: updated });
  };

  const handleJsonChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    const val = e.target.value;
    setJsonText(val);
    setIsDirty(true);
    setError(null);

    // If valid JSON, optimistically sync visual draft fields
    try {
      const parsed = JSON.parse(val);
      if (parsed.name !== undefined) setDraftName(parsed.name);
      if (parsed.nextRole !== undefined) setDraftRole(parsed.nextRole);
      if (parsed.extractedSummary !== undefined) setDraftSummary(parsed.extractedSummary);
      if (Array.isArray(parsed.skills)) setDraftSkills(parsed.skills);
    } catch {
      // User is mid-keystroke in raw JSON; ignore parse error until save
    }
  };

  const handleSave = async () => {
    try {
      setIsSaving(true);
      setError(null);

      let payload: any;
      if (isRawJsonOpen) {
        // If developer mode is open, validate raw JSON
        payload = JSON.parse(jsonText);
      } else {
        // Build payload directly from visual form drafts
        payload = {
          ...profile,
          name: draftName,
          nextRole: draftRole,
          extractedSummary: draftSummary,
          skills: draftSkills,
        };
      }

      const validated = ProfileZodSchema.safeParse(payload);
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

  // ⚡ Decoupled Search Brief update: Operates directly from canonical profile prop without JSON.parse dependencies
  const handleSearchBriefUpdate = React.useCallback(
    async (updatedSearchBrief: SearchBrief) => {
      try {
        setIsSaving(true);
        setError(null);
        const newProfile: Profile = { ...profile, searchBrief: updatedSearchBrief };
        await onSave(newProfile);
      } catch (err: any) {
        setError(`Cannot update search brief: ${err.message}`);
      } finally {
        setIsSaving(false);
      }
    },
    [profile, onSave],
  );

  return (
    <div className="w-full max-w-6xl mx-auto font-['Epilogue',sans-serif] text-brand-on-surface">
      {/* Top Header Actions */}
      <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
        <div className="flex items-center gap-3">
          <input
            type="file"
            accept=".pdf,.doc,.docx"
            ref={fileInputRef}
            onChange={handleFileChange}
            className="hidden"
          />
          <button
            onClick={() => fileInputRef.current?.click()}
            disabled={isReadOnly || isUploading}
            className="flex items-center gap-2 bg-brand-surface-lowest border border-brand-outline-variant hover:bg-brand-surface-container text-brand-on-surface px-4 py-2 rounded-lg text-xs font-semibold transition-colors disabled:opacity-50 disabled:cursor-not-allowed shadow-sm"
          >
            {isUploading ? <Loader2 size={15} className="animate-spin text-brand-primary" /> : <UploadCloud size={15} />}
            {isUploading ? 'Uploading Resume...' : 'Upload New Resume'}
          </button>
        </div>

        <button
          onClick={handleSave}
          disabled={isReadOnly || !!error || isSaving}
          className="flex items-center gap-2 bg-brand-primary hover:bg-brand-primary/90 text-brand-on-primary px-5 py-2 rounded-lg text-xs font-semibold transition-colors disabled:opacity-50 disabled:cursor-not-allowed shadow-sm"
        >
          <Save size={15} /> {isSaving ? 'Saving Changes...' : 'Save Changes'}
        </button>
      </div>

      {isReadOnly && (
        <div className="bg-brand-surface-container border border-brand-outline-variant rounded-xl p-4 flex items-start gap-3 mb-6">
          <AlertCircle className="text-brand-on-surface-variant shrink-0 mt-0.5" size={18} />
          <div>
            <h4 className="text-xs font-bold text-brand-on-surface uppercase tracking-wider mb-1">Editor Locked</h4>
            <p className="text-xs text-brand-on-surface-variant">
              The editor is currently locked because an active chat turn is streaming. Please wait for the turn to finish.
            </p>
          </div>
        </div>
      )}

      {error && (
        <div className="bg-brand-error-container text-brand-on-error-container p-3.5 rounded-xl text-xs font-medium border border-brand-outline-variant mb-6 flex items-center gap-2">
          <AlertCircle size={16} className="text-brand-error shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* 1. Visual Form Controls Section */}
      <div className="bg-brand-surface-lowest border border-brand-outline-variant rounded-2xl p-6 shadow-sm mb-8 space-y-6">
        <h3 className="text-sm font-bold tracking-wider uppercase text-brand-on-surface-variant">Core Profile Information</h3>
        
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div>
            <label className="block text-xs font-semibold text-brand-on-surface mb-2">Candidate Full Name</label>
            <input
              type="text"
              value={draftName}
              onChange={(e) => handleFieldChange('name', e.target.value)}
              disabled={isReadOnly}
              placeholder="e.g. Jane Doe"
              className="w-full px-3.5 py-2 text-xs bg-brand-surface-container/40 dark:bg-brand-surface border border-brand-outline-variant rounded-xl text-brand-on-surface focus:outline-none focus:border-brand-primary"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-brand-on-surface mb-2">Target Next Role</label>
            <input
              type="text"
              value={draftRole}
              onChange={(e) => handleFieldChange('nextRole', e.target.value)}
              disabled={isReadOnly}
              placeholder="e.g. Staff Fullstack Engineer"
              className="w-full px-3.5 py-2 text-xs bg-brand-surface-container/40 dark:bg-brand-surface border border-brand-outline-variant rounded-xl text-brand-on-surface focus:outline-none focus:border-brand-primary"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold text-brand-on-surface mb-2">Professional Summary & Bio</label>
          <textarea
            value={draftSummary}
            onChange={(e) => handleFieldChange('extractedSummary', e.target.value)}
            disabled={isReadOnly}
            rows={4}
            placeholder="Key career highlights, experience overview, and areas of expertise..."
            className="w-full p-3.5 text-xs bg-brand-surface-container/40 dark:bg-brand-surface border border-brand-outline-variant rounded-xl text-brand-on-surface focus:outline-none focus:border-brand-primary leading-relaxed"
          />
        </div>

        {/* Skills Tag Manager */}
        <div>
          <label className="block text-xs font-semibold text-brand-on-surface mb-2">Core Skills & Technologies</label>
          <div className="flex flex-wrap gap-2 mb-3">
            {draftSkills.map((skill) => (
              <span
                key={skill}
                className="inline-flex items-center gap-1.5 px-3 py-1 bg-brand-primary-container text-brand-on-primary-container text-xs font-semibold rounded-lg border border-brand-outline-variant"
              >
                {skill}
                {!isReadOnly && (
                  <button
                    type="button"
                    onClick={() => handleRemoveSkill(skill)}
                    className="hover:text-brand-error focus:outline-none"
                    title={`Remove ${skill}`}
                  >
                    <X size={13} />
                  </button>
                )}
              </span>
            ))}
          </div>

          {!isReadOnly && (
            <div className="flex items-center gap-2 max-w-sm">
              <input
                type="text"
                value={newSkillInput}
                onChange={(e) => setNewSkillInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleAddSkill();
                  }
                }}
                placeholder="Add a skill (e.g. TypeScript, GraphQL)..."
                className="flex-1 px-3 py-1.5 text-xs bg-brand-surface-container/40 dark:bg-brand-surface border border-brand-outline-variant rounded-lg text-brand-on-surface focus:outline-none focus:border-brand-primary"
              />
              <button
                type="button"
                data-testid="add-skill-button"
                onClick={handleAddSkill}
                className="px-3 py-1.5 bg-brand-surface-container hover:bg-brand-surface-high text-brand-on-surface border border-brand-outline-variant rounded-lg text-xs font-medium flex items-center gap-1 transition-colors"
              >
                <Plus size={13} /> Add Skill
              </button>
            </div>
          )}
        </div>
      </div>

      {/* 2. Interactive Search Brief Section */}
      <div className="mb-8">
        <SearchBriefMatrix
          searchBrief={profile.searchBrief}
          onUpdateSearchBrief={handleSearchBriefUpdate}
          isReadOnly={isReadOnly}
        />
      </div>

      {/* 3. Collapsible Developer Mode / Raw JSON Data */}
      <div className="bg-brand-surface-lowest border border-brand-outline-variant rounded-2xl overflow-hidden shadow-sm">
        <button
          type="button"
          onClick={() => setIsRawJsonOpen((prev) => !prev)}
          className="w-full bg-brand-surface-container/30 hover:bg-brand-surface-container/60 p-4 flex items-center justify-between transition-colors border-b border-brand-outline-variant text-left"
        >
          <div className="flex items-center gap-2">
            <Code size={16} className="text-brand-outline" />
            <span className="text-xs font-bold uppercase tracking-wider text-brand-on-surface">Developer Mode / Raw JSON Data</span>
          </div>
          {isRawJsonOpen ? <ChevronDown size={16} className="text-brand-outline" /> : <ChevronRight size={16} />}
        </button>

        {isRawJsonOpen && (
          <div className="p-4 bg-brand-surface-lowest">
            <div className="bg-brand-primary-container/40 border border-brand-outline-variant rounded-xl p-3 flex items-start gap-2.5 mb-3">
              <Info className="text-brand-primary shrink-0 mt-0.5" size={16} />
              <p className="text-xs text-brand-on-primary-container">
                Advanced editor: edits made directly in this JSON will synchronize with the form controls upon saving.
              </p>
            </div>

            <textarea
              data-testid="profile-json-editor"
              value={jsonText}
              onChange={handleJsonChange}
              disabled={isReadOnly}
              className="w-full h-80 p-3.5 font-mono text-xs text-brand-on-surface focus:outline-none focus:ring-1 focus:ring-brand-primary bg-brand-surface-container/20 border border-brand-outline-variant rounded-xl disabled:bg-brand-surface-container/50"
              spellCheck={false}
            />
          </div>
        )}
      </div>
    </div>
  );
}

