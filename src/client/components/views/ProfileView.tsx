/**
 * ProfileView — Right-panel view for the Profile tab.
 * Extracted from JackAndJillLayout.tsx per AGY-60.
 *
 * This is a FUNCTIONAL view (not "Coming Soon") as it is part of
 * the core onboarding flow (User Story 1).
 */
import React, { useState } from 'react';
import { Info, FileText } from 'lucide-react';
import { ProfileEditor } from '../ProfileEditor';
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
    <div className="p-8">
      <div className="flex items-center justify-between mb-8">
        <div className="flex items-center gap-2">
          <h2 className="text-xl font-semibold text-brand-on-surface">Profile</h2>
          <Info size={16} className="text-brand-outline" />
        </div>
        <div className="flex items-center gap-4">
          <div className="bg-brand-primary-container text-blue-700 dark:text-brand-primary text-[13px] font-medium px-3 py-1.5 rounded border border-blue-100 dark:border-brand-outline-variant">
            Profile strength: {profile.readinessScore > 70 ? 'Strong' : 'Building'} ({profile.readinessScore}/100)
          </div>
          <div className="flex gap-1 bg-brand-surface-container p-1 rounded-lg">
            <button
              onClick={() => setActiveTab('summary')}
              className={`px-4 py-1.5 text-[13px] font-medium rounded-md transition-colors ${activeTab === 'summary' ? 'bg-white dark:bg-brand-surface text-brand-on-surface shadow-sm' : 'text-gray-500 dark:text-brand-on-surface-variant hover:text-gray-700 dark:hover:text-brand-on-surface'}`}
            >
              Summary
            </button>
            <button
              onClick={() => setActiveTab('editor')}
              className={`px-4 py-1.5 text-[13px] font-medium rounded-md transition-colors ${activeTab === 'editor' ? 'bg-white dark:bg-brand-surface text-brand-on-surface shadow-sm' : 'text-gray-500 dark:text-brand-on-surface-variant hover:text-gray-700 dark:hover:text-brand-on-surface'}`}
            >
              Editor
            </button>
          </div>
        </div>
      </div>

      {activeTab === 'summary' ? (
        <>
          <div className="bg-brand-surface-lowest border border-gray-200 dark:border-brand-outline-variant rounded-xl p-6 mb-10 shadow-sm relative overflow-hidden">
            <div className="flex justify-between items-start mb-12">
              <div>
                <h1 className="text-[22px] font-semibold text-brand-on-surface mb-1">
                  {profile.name || user?.displayName || 'User Profile'}
                </h1>
                <p className="text-[16px] text-gray-500 dark:text-brand-on-surface-variant">{profile.experience?.[0]?.role || 'Unknown Role'}</p>
              </div>
              <div className="w-16 h-16 rounded-full bg-brand-surface-highest overflow-hidden shadow-inner flex items-center justify-center text-xl font-bold text-gray-500 dark:text-brand-on-surface-variant">
                {user?.photoURL ? (
                  <img src={user.photoURL} alt="Avatar" className="w-full h-full object-cover" />
                ) : (
                  (profile.name || user?.displayName || 'U').charAt(0).toUpperCase()
                )}
              </div>
            </div>
            <div className="flex items-center gap-2 text-[13px] text-gray-500 dark:text-brand-on-surface-variant mt-8">
              <span>San Francisco Bay Area</span>
              <span className="inline-flex items-center gap-1.5 bg-orange-50 dark:bg-brand-surface-container text-orange-700 dark:text-orange-300 border border-orange-100 dark:border-brand-outline-variant px-2 py-0.5 rounded-full font-medium">
                <div className="w-1.5 h-1.5 rounded-full bg-orange-400"></div>{' '}
                {profile.experience?.[0]?.company || 'Selective'}
              </span>
            </div>
          </div>

          <div className="space-y-10">
            <section>
              <h3 className="text-[15px] font-semibold text-brand-on-surface mb-4">Bio</h3>
              <p className="text-[14px] text-brand-on-surface-variant leading-relaxed whitespace-pre-wrap">
                {profile.extractedSummary || 'Your summary will appear here after onboarding.'}
              </p>
            </section>

            <section>
              <h3 className="text-[15px] font-semibold text-brand-on-surface mb-4">Skills</h3>
              <div className="flex flex-wrap gap-2">
                {profile.skills &&
                  profile.skills.map((skill) => (
                    <span key={skill} className="px-3 py-1 bg-brand-surface-container text-gray-700 dark:text-brand-on-surface rounded-full text-[13px]">
                      {skill}
                    </span>
                  ))}
              </div>
            </section>

            <section>
              <div className="flex justify-between items-center mb-4">
                <h3 className="text-[15px] font-semibold text-brand-on-surface">
                  Where {profile.name || user?.displayName || 'you have'} worked
                </h3>
                <button className="text-[13px] text-gray-500 dark:text-brand-on-surface-variant hover:text-brand-on-surface underline decoration-gray-300 dark:decoration-brand-outline-variant underline-offset-4">
                  See all experiences
                </button>
              </div>
              <div className="flex gap-4 overflow-x-auto pb-2">
                {[1, 2, 3, 4, 5, 6].map((i) => (
                  <div
                    key={i}
                    className="w-16 h-16 rounded-xl border border-brand-outline-variant bg-brand-surface-lowest flex items-center justify-center shrink-0"
                  >
                    {/* Mock company logos */}
                    {i === 3 && <div className="text-black dark:text-brand-on-surface font-bold text-xl">A</div>}
                    {i !== 3 && <FileText size={24} className="text-gray-300 dark:text-brand-on-surface-variant" />}
                  </div>
                ))}
              </div>
            </section>
          </div>
        </>
      ) : (
        <ProfileEditor
          profile={profile}
          onSave={onSaveProfile}
          isReadOnly={isChatActive}
          threadId={threadId}
          userId={user?.uid}
        />
      )}
    </div>
  );
});
