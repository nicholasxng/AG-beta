/**
 * ProfileView — Right-panel view for the Profile tab.
 * Extracted from JackAndJillLayout.tsx per AGY-60.
 *
 * This is a FUNCTIONAL view (not "Coming Soon") as it is part of
 * the core onboarding flow (User Story 1).
 */
import React, { useState, useMemo } from 'react';
import { Info, Briefcase } from 'lucide-react';
import { ProfileEditor } from '../ProfileEditor';
import type { Profile } from '../../types';
import { calculateProfileReadiness, getProfileStrengthLabel } from '@/shared/lib/profileScorer';

interface ProfileViewProps {
  profile: Profile;
  user: any;
  onSaveProfile: (p: Profile) => Promise<void>;
  isChatActive: boolean;
  threadId?: string | null;
}

const DEFAULT_BIO_PLACEHOLDER = 'Awaiting resume ingestion to build your strategic narrative.';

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

  // Derive score via hybrid approach: stored score takes priority if > 0, otherwise compute dynamically
  const { score, strengthLabel } = useMemo(() => {
    const computed = calculateProfileReadiness(profile);
    const effective = profile.readinessScore && profile.readinessScore > 0 ? profile.readinessScore : computed;
    return {
      score: effective,
      strengthLabel: getProfileStrengthLabel(effective),
    };
  }, [profile]);

  // Bio fallback cascade: extractedSummary (if valid) -> searchBrief overview -> placeholder
  const bioText = useMemo(() => {
    if (
      typeof profile.extractedSummary === 'string' &&
      profile.extractedSummary.trim().length > 0 &&
      profile.extractedSummary.trim() !== DEFAULT_BIO_PLACEHOLDER
    ) {
      return profile.extractedSummary;
    }
    if (typeof profile.searchBrief?.overview?.text === 'string' && profile.searchBrief.overview.text.trim().length > 0) {
      return profile.searchBrief.overview.text;
    }
    return 'Your summary will appear here after onboarding.';
  }, [profile.extractedSummary, profile.searchBrief?.overview?.text]);

  // Dynamic location mapping with safe array indexing
  const displayLocation = useMemo(() => {
    const mustHaves = profile.searchBrief?.location?.mustHave || [];
    if (mustHaves.length > 0) {
      return mustHaves.slice(0, 2).map((s) => s.text).join(' • ');
    }
    const wouldLikes = profile.searchBrief?.location?.wouldLike || [];
    if (wouldLikes.length > 0) {
      return wouldLikes.slice(0, 2).map((s) => s.text).join(' • ');
    }
    return profile.searchBrief?.location?.narrative?.text || 'Location Flexible';
  }, [profile.searchBrief?.location]);

  const currentCompany = Array.isArray(profile.experience) ? profile.experience[0]?.company : undefined;
  const currentRole = Array.isArray(profile.experience) ? profile.experience[0]?.role : undefined;

  return (
    <div className="p-8 font-['Epilogue',sans-serif]">
      <div className="flex items-center justify-between mb-8">
        <div className="flex items-center gap-2">
          <h2 className="text-xl font-semibold text-brand-on-surface">Profile</h2>
          <Info size={16} className="text-brand-outline" />
        </div>
        <div className="flex items-center gap-4">
          <div
            data-testid="profile-strength-badge"
            className="bg-brand-primary-container text-brand-primary dark:text-blue-300 text-[13px] font-medium px-3 py-1.5 rounded-lg border border-blue-100 dark:border-brand-outline-variant"
          >
            Profile strength: {strengthLabel} ({score}/100)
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
          <div className="bg-brand-surface-lowest dark:bg-brand-surface border border-gray-200 dark:border-brand-outline-variant rounded-xl p-6 mb-10 shadow-sm relative overflow-hidden">
            <div className="flex justify-between items-start mb-8">
              <div>
                <h1 className="text-[22px] font-semibold text-brand-on-surface mb-1">
                  {profile.name || user?.displayName || 'User Profile'}
                </h1>
                <p className="text-[16px] text-gray-500 dark:text-brand-on-surface-variant">
                  {currentRole || profile.nextRole || 'Career Profile'}
                </p>
              </div>
              <div className="w-16 h-16 rounded-full bg-brand-surface-highest dark:bg-brand-surface-container overflow-hidden shadow-inner flex items-center justify-center text-xl font-bold text-gray-700 dark:text-brand-on-surface">
                {user?.photoURL ? (
                  <img src={user.photoURL} alt="Avatar" className="w-full h-full object-cover" />
                ) : (
                  (profile.name?.trim() || user?.displayName?.trim() || 'U').charAt(0).toUpperCase()
                )}
              </div>
            </div>
            <div className="flex items-center gap-2 text-[13px] text-gray-500 dark:text-brand-on-surface-variant mt-4">
              <span>{displayLocation}</span>
              {currentCompany && (
                <span className="inline-flex items-center gap-1.5 bg-brand-surface-container text-brand-on-surface border border-brand-outline-variant px-2.5 py-0.5 rounded-full font-medium text-xs">
                  <div className="w-1.5 h-1.5 rounded-full bg-brand-primary"></div> {currentCompany}
                </span>
              )}
            </div>
          </div>

          <div className="space-y-10">
            <section>
              <h3 className="text-[15px] font-semibold text-brand-on-surface mb-4">Bio</h3>
              <p
                data-testid="profile-bio-text"
                className="text-[14px] text-brand-on-surface-variant leading-relaxed whitespace-pre-wrap"
              >
                {bioText}
              </p>
            </section>

            <section>
              <h3 className="text-[15px] font-semibold text-brand-on-surface mb-4">Skills</h3>
              <div className="flex flex-wrap gap-2">
                {profile.skills && profile.skills.length > 0 ? (
                  profile.skills.map((skill) => (
                    <span
                      key={skill}
                      className="px-3 py-1 bg-brand-surface-container text-gray-700 dark:text-brand-on-surface rounded-full text-[13px]"
                    >
                      {skill}
                    </span>
                  ))
                ) : (
                  <span className="text-xs text-gray-400 dark:text-brand-outline">No skills listed yet.</span>
                )}
              </div>
            </section>

            <section>
              <div className="flex justify-between items-center mb-4">
                <h3 className="text-[15px] font-semibold text-brand-on-surface">
                  Where {profile.name || user?.displayName || 'you have'} worked
                </h3>
              </div>

              {Array.isArray(profile.experience) && profile.experience.length > 0 ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {profile.experience.map((exp, idx) => (
                    <div
                      key={exp.id || idx}
                      className="p-4 rounded-xl border border-gray-200 dark:border-brand-outline-variant bg-brand-surface-lowest dark:bg-brand-surface flex items-start gap-3.5 shadow-xs"
                    >
                      <div className="w-10 h-10 rounded-lg bg-brand-primary-container text-brand-primary flex items-center justify-center shrink-0 font-bold text-sm">
                        {(exp.company || 'C').charAt(0).toUpperCase()}
                      </div>
                      <div className="min-w-0 flex-1">
                        <h4 className="text-sm font-semibold text-brand-on-surface truncate">{exp.role || 'Role'}</h4>
                        <p className="text-xs text-gray-500 dark:text-brand-on-surface-variant truncate">
                          {exp.company || 'Company'}
                        </p>
                        <p className="text-[11px] text-gray-400 dark:text-brand-outline mt-1">{exp.period || 'Past'}</p>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="p-6 rounded-xl border border-dashed border-gray-200 dark:border-brand-outline-variant text-center text-xs text-gray-500 dark:text-brand-on-surface-variant flex flex-col items-center justify-center gap-2">
                  <Briefcase size={24} className="text-gray-400 dark:text-brand-outline" />
                  <span>No experience records found. Upload a resume or add experiences in the editor.</span>
                </div>
              )}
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
