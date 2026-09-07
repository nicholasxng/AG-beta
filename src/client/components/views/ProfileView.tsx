/**
 * ProfileView — Right-panel view for the Profile tab.
 * Extracted from JackAndJillLayout.tsx per AGY-60.
 *
 * This is a FUNCTIONAL view (not "Coming Soon") as it is part of
 * the core onboarding flow (User Story 1).
 */
import React, { useState, useMemo, useRef, useEffect } from 'react';
import {
  Info,
  User,
  ChevronDown,
  X,
  Briefcase,
  Target,
  Building2,
  MapPin,
  DollarSign,
  Wrench,
  Sparkles,
  CheckCircle2,
  HelpCircle,
  XCircle,
  ShieldCheck,
} from 'lucide-react';
import { ProfileEditor } from '../ProfileEditor';
import type { Profile } from '../../types';
import {
  calculateProfileReadiness,
  getProfileStrengthLabel,
  getProfileScoreBreakdown,
} from '@/shared/lib/profileScorer';

interface ProfileViewProps {
  profile: Profile;
  user: any;
  onSaveProfile: (p: Profile) => Promise<void>;
  isChatActive: boolean;
  threadId?: string | null;
  initialTab?: 'summary' | 'editor';
  initialTargetSection?: { section: string; subField?: string } | null;
  onClearTargetSection?: () => void;
}

const DEFAULT_BIO_PLACEHOLDER = 'Awaiting resume ingestion to build your strategic narrative.';

