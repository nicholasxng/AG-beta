import React, { useState } from 'react';
import { Info } from 'lucide-react';
import { ProfileEditor } from '../ProfileEditor';
import { ProfileCanvas } from '../ProfileCanvas';
import type { Profile } from '../../types';

interface ProfileViewProps {
  profile: Profile;
  user: any;
  onSaveProfile: (p: Profile) => Promise<void>;
  isChatActive: boolean;
  threadId?: string | null;
}

// ⚡ Bolt: Memoize ProfileView to prevent unnecessary re-renders when parent state (like activeView or sidebar actions) changes.
// We also ensure onSaveProfile passed down from AppShell is stable.
export const ProfileView = React.memo(function ProfileView({
  profile,
  user,
  onSaveProfile,
  isChatActive,
  threadId,
}: ProfileViewProps) {
  const [activeTab, setActiveTab] = useState<'summary' | 'editor'>('summary');

  return (
    <div className="p-8 font-['Epilogue',sans-serif]">
      <div className="flex items-center justify-between mb-8">
        <div className="flex items-center gap-2">
          <h2 className="text-xl font-semibold text-brand-on-surface">Profile</h2>
          <Info size={16} className="text-brand-outline" />
        </div>
        <div className="flex items-center gap-4">
          <div className="bg-brand-primary-container text-brand-on-primary-container text-[13px] font-medium px-3 py-1.5 rounded-lg border border-brand-outline-variant">
            Profile strength: {profile.readinessScore > 70 ? 'Strong' : 'Building'} ({profile.readinessScore || 85}/100)
          </div>
          <div className="flex gap-1 bg-brand-surface-container p-1 rounded-lg border border-brand-outline-variant">
            <button
              onClick={() => setActiveTab('summary')}
              className={`px-4 py-1.5 text-[13px] font-medium rounded-md transition-colors ${activeTab === 'summary' ? 'bg-brand-surface-lowest text-brand-on-surface shadow-sm' : 'text-brand-on-surface-variant hover:text-brand-on-surface'}`}
            >
              Summary
            </button>
            <button
              onClick={() => setActiveTab('editor')}
              className={`px-4 py-1.5 text-[13px] font-medium rounded-md transition-colors ${activeTab === 'editor' ? 'bg-brand-surface-lowest text-brand-on-surface shadow-sm' : 'text-brand-on-surface-variant hover:text-brand-on-surface'}`}
            >
              Editor
            </button>
          </div>
        </div>
      </div>

      {activeTab === 'summary' ? (
        <ProfileCanvas profile={profile} />
      ) : (
        <ProfileEditor
          profile={profile}
          onSave={onSaveProfile}
          isReadOnly={isChatActive}
          threadId={threadId || user?.uid}
          userId={user?.uid}
        />
      )}
    </div>
  );
});

