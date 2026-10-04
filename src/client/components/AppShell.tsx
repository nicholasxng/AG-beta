/**
 * AppShell — Main application layout shell.
 * Renamed from JackAndJillLayout.tsx per AGY-60.
 *
 * This file now serves purely as a composition layer:
 * - Sidebar navigation (using extracted NavItem, RecentJobItem)
 * - Center chat column
 * - Right context panel (routing to extracted view components)
 * - Drag-to-resize panel handle (via usePanelResize hook)
 *
 * All inline subcomponents and view definitions have been extracted
 * into feature-grouped files per AGY-59 and AGY-60.
 */
import React, { useState, useEffect, useRef, useContext, useCallback, useMemo } from 'react';
import { usePanelResize } from '../hooks/usePanelResize';
import {
  Inbox,
  User,
  Users,
  Briefcase,
  FileText,
  ChevronDown,
  Search,
  Plus,
  Mic,
  Phone,
  Info,
  MoreHorizontal,
  Layout,
  ChevronRight,
  CheckCircle2,
  ChevronLeft,
  LogOut,
  Sparkles,
} from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import { useOnboarding } from '../hooks/useOnboarding';
import { WorkflowStateContext } from '../hooks/useAgentWorkflow';
import { OnboardingModal } from './OnboardingModal';
import { LoginScreen } from './LoginScreen';
import { LoadingAnimation } from './LoadingAnimation';
import { AnimatePresence } from 'framer-motion';

// AGY-59: Extracted subcomponents
import { NavItem } from './sidebar/NavItem';
import { ChatInterface } from './ChatInterface';

// AGY-60: Extracted views
import { InboxView } from './views/InboxView';
import { ProfileView } from './views/ProfileView';
import { JobsView } from './views/JobsView';
import { DocumentsView } from './views/DocumentsView';
import { PartnerView } from './views/PartnerView';
import { MarketIntelView } from './views/MarketIntelView';

import { Profile, Message, JobContextPayload, TrackedJobApplication } from '../types';
import { INITIAL_PROFILE, MOCK_USER_ID } from '../mockData';
import { syncLangGraphProfileApi } from '../lib/apiClient';
import { saveUserProfile } from '../lib/firestore';
import { chatStore } from '../lib/ChatStore';
import { useProfileSync } from '../hooks/useProfileSync';
import { useProfileReset } from '../hooks/useProfileReset';

// AGY-60: Renamed 'coaching' → 'partner' in ViewState; AGY-215: Added 'intel'
type ViewState = 'inbox' | 'profile' | 'jobs' | 'documents' | 'partner' | 'intel';

export interface DiscussableJobInput {
  identityHash: string;
  title: string;
  company: string;
  location?: TrackedJobApplication['location'] | string;
  publishedSalary?: { raw?: string };
  targetSalary?: string;
  salaryBand?: string;
  scoringDetails?: TrackedJobApplication['scoringDetails'];
  compositeScore?: number;
  keyRequirements?: string[];
  keyRationales?: string[];
  backgroundFit?: TrackedJobApplication['backgroundFit'];
  descriptionSnippet?: string;
  descriptionText?: string;
  description?: string;
}

