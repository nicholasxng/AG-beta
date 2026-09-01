/**
 * ProfileView — Right-panel view for the Profile tab.
 * Extracted from JackAndJillLayout.tsx per AGY-60.
 *
 * This is a FUNCTIONAL view (not "Coming Soon") as it is part of
 * the core onboarding flow (User Story 1).
 */
import React, { useState, useMemo, useRef, useEffect } from 'react';
import { ChevronDown, X } from 'lucide-react';
import { ProfileEditor } from '../ProfileEditor';
import { SearchBriefView } from '../SearchBriefView';
import type { Profile, SearchBrief } from '../../types';
import {
  calculateProfileReadiness,
  getProfileStrengthLabel,
  getProfileScoreBreakdown,
} from '@/shared/lib/profileScorer';

interface ProfileViewProps {
  profile: Profile;
  user: any;
  onSaveProfile: (p: Profile) => Promise<void>;
  onUpdateSearchBrief: (brief: SearchBrief) => void;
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
  onUpdateSearchBrief,
  isChatActive,
  threadId,
}: ProfileViewProps) {
  const [activeTab, setActiveTab] = useState<'summary' | 'search_brief' | 'editor'>('summary');
  const [showScoreBreakdown, setShowScoreBreakdown] = useState(false);
  const [avatarError, setAvatarError] = useState(false);
  const popoverRef = useRef<HTMLDivElement>(null);

  // Close score popover on click outside
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (popoverRef.current && !popoverRef.current.contains(event.target as Node)) {
        setShowScoreBreakdown(false);
      }
    };
    if (showScoreBreakdown) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [showScoreBreakdown]);

  // Derive score via hybrid approach: stored score takes priority if > 0, otherwise compute dynamically
  const { score, strengthLabel } = useMemo(() => {
    const computed = calculateProfileReadiness(profile);
    const effective = profile.readinessScore && profile.readinessScore > 0 ? profile.readinessScore : computed;
    return {
      score: effective,
      strengthLabel: getProfileStrengthLabel(effective),
    };
  }, [profile]);

  const scoreBreakdown = useMemo(() => getProfileScoreBreakdown(profile), [profile]);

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

  // Filter out internal extraction placeholders ('Extracted Experience', 'Analyzed from Resume')
  const rawRole = Array.isArray(profile.experience) ? profile.experience[0]?.role : undefined;
  const isValidRole = rawRole && rawRole !== 'Extracted Experience' && rawRole.trim().length > 0;
  const displayRole = isValidRole
    ? rawRole
    : profile.nextRole && profile.nextRole.trim().length > 0
      ? profile.nextRole
      : profile.searchBrief?.targetJobs?.exampleRoleTitles?.[0]?.text || 'Career Profile';

  const rawCompany = Array.isArray(profile.experience) ? profile.experience[0]?.company : undefined;
  const isValidCompany =
    rawCompany &&
    rawCompany !== 'Analyzed from Resume' &&
    rawCompany !== 'Selective' &&
    rawCompany.trim().length > 0;

  return (
    <div className="flex flex-col h-full font-['Epilogue',sans-serif]">

      {/* Top Title Rail — h-12, aligned with sidebar and chat column headers */}
      <div className="h-12 shrink-0 flex items-center justify-between px-5 border-b border-brand-outline-variant bg-brand-surface-low dark:bg-brand-surface">
        <h2 className="text-[14px] font-semibold text-brand-on-surface">Profile</h2>
      </div>

      {/* Sub-toolbar — score badge + tab switcher */}
      <div className="relative flex items-center justify-between px-5 py-2.5 border-b border-brand-outline-variant bg-brand-surface-low dark:bg-brand-surface shrink-0">
        {/* Interactive Score Badge Button */}
        <button
          type="button"
          data-testid="profile-strength-badge"
          onClick={() => setShowScoreBreakdown((prev) => !prev)}
          className="bg-brand-primary-container hover:bg-blue-100 dark:hover:bg-brand-surface-container text-brand-primary dark:text-blue-300 text-[12px] font-medium px-3 py-1.5 rounded-lg border border-blue-100 dark:border-brand-outline-variant flex items-center gap-1.5 transition-colors cursor-pointer shadow-xs"
          aria-expanded={showScoreBreakdown}
          aria-haspopup="dialog"
        >
          <span>Profile strength: {strengthLabel} ({score}/100)</span>
          <ChevronDown
            size={13}
            className={`transition-transform duration-200 ${showScoreBreakdown ? 'rotate-180' : ''}`}
          />
        </button>

        <div className="flex gap-1 bg-brand-surface-container p-1 rounded-lg shrink-0">
          <button
            onClick={() => setActiveTab('summary')}
            className={`px-3 py-1.5 text-[12px] font-medium rounded-md transition-colors ${activeTab === 'summary' ? 'bg-white dark:bg-brand-surface text-brand-on-surface shadow-sm' : 'text-gray-500 dark:text-brand-on-surface-variant hover:text-gray-700 dark:hover:text-brand-on-surface'}`}
          >
            Summary
          </button>
          <button
            onClick={() => setActiveTab('search_brief')}
            className={`px-3 py-1.5 text-[12px] font-medium rounded-md transition-colors ${activeTab === 'search_brief' ? 'bg-white dark:bg-brand-surface text-brand-on-surface shadow-sm' : 'text-gray-500 dark:text-brand-on-surface-variant hover:text-gray-700 dark:hover:text-brand-on-surface'}`}
          >
            Search Brief
          </button>
          <button
            onClick={() => setActiveTab('editor')}
            className={`px-3 py-1.5 text-[12px] font-medium rounded-md transition-colors ${activeTab === 'editor' ? 'bg-white dark:bg-brand-surface text-brand-on-surface shadow-sm' : 'text-gray-500 dark:text-brand-on-surface-variant hover:text-gray-700 dark:hover:text-brand-on-surface'}`}
          >
            Editor
          </button>
        </div>

        {/* Score breakdown popover — anchored to sub-toolbar */}
        {showScoreBreakdown && (
          <div
            ref={popoverRef}
            role="dialog"
            aria-label="Profile Strength Breakdown"
            data-testid="profile-strength-breakdown-popover"
            className="absolute right-0 top-full mt-2 w-80 sm:w-84 max-w-[calc(100%-1rem)] p-4 rounded-xl bg-white dark:bg-brand-surface border border-gray-200 dark:border-brand-outline-variant shadow-2xl z-50 animate-in fade-in zoom-in-95 duration-150"
          >
            <div className="flex items-center justify-between border-b border-gray-100 dark:border-brand-outline-variant pb-3 mb-3">
              <div>
                <h4 className="text-sm font-bold text-brand-on-surface">Strength Breakdown</h4>
                <p className="text-xs text-gray-500 dark:text-brand-on-surface-variant">
                  Track profile completeness and matching signals
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowScoreBreakdown(false)}
                className="p-1 rounded-md text-gray-400 hover:text-gray-600 dark:hover:text-brand-on-surface"
                aria-label="Close popover"
              >
                <X size={15} />
              </button>
            </div>

            <div className="space-y-3">
              {scoreBreakdown.map((item) => {
                const percentage = Math.round((item.score / item.maxScore) * 100);
                const isComplete = item.score === item.maxScore;
                return (
                  <div key={item.id} className="space-y-1">
                    <div className="flex items-center justify-between text-xs font-medium">
                      <span className="text-brand-on-surface">{item.name}</span>
                      <span
                        className={
                          isComplete
                            ? 'text-emerald-600 dark:text-emerald-400 font-semibold'
                            : 'text-gray-500 dark:text-brand-on-surface-variant'
                        }
                      >
                        {item.score}/{item.maxScore} pts
                      </span>
                    </div>
                    <div className="w-full h-1.5 bg-gray-100 dark:bg-brand-surface-container rounded-full overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all duration-300 ${
                          isComplete
                            ? 'bg-emerald-500'
                            : item.score > 0
                              ? 'bg-brand-primary'
                              : 'bg-gray-300 dark:bg-brand-outline'
                        }`}
                        style={{ width: `${percentage}%` }}
                      />
                    </div>
                    {item.tip && (
                      <p className="text-[11px] text-amber-800 dark:text-amber-300 bg-amber-50/70 dark:bg-amber-950/40 px-2 py-0.5 rounded text-left mt-0.5">
                        💡 {item.tip}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>

            <div className="mt-4 pt-3 border-t border-gray-100 dark:border-brand-outline-variant flex items-center justify-between">
              <span className="text-xs font-semibold text-brand-on-surface">
                Total: <span className="text-brand-primary">{score}/100</span>
              </span>
              <button
                type="button"
                onClick={() => {
                  setShowScoreBreakdown(false);
                  setActiveTab('editor');
                }}
                className="text-xs text-brand-primary hover:text-blue-700 font-medium underline flex items-center gap-1"
              >
                Open Editor to adjust →
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Scrollable tab content */}
      <div className="flex-1 overflow-y-auto p-8">

      {activeTab === 'summary' && (
        <>
          <div className="bg-brand-surface-lowest dark:bg-brand-surface border border-gray-200 dark:border-brand-outline-variant rounded-xl p-6 mb-10 shadow-sm relative overflow-hidden">
            <div className="flex justify-between items-start mb-8">
              <div>
                <h1 className="text-[22px] font-semibold text-brand-on-surface mb-1">
                  {profile.name || user?.displayName || 'User Profile'}
                </h1>
                <p className="text-[16px] text-gray-500 dark:text-brand-on-surface-variant">
                  {displayRole}
                </p>
              </div>
              <div className="w-16 h-16 rounded-full bg-brand-surface-highest dark:bg-brand-surface-container overflow-hidden shadow-inner flex items-center justify-center text-xl font-bold text-gray-700 dark:text-brand-on-surface shrink-0">
                {user?.photoURL && !avatarError ? (
                  <img
                    src={user.photoURL}
                    alt=""
                    onError={() => setAvatarError(true)}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  (profile.name?.trim() || user?.displayName?.trim() || 'U').charAt(0).toUpperCase()
                )}
              </div>
            </div>
            <div className="flex items-center gap-2 text-[13px] text-gray-500 dark:text-brand-on-surface-variant mt-4">
              <span>{displayLocation}</span>
              {isValidCompany && (
                <span className="inline-flex items-center gap-1.5 bg-brand-surface-container text-brand-on-surface border border-brand-outline-variant px-2.5 py-0.5 rounded-full font-medium text-xs">
                  <div className="w-1.5 h-1.5 rounded-full bg-brand-primary"></div> {rawCompany}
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
          </div>
        </>
      )}

      {activeTab === 'search_brief' && (
        <SearchBriefView
          searchBrief={profile.searchBrief}
          onUpdateSearchBrief={onUpdateSearchBrief}
          isReadOnly={isChatActive}
        />
      )}

      {activeTab === 'editor' && (
        <ProfileEditor
          profile={profile}
          onSave={onSaveProfile}
          isReadOnly={isChatActive}
          threadId={threadId}
          userId={user?.uid}
        />
      )}
      </div>
    </div>
  );
});