export const ProfileView = React.memo(function ProfileView({
  profile,
  user,
  onSaveProfile,
  isChatActive,
  threadId,
  initialTab,
  initialTargetSection,
  onClearTargetSection,
}: ProfileViewProps) {
  const [activeTab, setActiveTab] = useState<'summary' | 'editor'>(initialTab || 'summary');

  useEffect(() => {
    if (initialTab) {
      setActiveTab(initialTab);
    }
  }, [initialTab]);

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

  const brief = profile.searchBrief;

  // Fit calibration lists
  const fitExcellent = brief?.fitCalibration?.excellent || [];
  const fitGood = brief?.fitCalibration?.good || [];
  const fitBorderline = brief?.fitCalibration?.borderline || [];
  const fitNotAFit = brief?.fitCalibration?.notAFit || [];
  const hasFitCalibration =
    fitExcellent.length > 0 || fitGood.length > 0 || fitBorderline.length > 0 || fitNotAFit.length > 0;

  return (
    <div className="h-full flex flex-col bg-white dark:bg-brand-surface overflow-hidden font-['Epilogue',sans-serif]">
      {/* Top Header Bar */}
      <header className="px-6 py-4 border-b border-brand-outline-variant bg-white dark:bg-brand-surface flex items-center justify-between gap-4 flex-wrap shrink-0 min-h-[64px] relative">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-blue-50 dark:bg-blue-950/50 text-brand-primary flex items-center justify-center font-bold shadow-2xs shrink-0">
            <User size={16} />
          </div>
          <h2 className="text-lg font-bold font-['Epilogue',sans-serif] text-brand-on-surface tracking-tight">Profile</h2>
          
          {/* Interactive Score Badge Button */}
          <button
            type="button"
            data-testid="profile-strength-badge"
            onClick={() => setShowScoreBreakdown((prev) => !prev)}
            className="bg-brand-primary-container hover:bg-blue-100 dark:hover:bg-brand-surface-container text-brand-primary dark:text-blue-300 text-[11px] font-bold px-2.5 py-0.5 rounded-full border border-blue-100 dark:border-brand-outline-variant flex items-center gap-1.5 transition-colors cursor-pointer shadow-2xs"
            aria-expanded={showScoreBreakdown}
            aria-haspopup="dialog"
          >
            <span>Profile strength: {strengthLabel} ({score}/100)</span>
            <ChevronDown
              size={12}
              className={`transition-transform duration-200 ${showScoreBreakdown ? 'rotate-180' : ''}`}
            />
          </button>
        </div>

        <div className="flex items-center gap-3">
          <div className="flex gap-1 bg-brand-surface-container p-1 rounded-lg shrink-0">
            <button
              onClick={() => setActiveTab('summary')}
              className={`px-3.5 py-1.5 text-xs font-semibold rounded-md transition-colors ${activeTab === 'summary' ? 'bg-white dark:bg-brand-surface text-brand-on-surface shadow-2xs' : 'text-gray-500 dark:text-brand-on-surface-variant hover:text-gray-700 dark:hover:text-brand-on-surface'}`}
            >
              Summary
            </button>
            <button
              onClick={() => setActiveTab('editor')}
              className={`px-3.5 py-1.5 text-xs font-semibold rounded-md transition-colors ${activeTab === 'editor' ? 'bg-white dark:bg-brand-surface text-brand-on-surface shadow-2xs' : 'text-gray-500 dark:text-brand-on-surface-variant hover:text-gray-700 dark:hover:text-brand-on-surface'}`}
            >
              Editor
            </button>
          </div>
        </div>

        {/* Score breakdown popover */}
        {showScoreBreakdown && (
          <div
            ref={popoverRef}
            role="dialog"
            aria-label="Profile Strength Breakdown"
            data-testid="profile-strength-breakdown-popover"
            className="absolute left-6 top-full mt-2 w-80 sm:w-84 max-w-[calc(100%-1rem)] p-4 rounded-xl bg-white dark:bg-brand-surface border border-gray-200 dark:border-brand-outline-variant shadow-2xl z-50 animate-in fade-in zoom-in-95 duration-150"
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
      </header>

      {/* Scrollable Page Canvas */}
      <div className="flex-1 overflow-y-auto p-8">
        {activeTab === 'summary' && (
          <div className="space-y-8">
          {/* 1. Header Identity Card */}
          <div className="bg-brand-surface-lowest dark:bg-brand-surface border border-gray-200 dark:border-brand-outline-variant rounded-xl p-6 shadow-xs relative overflow-hidden">
            <div className="flex justify-between items-start mb-6">
              <div>
                <h1 className="text-[22px] font-semibold text-brand-on-surface mb-1">
                  {profile.name || user?.displayName || 'User Profile'}
                </h1>
                <p className="text-[16px] text-gray-600 dark:text-brand-on-surface-variant font-medium">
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
            <div className="flex items-center gap-2 text-[13px] text-gray-500 dark:text-brand-on-surface-variant flex-wrap">
              <span className="inline-flex items-center gap-1">
                <MapPin size={13} className="text-brand-outline shrink-0" />
                {displayLocation}
              </span>
              {isValidCompany && (
                <span className="inline-flex items-center gap-1.5 bg-brand-surface-container text-brand-on-surface border border-brand-outline-variant px-2.5 py-0.5 rounded-full font-medium text-xs">
                  <div className="w-1.5 h-1.5 rounded-full bg-brand-primary"></div> {rawCompany}
                </span>
              )}
            </div>
          </div>

          {/* 2. Executive Bio & Search Brief Overview */}
          <section className="bg-brand-surface-lowest dark:bg-brand-surface border border-gray-200 dark:border-brand-outline-variant rounded-xl p-6 shadow-xs">
            <div className="flex items-center gap-2 mb-3">
              <ShieldCheck size={16} className="text-brand-primary shrink-0" />
              <h3 className="text-[15px] font-semibold text-brand-on-surface">Executive Narrative</h3>
            </div>
            <p
              data-testid="profile-bio-text"
              className="text-[14px] text-brand-on-surface-variant leading-relaxed whitespace-pre-wrap"
            >
              {bioText}
            </p>
          </section>

          {/* 3. Target Roles & Seniority */}
          {(brief?.targetJobs?.narrative?.text ||
            (brief?.targetJobs?.exampleRoleTitles && brief.targetJobs.exampleRoleTitles.length > 0) ||
            brief?.targetJobs?.levelFloor?.value) && (
            <section className="bg-brand-surface-lowest dark:bg-brand-surface border border-gray-200 dark:border-brand-outline-variant rounded-xl p-6 shadow-xs">
              <div className="flex items-center gap-2 mb-3">
                <Target size={16} className="text-brand-primary shrink-0" />
                <h3 className="text-[15px] font-semibold text-brand-on-surface">Target Roles & Seniority</h3>
              </div>
              {brief?.targetJobs?.narrative?.text && (
                <p className="text-[14px] text-brand-on-surface-variant leading-relaxed mb-4 whitespace-pre-wrap">
                  {brief.targetJobs.narrative.text}
                </p>
              )}
              <div className="flex flex-wrap items-center gap-2">
                {brief?.targetJobs?.exampleRoleTitles?.map((r) => (
                  <span
                    key={r.text}
                    className="px-3 py-1 bg-brand-primary-container text-blue-700 dark:text-blue-300 font-medium rounded-lg text-[13px] border border-blue-100 dark:border-brand-outline-variant"
                  >
                    {r.text}
                  </span>
                ))}
                {brief?.targetJobs?.levelFloor?.value && (
                  <span className="px-3 py-1 bg-brand-surface-container text-brand-on-surface rounded-lg text-[13px] font-semibold border border-brand-outline-variant">
                    Level Floor: {brief.targetJobs.levelFloor.value}
                  </span>
                )}
              </div>
            </section>
          )}

          {/* 4. Target Sectors & Companies */}
          {(brief?.targetSectors?.narrative?.text ||
            brief?.targetCompanies?.narrative?.text ||
            (brief?.targetCompanies?.wouldLike && brief.targetCompanies.wouldLike.length > 0) ||
            (brief?.targetSectors?.ideal && brief.targetSectors.ideal.length > 0)) && (
            <section className="bg-brand-surface-lowest dark:bg-brand-surface border border-gray-200 dark:border-brand-outline-variant rounded-xl p-6 shadow-xs space-y-4">
              <div className="flex items-center gap-2 mb-1">
                <Building2 size={16} className="text-brand-primary shrink-0" />
                <h3 className="text-[15px] font-semibold text-brand-on-surface">Target Sectors & Companies</h3>
              </div>

              {/* Sectors */}
              {brief?.targetSectors?.narrative?.text && (
                <div>
                  <h4 className="text-[13px] font-semibold text-brand-on-surface uppercase tracking-wider text-gray-500 dark:text-brand-outline mb-1.5">
                    Sectors
                  </h4>
                  <p className="text-[14px] text-brand-on-surface-variant leading-relaxed mb-2.5 whitespace-pre-wrap">
                    {brief.targetSectors.narrative.text}
                  </p>
                  {brief?.targetSectors?.ideal && brief.targetSectors.ideal.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {brief.targetSectors.ideal.map((s) => (
                        <span
                          key={s.text}
                          className="px-2.5 py-0.5 bg-brand-surface-container text-brand-on-surface rounded-md text-[12px]"
                        >
                          {s.text}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* Companies */}
              {brief?.targetCompanies?.narrative?.text && (
                <div className="pt-2 border-t border-gray-100 dark:border-brand-outline-variant">
                  <h4 className="text-[13px] font-semibold text-brand-on-surface uppercase tracking-wider text-gray-500 dark:text-brand-outline mb-1.5">
                    Target Companies
                  </h4>
                  <p className="text-[14px] text-brand-on-surface-variant leading-relaxed mb-2.5 whitespace-pre-wrap">
                    {brief.targetCompanies.narrative.text}
                  </p>
                  {brief?.targetCompanies?.wouldLike && brief.targetCompanies.wouldLike.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {brief.targetCompanies.wouldLike.map((c) => (
                        <span
                          key={c.text}
                          className="px-2.5 py-0.5 bg-brand-primary-container text-blue-700 dark:text-blue-300 font-medium rounded-md text-[12px] border border-blue-100 dark:border-brand-outline-variant"
                        >
                          {c.text}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </section>
          )}

          {/* 5. Location Preferences */}
          {brief?.location?.narrative?.text && (
            <section className="bg-brand-surface-lowest dark:bg-brand-surface border border-gray-200 dark:border-brand-outline-variant rounded-xl p-6 shadow-xs">
              <div className="flex items-center gap-2 mb-3">
                <MapPin size={16} className="text-brand-primary shrink-0" />
                <h3 className="text-[15px] font-semibold text-brand-on-surface">Location & Work Style</h3>
              </div>
              <p className="text-[14px] text-brand-on-surface-variant leading-relaxed whitespace-pre-wrap mb-3">
                {brief.location.narrative.text}
              </p>
              {brief?.location?.mustHave && brief.location.mustHave.length > 0 && (
                <div className="flex flex-wrap gap-2">
                  {brief.location.mustHave.map((l) => (
                    <span
                      key={l.text}
                      className="px-2.5 py-1 bg-brand-surface-container text-brand-on-surface rounded-md text-[12px] font-medium"
                    >
                      {l.text}
                    </span>
                  ))}
                </div>
              )}
            </section>
          )}

          {/* 6. Compensation Calibration */}
          {(brief?.compensation?.narrative?.text || brief?.compensation?.minimum?.value) && (
            <section className="bg-brand-surface-lowest dark:bg-brand-surface border border-gray-200 dark:border-brand-outline-variant rounded-xl p-6 shadow-xs">
              <div className="flex items-center gap-2 mb-3">
                <DollarSign size={16} className="text-brand-primary shrink-0" />
                <h3 className="text-[15px] font-semibold text-brand-on-surface">Compensation Calibration</h3>
              </div>
              {brief?.compensation?.narrative?.text && (
                <p className="text-[14px] text-brand-on-surface-variant leading-relaxed mb-3 whitespace-pre-wrap">
                  {brief.compensation.narrative.text}
                </p>
              )}
              {brief?.compensation?.minimum?.value && (
                <div className="inline-flex items-center gap-2 px-3 py-1.5 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 rounded-lg text-[13px] font-semibold">
                  <span>Minimum Target: {brief.compensation.minimum.value}</span>
                </div>
              )}
            </section>
          )}

          {/* 7. Technical Leadership & Skills Toolkit */}
          <section className="bg-brand-surface-lowest dark:bg-brand-surface border border-gray-200 dark:border-brand-outline-variant rounded-xl p-6 shadow-xs">
            <div className="flex items-center gap-2 mb-3">
              <Wrench size={16} className="text-brand-primary shrink-0" />
              <h3 className="text-[15px] font-semibold text-brand-on-surface">
                Technical Leadership & Program Toolkit
              </h3>
            </div>
            {brief?.skillsAndTools?.narrative?.text && (
              <p className="text-[14px] text-brand-on-surface-variant leading-relaxed mb-4 whitespace-pre-wrap">
                {brief.skillsAndTools.narrative.text}
              </p>
            )}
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

          {/* 8. Fit & Culture Calibration Matrix */}
          {hasFitCalibration && (
            <section className="bg-brand-surface-lowest dark:bg-brand-surface border border-gray-200 dark:border-brand-outline-variant rounded-xl p-6 shadow-xs space-y-4">
              <div className="flex items-center gap-2 mb-1">
                <Sparkles size={16} className="text-brand-primary shrink-0" />
                <h3 className="text-[15px] font-semibold text-brand-on-surface">Fit & Culture Calibration</h3>
              </div>

              {/* Excellent */}
              {fitExcellent.length > 0 && (
                <div className="p-3.5 rounded-lg bg-emerald-50/60 dark:bg-emerald-950/20 border border-emerald-200/80 dark:border-emerald-800/60">
                  <div className="flex items-center gap-1.5 text-emerald-800 dark:text-emerald-300 font-semibold text-[13px] mb-2">
                    <CheckCircle2 size={14} className="text-emerald-600 dark:text-emerald-400" />
                    <span>Excellent Match</span>
                  </div>
                  <ul className="space-y-1.5 text-[13px] text-emerald-900/90 dark:text-emerald-200 leading-relaxed">
                    {fitExcellent.map((item, idx) => (
                      <li key={idx} className="flex items-start gap-2">
                        <span className="text-emerald-500 mt-1">•</span>
                        <span>{item.text}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {/* Good */}
              {fitGood.length > 0 && (
                <div className="p-3.5 rounded-lg bg-blue-50/60 dark:bg-blue-950/20 border border-blue-200/80 dark:border-blue-800/60">
                  <div className="flex items-center gap-1.5 text-blue-800 dark:text-blue-300 font-semibold text-[13px] mb-2">
                    <CheckCircle2 size={14} className="text-blue-600 dark:text-blue-400" />
                    <span>Good Match</span>
                  </div>
                  <ul className="space-y-1.5 text-[13px] text-blue-900/90 dark:text-blue-200 leading-relaxed">
                    {fitGood.map((item, idx) => (
                      <li key={idx} className="flex items-start gap-2">
                        <span className="text-blue-500 mt-1">•</span>
                        <span>{item.text}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {/* Borderline */}
              {fitBorderline.length > 0 && (
                <div className="p-3.5 rounded-lg bg-amber-50/60 dark:bg-amber-950/20 border border-amber-200/80 dark:border-amber-800/60">
                  <div className="flex items-center gap-1.5 text-amber-800 dark:text-amber-300 font-semibold text-[13px] mb-2">
                    <HelpCircle size={14} className="text-amber-600 dark:text-amber-400" />
                    <span>Borderline / Trade-offs</span>
                  </div>
                  <ul className="space-y-1.5 text-[13px] text-amber-900/90 dark:text-amber-200 leading-relaxed">
                    {fitBorderline.map((item, idx) => (
                      <li key={idx} className="flex items-start gap-2">
                        <span className="text-amber-500 mt-1">•</span>
                        <span>{item.text}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {/* Not a Fit */}
              {fitNotAFit.length > 0 && (
                <div className="p-3.5 rounded-lg bg-rose-50/60 dark:bg-rose-950/20 border border-rose-200/80 dark:border-rose-800/60">
                  <div className="flex items-center gap-1.5 text-rose-800 dark:text-rose-300 font-semibold text-[13px] mb-2">
                    <XCircle size={14} className="text-rose-600 dark:text-rose-400" />
                    <span>Not a Fit (Hard Stop)</span>
                  </div>
                  <ul className="space-y-1.5 text-[13px] text-rose-900/90 dark:text-rose-200 leading-relaxed">
                    {fitNotAFit.map((item, idx) => (
                      <li key={idx} className="flex items-start gap-2">
                        <span className="text-rose-500 mt-1">•</span>
                        <span>{item.text}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </section>
          )}
        </div>
      )}

      {activeTab === 'editor' && (
        <ProfileEditor
          profile={profile}
          onSave={onSaveProfile}
          isReadOnly={isChatActive}
          threadId={threadId}
          userId={user?.uid}
          initialTargetSection={initialTargetSection}
          onClearTargetSection={onClearTargetSection}
        />
      )}
      </div>
    </div>
  );
});
