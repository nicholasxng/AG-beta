/**
 * AppShell — Main application layout shell.
 * Renamed from JackAndJillLayout.tsx per AGY-60.
 *
 * This file now serves purely as a composition layer:
 * - Sidebar navigation (using extracted NavItem, RecentJobItem)
 * - Center chat column (using extracted SuggestionChip)
 * - Right context panel (routing to extracted view components)
 * - Drag-to-resize panel handle (via usePanelResize hook)
 *
 * All inline subcomponents and view definitions have been extracted
 * into feature-grouped files per AGY-59 and AGY-60.
 */
import React, { useState, useEffect, useRef, useContext, useCallback } from 'react';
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
import { RecentJobItem } from './sidebar/RecentJobItem';
import { ChatInterface } from './ChatInterface';
import { SearchBriefPane } from './SearchBriefPane';

// AGY-60: Extracted views
import { InboxView } from './views/InboxView';
import { ProfileView } from './views/ProfileView';
import { JobsView } from './views/JobsView';
import { DocumentsView } from './views/DocumentsView';
import { PartnerView } from './views/PartnerView';

import { Profile } from '../types';
import { INITIAL_PROFILE, MOCK_USER_ID } from '../mockData';
import { syncLangGraphProfileApi } from '../lib/apiClient';
import { saveUserProfile } from '../lib/firestore';
import { chatStore } from '../lib/ChatStore';
import { useProfileSync } from '../hooks/useProfileSync';

// AGY-60: Renamed 'coaching' → 'partner' in ViewState
type ViewState = 'inbox' | 'profile' | 'jobs' | 'documents' | 'partner';

export default function AppShell() {
  const { user, isAuthLoading, handleLogin, handleLogout } = useAuth();
  const workflowState = useContext(WorkflowStateContext);
  const { workflowThreadId, setWorkflowThreadId } = workflowState || {};

  const [profile, setProfile] = useState<Profile>(INITIAL_PROFILE);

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

  const { showOnboarding, setShowOnboarding, isChecking, fetchedProfile } = useOnboarding(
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
    setWorkflowThreadId
  });

  const [activeView, setActiveView] = useState<ViewState>('inbox');
  // AGY-61: Panel drag state isolated into usePanelResize to prevent monolith re-renders
  const { panelWidth: rightPanelWidth, handleDragStart } = usePanelResize(550, 400, 900);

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

  const handleResetProfile = async () => {
    if (user && user.uid !== MOCK_USER_ID) {
      const confirmed = window.confirm("Are you sure you want to reset your profile? All data will be lost.");
      if (!confirmed) return;

      try {
        const token = await user.getIdToken();
        const res = await fetch('/api/onboarding/reset', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ threadId: user.uid }),
        });

        if (!res.ok) {
          throw new Error('Failed to reset profile on backend');
        }

        // Clear per-UID local storage keys
        localStorage.removeItem(`recruiter_seen_jobs_${user.uid}`);
        localStorage.removeItem(`recruiter_sheetId_${user.uid}`);
        localStorage.removeItem(`recruiter_docId_${user.uid}`);

        // Reset in-memory states
        chatStore.reset();
        setProfile(INITIAL_PROFILE);
        if (workflowState?.clearWorkflowState) {
          workflowState.clearWorkflowState();
        }

        // Hard reload to re-fetch useOnboarding and show onboarding flow
        window.location.reload();
        return;
      } catch (err) {
        console.error('Failed to reset profile:', err);
        alert('Failed to reset profile. Please try again.');
        return;
      }
    }
    
    // Fallback for mock user
    if (handleLogout) {
      await handleLogout();
      setProfile(INITIAL_PROFILE);
      chatStore.reset();
      if (workflowState?.clearWorkflowState) {
        workflowState.clearWorkflowState();
      }
    }
  };

  const handleProfileUpdate = useCallback((updatedProfile: any) => {
    setProfile((prev) => ({
      ...prev,
      ...updatedProfile,
    }));
  }, []);

  const handleViewJobs = useCallback(() => setActiveView('jobs'), []);

  // ⚡ Bolt: Stable reference for navigation to prevent NavItem re-renders
  const handleNavClick = useCallback((view: string) => setActiveView(view as ViewState), []);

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

      {/* 1. LEFT COLUMN: Sidebar (Width ~260px) */}
      <div className="w-[260px] flex flex-col justify-between py-4 border-r border-brand-outline-variant bg-brand-surface-low shrink-0 h-full overflow-y-auto">
        <div className="px-4 mb-6 flex justify-between items-center">
          <div className="flex items-center gap-2">
            <div className="w-6 h-6 rounded bg-black dark:bg-brand-surface-high flex items-center justify-center">
              <span className="text-white dark:text-brand-on-surface text-[10px] font-bold">A</span>
            </div>
            <span className="font-semibold text-[15px]">Atlas</span>
          </div>
          <Layout size={18} className="text-brand-outline" />
        </div>

        <nav className="space-y-[2px] px-2 flex-1">
          <NavItem
            id="inbox"
            icon={Inbox}
            label="Inbox"
            badge="3"
            active={activeView === 'inbox'}
            onClick={handleNavClick}
          />
          <NavItem
            id="profile"
            icon={User}
            label="Profile"
            active={activeView === 'profile'}
            onClick={handleNavClick}
          />
          <NavItem id="jobs" icon={Briefcase} label="Jobs" active={activeView === 'jobs'} onClick={handleNavClick} />
          <NavItem
            id="documents"
            icon={FileText}
            label="Documents"
            active={activeView === 'documents'}
            onClick={handleNavClick}
          />
          {/* AGY-60: Renamed "Coaching" → "Partner", icon GraduationCap → Users */}
          <NavItem
            id="partner"
            icon={Users}
            label="Partner"
            active={activeView === 'partner'}
            onClick={handleNavClick}
          />

          <div className="pt-6 pb-2 px-3 text-[11px] font-medium text-gray-500 dark:text-brand-on-surface-variant uppercase tracking-wider">
            Recent jobs
          </div>
          <RecentJobItem company="Headway" title="Staff Technical ..." />
          <RecentJobItem company="LinkedIn" title="Sr. Staff Technica..." />
          <RecentJobItem company="ASAPP" title="Staff Technical Pro..." />
          <RecentJobItem company="Sentry" title="Staff Technical Pro..." />
          <RecentJobItem company="Roblox" title="Principal Technical ..." />
        </nav>

        {/* User Profile Area */}
        <div className="mt-4 px-4 pt-4 border-t border-brand-outline-variant">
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
        </div>
      </div>

      {/* 2. CENTER COLUMN: Chat Interface */}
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

      {/* 3. RIGHT COLUMN: Live Document & Context Panel (M2 Split-Screen) */}
      <div className="bg-brand-surface-low h-full overflow-y-auto shrink-0" style={{ width: rightPanelWidth }}>
        <div className="h-full">
          {activeView === 'inbox' && <SearchBriefPane brief={profile.searchBrief} />}
          {activeView === 'profile' && (
            <ProfileView
              profile={profile}
              user={user}
              onSaveProfile={handleSaveProfile}
              isChatActive={false}
              threadId={workflowThreadId}
            />
          )}
          {activeView === 'jobs' && <JobsView />}
          {activeView === 'documents' && <SearchBriefPane brief={profile.searchBrief} />}
          {activeView === 'partner' && <PartnerView />}
        </div>
      </div>
    </div>
  );
}