export default function AppShell() {
  const { user, isAuthLoading, handleLogin, handleLogout } = useAuth();
  const workflowState = useContext(WorkflowStateContext);
  const { workflowThreadId, setWorkflowThreadId } = workflowState || {};

  const [profile, setProfile] = useState<Profile>(INITIAL_PROFILE);
  const targetCompanies = useMemo(() => {
    const wouldLike = profile?.searchBrief?.targetCompanies?.wouldLike?.map((s) => s.text) || [];
    const similarTo = profile?.searchBrief?.targetCompanies?.similarTo?.map((s) => s.text) || [];
    return Array.from(new Set([...wouldLike, ...similarTo].filter(Boolean)));
  }, [profile?.searchBrief?.targetCompanies]);
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState<boolean>(() => {
    try {
      const stored = localStorage?.getItem?.('atlas_sidebar_collapsed');
      if (stored !== null) return stored === 'true';
    } catch {
      // Safe in restricted environments
    }
    // Auto-collapse on mobile viewports (< 768px)
    if (typeof window !== 'undefined' && window.innerWidth < 768) {
      return true;
    }
    return false;
  });

  useEffect(() => {
    const handleResize = () => {
      if (window.innerWidth < 768) {
        setIsSidebarCollapsed(true);
      }
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  const toggleSidebar = useCallback(() => {
    setIsSidebarCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage?.setItem?.('atlas_sidebar_collapsed', String(next));
      } catch {
        // Safe in restricted environments
      }
      return next;
    });
  }, []);

  const handleSaveProfile = useCallback(
    async (newProfile: Profile) => {
      try {
        if (user?.uid && user.uid !== MOCK_USER_ID) {
          await saveUserProfile(user.uid, newProfile);
        }
        if (workflowThreadId) {
          await syncLangGraphProfileApi(workflowThreadId, newProfile);
        }
        setProfile(newProfile);
      } catch (err: any) {
        console.error('Error saving profile:', err);
        throw err;
      }
    },
    [user?.uid, workflowThreadId],
  );

  const handleRestoreSession = useCallback(
    (threadId: string, restoredProfile: Profile | null, messages?: any[]) => {
      if (messages && messages.length > 0) {
        chatStore.setState({ messages, hasAutoGreeted: true });
      }
      if (setWorkflowThreadId) setWorkflowThreadId(threadId);
      if (restoredProfile) {
        setProfile((prev) => ({
          ...prev,
          ...restoredProfile,
        }));
      }
    },
    [setWorkflowThreadId],
  );

  const [isResetting, setIsResetting] = useState(false);

  const { showOnboarding, setShowOnboarding, isChecking, fetchedProfile, clearFetchedProfile } = useOnboarding(
    user,
    workflowThreadId || null,
    handleRestoreSession,
  );

  // Delegate LangGraph profile-sync + history fetch to the dedicated hook.
  const { isHistoryLoading } = useProfileSync({
    user,
    fetchedProfile,
    profile,
    setProfile,
    workflowThreadId: workflowThreadId || null,
    setWorkflowThreadId,
    isResetting,
  });

  // Extract the large reset function into a custom hook
  const { handleResetProfile } = useProfileReset({
    user,
    handleLogout,
    setProfile,
    workflowState: workflowState as any,
    clearFetchedProfile,
    setIsResetting,
  });

  const [activeView, setActiveView] = useState<ViewState>('jobs');
  const [isRightPanelMaximized, setIsRightPanelMaximized] = useState(false);
  const [profileInitialTab, setProfileInitialTab] = useState<'summary' | 'editor'>('summary');
  const [profileTargetSection, setProfileTargetSection] = useState<{ section: string; subField?: string } | null>(null);
  const handleClearTargetSection = useCallback(() => {
    setProfileTargetSection(null);
  }, []);
  // AGY-61: Panel drag state isolated into usePanelResize to prevent monolith re-renders
  const { panelWidth: rightPanelWidth, handleDragStart } = usePanelResize(550, 400, 900);

  const handleToggleRightPanelMaximize = useCallback(() => setIsRightPanelMaximized((prev) => !prev), []);

  const handleOpenSearchBrief = useCallback((target?: { section?: string; subField?: string }) => {
    setActiveView('profile');
    setProfileInitialTab('editor');
    if (target?.section) {
      setProfileTargetSection({
        section: target.section,
        subField: target.subField || 'wouldLike',
      });
    } else {
      setProfileTargetSection(null);
    }
    setIsRightPanelMaximized(false);
  }, []);

  const handleDiscussWithAtlas = useCallback((job: DiscussableJobInput) => {
    // 1. Synchronously un-maximize view to dock focus mode (<100ms UI dock)
    setActiveView('jobs');
    setIsRightPanelMaximized(false);

    // 2. Build structured jobContext payload with real data provenance
    const compositeScore = job.scoringDetails?.compositeScore ?? job.compositeScore ?? undefined;
    const matchSuffix = compositeScore !== undefined ? ` (${compositeScore}% Artemis match)` : '';
    const promptText = `Let's discuss the ${job.title} role at ${job.company}${matchSuffix}. How can I best position my experience and prepare for this role?`;
    const messageId = `m-user-${Date.now()}`;

    // Format human-readable location from either string or TrackedJobApplication.location object
    let locationStr: string | undefined = undefined;
    if (typeof job.location === 'string') {
      locationStr = job.location;
    } else if (job.location && typeof job.location === 'object') {
      const parts = [job.location.city, job.location.state, job.location.country].filter(Boolean);
      const locBase = parts.join(', ');
      if (job.location.isRemote) {
        locationStr = locBase ? `${locBase} (Remote)` : 'Remote';
      } else if (job.location.arrangement) {
        locationStr = locBase ? `${locBase} (${job.location.arrangement})` : job.location.arrangement;
      } else {
        locationStr = locBase || undefined;
      }
    }

    // Extract rationales from scoringDetails.dimensions if explicit keyRationales absent
    const rationalesFromDimensions = job.scoringDetails?.dimensions
      ? Object.values(job.scoringDetails.dimensions)
          .map((d: any) => d?.rationale)
          .filter(Boolean)
      : undefined;

    const jobContext: JobContextPayload = {
      identityHash: job.identityHash,
      title: job.title,
      company: job.company,
      location: locationStr,
      salaryBand: job.publishedSalary?.raw || job.salaryBand || job.targetSalary || undefined,
      compositeScore,
      keyRequirements: job.keyRequirements || undefined,
      keyRationales: job.keyRationales || (rationalesFromDimensions?.length ? rationalesFromDimensions : undefined),
      backgroundFit: job.scoringDetails?.backgroundFit ?? job.backgroundFit,
      descriptionSnippet: job.descriptionSnippet || job.descriptionText?.slice(0, 300) || (typeof job.description === 'string' ? job.description.slice(0, 300) : undefined),
      jev: job.scoringDetails?.jev ? {
        defensibility: job.scoringDetails.jev.defensibility,
        gapType: job.scoringDetails.jev.gapType,
        atsKeywordVulnerability: job.scoringDetails.jev.atsKeywordVulnerability,
        competencyDepth: job.scoringDetails.jev.competencyDepth,
      } : undefined,
    };

    const userMessage: Message = {
      id: messageId,
      sender: 'user',
      text: promptText,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      jobContext,
    };

    // 3. Synchronously prime chat store with message, pendingHandoff trigger, and isStreaming=true
    chatStore.setState((prev) => ({
      messages: [...prev.messages, userMessage],
      pendingHandoff: { text: promptText, jobContext },
      isStreaming: true, // Flag streaming immediately to guarantee no premature unfinished-turn triggers
    }));
  }, []);

  const handleDiscussMarketIntelWithAtlas = useCallback((topicOrPrompt: string) => {
    setIsRightPanelMaximized(false);
    const messageId = `m-user-${Date.now()}`;
    const userMessage: Message = {
      id: messageId,
      sender: 'user',
      text: topicOrPrompt,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    };
    chatStore.setState((prev) => ({
      messages: [...prev.messages, userMessage],
      pendingHandoff: { text: topicOrPrompt },
      isStreaming: true,
    }));
  }, []);

  const handleOnboardingComplete = (threadId: string, userProfile?: any) => {
    if (setWorkflowThreadId) setWorkflowThreadId(threadId);
    if (userProfile && setProfile) {
      setProfile((prev: any) => {
        const newProfile = {
          ...prev,
          name: userProfile.name || prev.name,
          extractedSummary: typeof userProfile.experience === 'string' ? userProfile.experience : (userProfile.intangibles || prev.extractedSummary),
          skills: userProfile.skills && userProfile.skills.length > 0 ? userProfile.skills : prev.skills,
          experience: Array.isArray(userProfile.experience) && userProfile.experience.length > 0 
            ? userProfile.experience 
            : [
                {
                  id: '1',
                  role: userProfile.nextRole || 'Extracted Experience',
                  company: 'Analyzed from Resume',
                  period: 'Past - Present',
                  aiNote: userProfile.intangibles || 'Successfully analyzed by Agent.',
                  active: true,
                  completed: true,
                },
              ],
          readinessScore: 85,
        };
        // Persist to Firestore so hot reloads don't drop the user back to the start screen
        handleSaveProfile(newProfile).catch(err => console.error("Failed to persist onboarding profile", err));
        return newProfile;
      });

      // Clear the chat store so ChatInterface's useEffect triggers the true AI greeting
      chatStore.setState({ messages: [] });
    }
    setShowOnboarding(false);
  };

  const handleProfileUpdate = useCallback((updatedProfile: any) => {
    setProfile((prev) => ({
      ...prev,
      ...updatedProfile,
    }));
  }, []);

  const handleViewJobs = useCallback(() => setActiveView('jobs'), []);

  // ⚡ Bolt: Stable reference for navigation to prevent NavItem re-renders
  const handleNavClick = useCallback((view: string) => {
    setActiveView(view as ViewState);
    if (view === 'profile') {
      setProfileInitialTab('summary');
      setProfileTargetSection(null);
    }
    if (view !== 'jobs' && view !== 'intel') {
      setIsRightPanelMaximized(false);
    }
  }, []);

  // AGY-61: Drag resize logic moved to usePanelResize hook

  if (!user) {
    return <LoginScreen handleLogin={handleLogin} isAuthLoading={isAuthLoading} />;
  }

  if (isChecking && !showOnboarding) {
    return (
      <div className="flex h-screen w-full bg-brand-surface items-center justify-center flex-col gap-4">
        <LoadingAnimation size="lg" />
        <p className="text-gray-500 dark:text-brand-on-surface-variant text-sm font-medium">Checking profile status...</p>
      </div>
    );
  }

  return (
    <div className="flex h-screen w-full bg-brand-surface text-[#111111] dark:text-brand-on-surface font-sans antialiased relative">
      {/* Onboarding Overlay */}
      <AnimatePresence>
        {showOnboarding && (
          <OnboardingModal onClose={() => setShowOnboarding(false)} onComplete={handleOnboardingComplete} />
        )}
      </AnimatePresence>

      {/* 1. LEFT COLUMN: Sidebar (Width ~260px or 64px when collapsed) */}
      <aside
        className={`${
          isSidebarCollapsed ? 'w-16 overflow-visible z-20' : 'w-[260px] overflow-y-auto overflow-x-hidden'
        } flex flex-col justify-between py-4 border-r border-brand-outline-variant bg-brand-surface-low shrink-0 h-full transition-[width] duration-200 ease-in-out select-none`}
        aria-label="Main Navigation"
      >
        <div className={`mb-6 flex items-center ${isSidebarCollapsed ? 'justify-center px-2' : 'justify-between px-4'}`}>
          {!isSidebarCollapsed && (
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-7 h-7 rounded-lg bg-black dark:bg-brand-surface-high flex items-center justify-center shrink-0">
                <span className="text-white dark:text-brand-on-surface text-xs font-bold font-['Epilogue',sans-serif]">A</span>
              </div>
              <span className="font-['Epilogue',sans-serif] font-bold text-[18px] text-brand-on-surface tracking-tight truncate">Atlas</span>
            </div>
          )}
          <button
            type="button"
            onClick={toggleSidebar}
            className="p-1.5 rounded-lg hover:bg-brand-surface-high text-brand-outline hover:text-brand-on-surface transition-colors focus:outline-none focus:ring-1 focus:ring-brand-primary cursor-pointer shrink-0"
            title={isSidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            aria-label={isSidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            <Layout size={18} />
          </button>
        </div>

        <nav className="space-y-[2px] px-2 flex-1">
          <NavItem
            id="jobs"
            icon={Briefcase}
            label="Jobs"
            active={activeView === 'jobs'}
            collapsed={isSidebarCollapsed}
            onClick={handleNavClick}
          />
          <NavItem
            id="intel"
            icon={Sparkles}
            label="Market Intel"
            active={activeView === 'intel'}
            collapsed={isSidebarCollapsed}
            onClick={handleNavClick}
          />
          <NavItem
            id="profile"
            icon={User}
            label="Profile"
            active={activeView === 'profile'}
            collapsed={isSidebarCollapsed}
            onClick={handleNavClick}
          />

          {/* Roadmap & Advisory separator */}
          <div className="pt-2 pb-1 px-1">
            <div className="border-t border-brand-outline-variant/60" />
          </div>

          <NavItem
            id="partner"
            icon={Users}
            label="Partner"
            badge="Soon"
            active={activeView === 'partner'}
            collapsed={isSidebarCollapsed}
            onClick={handleNavClick}
          />
          <NavItem
            id="inbox"
            icon={Inbox}
            label="Inbox"
            badge="Soon"
            active={activeView === 'inbox'}
            collapsed={isSidebarCollapsed}
            onClick={handleNavClick}
          />
          <NavItem
            id="documents"
            icon={FileText}
            label="Documents"
            badge="Soon"
            active={activeView === 'documents'}
            collapsed={isSidebarCollapsed}
            onClick={handleNavClick}
          />
        </nav>

        {/* User Profile Area */}
        <div className={`mt-4 pt-4 border-t border-brand-outline-variant ${isSidebarCollapsed ? 'px-2 flex flex-col items-center gap-2' : 'px-4'}`}>
          {isSidebarCollapsed ? (
            <div className="flex flex-col items-center gap-3">
              <div
                className="w-8 h-8 rounded-full bg-brand-surface-highest overflow-hidden shrink-0 cursor-pointer"
                title={`${user?.displayName || 'User'} (${user?.email || ''})`}
              >
                {user?.photoURL ? (
                  <img src={user.photoURL} alt="Avatar" className="w-full h-full object-cover" />
                ) : (
                  <div className="w-full h-full flex items-center justify-center text-[12px] font-bold text-brand-on-surface">
                    {(user?.displayName || user?.email || 'U').charAt(0).toUpperCase()}
                  </div>
                )}
              </div>
              <button
                onClick={handleLogout}
                className="p-1.5 text-brand-outline hover:text-brand-on-surface hover:bg-brand-surface-high rounded transition-colors"
                title="Sign Out"
                aria-label="Sign Out"
              >
                <LogOut size={16} />
              </button>
            </div>
          ) : (
            <>
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-full bg-brand-surface-highest overflow-hidden shrink-0">
                  {user?.photoURL && <img src={user.photoURL} alt="Avatar" className="w-full h-full object-cover" />}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="text-[13px] font-semibold text-brand-on-surface truncate">{user?.displayName || 'User'}</div>
                  <div className="text-[12px] text-gray-500 dark:text-brand-on-surface-variant truncate">{user?.email || 'user@example.com'}</div>
                </div>
              </div>
              <div className="flex gap-2 mt-3 mb-1">
                <button
                  onClick={handleLogout}
                  className="text-[11px] font-medium text-gray-500 dark:text-brand-on-surface-variant hover:text-gray-900 dark:hover:text-brand-on-surface bg-brand-surface-container hover:bg-brand-surface-high px-2 py-1 rounded transition-colors flex-1"
                >
                  Sign Out
                </button>
                <button
                  onClick={handleResetProfile}
                  className="text-[11px] font-medium text-brand-error hover:text-red-800 dark:hover:text-brand-error bg-red-50 dark:bg-brand-error-container hover:bg-red-100 dark:hover:bg-brand-error-container/60 px-2 py-1 rounded transition-colors flex-1"
                >
                  Reset Profile
                </button>
              </div>
            </>
          )}
        </div>
      </aside>

      {/* 2. CENTER COLUMN: Chat Interface (hidden when jobs or intel is maximized) */}
      {!((activeView === 'jobs' || activeView === 'intel') && isRightPanelMaximized) && (
        <>
          <ChatInterface
            workflowThreadId={workflowThreadId || null}
            profile={profile}
            onProfileUpdate={handleProfileUpdate}
            onViewJobs={handleViewJobs}
            isHistoryLoading={isHistoryLoading}
          />

          {/* DRAG HANDLE — AGY-61: drag logic in usePanelResize */}
          <div
            className="w-1.5 cursor-col-resize hover:bg-blue-400 dark:hover:bg-brand-primary active:bg-blue-500 dark:active:bg-brand-primary transition-colors z-10 shrink-0"
            onMouseDown={handleDragStart}
          />
        </>
      )}

      {/* 3. RIGHT COLUMN: Live Document & Context Panel (M2 Split-Screen or Focus Mode) */}
      <div
        className={`bg-brand-surface-low h-full overflow-y-auto ${
          (activeView === 'jobs' || activeView === 'intel') && isRightPanelMaximized ? 'flex-1 w-full' : 'shrink-0'
        }`}
        style={(activeView === 'jobs' || activeView === 'intel') && isRightPanelMaximized ? undefined : { width: rightPanelWidth }}
      >
        <div className="h-full">
          {activeView === 'inbox' && <InboxView />}
          {activeView === 'profile' && (
            <ProfileView
              profile={profile}
              user={user}
              onSaveProfile={handleSaveProfile}
              isChatActive={false}
              threadId={workflowThreadId}
              initialTab={profileInitialTab}
              initialTargetSection={profileTargetSection}
              onClearTargetSection={handleClearTargetSection}
            />
          )}
          {activeView === 'jobs' && (
            <JobsView
              isMaximized={isRightPanelMaximized}
              onToggleMaximize={handleToggleRightPanelMaximize}
              onDiscussWithAtlas={handleDiscussWithAtlas}
            />
          )}
          {activeView === 'documents' && <DocumentsView />}
          {activeView === 'partner' && <PartnerView />}
          {activeView === 'intel' && (
            <MarketIntelView
              onOpenSearchBrief={handleOpenSearchBrief}
              isMaximized={isRightPanelMaximized}
              onToggleMaximize={handleToggleRightPanelMaximize}
              targetCompanies={targetCompanies}
              onDiscussWithAtlas={handleDiscussMarketIntelWithAtlas}
            />
          )}
        </div>
      </div>
    </div>
  );
}
