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

// AGY-60: Extracted views
import { InboxView } from './views/InboxView';
import { ProfileView } from './views/ProfileView';
import { JobsView } from './views/JobsView';
import { DocumentsView } from './views/DocumentsView';
import { PartnerView } from './views/PartnerView';

import { Profile } from '../types';
import { INITIAL_PROFILE, MOCK_USER_ID } from '../mockData';
import { syncLangGraphProfileApi, fetchChatHistoryApi } from '../lib/apiClient';
import { getChatHistory, saveUserProfile, deleteUserProfile } from '../lib/firestore';
import { chatStore } from '../lib/ChatStore';

// AGY-60: Renamed 'coaching' → 'partner' in ViewState
type ViewState = 'inbox' | 'profile' | 'jobs' | 'documents' | 'partner';

export default function AppShell() {
  const { user, isAuthLoading, handleLogin, handleLogout } = useAuth();
  const workflowState = useContext(WorkflowStateContext);
  const { workflowThreadId, setWorkflowThreadId } = workflowState || {};

  const [profile, setProfile] = useState<Profile>(INITIAL_PROFILE);
  const [isHistoryLoading, setIsHistoryLoading] = useState<boolean>(false);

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

  const { showOnboarding, setShowOnboarding, isChecking, fetchedProfile } = useOnboarding(
    user,
    workflowThreadId || null,
  );

  // When a user successfully authenticates, check if they exist in LangGraph memory
  useEffect(() => {
    if (fetchedProfile && profile === INITIAL_PROFILE) {
      setProfile(fetchedProfile);
      if (!workflowThreadId && setWorkflowThreadId) {
        const newThreadId = user?.uid || crypto.randomUUID();
        setIsHistoryLoading(true);
        // Must await sync BEFORE setting thread ID so the backend doesn't start the FTUE
        syncLangGraphProfileApi(newThreadId, { ...fetchedProfile, status: 'COMPLETE' })
          .then(async () => {
            try {
              // Direct client-side Firestore fetch (authenticated via Firebase Auth context)
              const firestoreMsgs = await getChatHistory(newThreadId);
              if (firestoreMsgs && firestoreMsgs.length > 0) {
                const formatted = firestoreMsgs.map((m, idx) => ({
                  id: m.id || `hist-${Date.now()}-${idx}`,
                  sender: m.sender,
                  text: m.text,
                  timestamp: (m.timestamp as any)?.toDate?.()?.toISOString() || new Date().toISOString(),
                }));
                chatStore.setState({ messages: formatted });
              } else {
                const history = await fetchChatHistoryApi(newThreadId);
                if (history.messages && history.messages.length > 0) {
                  chatStore.setState({ messages: history.messages });
                }
              }
            } catch (e) {
              console.error('Failed to fetch history:', e);
            } finally {
              setIsHistoryLoading(false);
            }
            setWorkflowThreadId(newThreadId);
          })
          .catch((err) => {
            console.error('Failed to sync returning user profile:', err);
            setIsHistoryLoading(false);
            setWorkflowThreadId(newThreadId);
          });
      }
    }
  }, [fetchedProfile, profile, workflowThreadId, setWorkflowThreadId]);

  const [activeView, setActiveView] = useState<ViewState>('inbox');
  // AGY-61: Panel drag state isolated into usePanelResize to prevent monolith re-renders
  const { panelWidth: rightPanelWidth, handleDragStart } = usePanelResize(550, 400, 900);

  const handleOnboardingComplete = (threadId: string, userProfile?: any) => {
    if (setWorkflowThreadId) setWorkflowThreadId(threadId);
    if (userProfile && setProfile) {
      setProfile((prev: any) => ({
        ...prev,
        name: userProfile.name || prev.name,
        extractedSummary: userProfile.experience || userProfile.intangibles || prev.extractedSummary,
        skills: userProfile.skills && userProfile.skills.length > 0 ? userProfile.skills : prev.skills,
        experience: [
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
      }));

      // Clear the chat store so ChatInterface's useEffect triggers the true AI greeting
      chatStore.setState({ messages: [] });
    }
    setShowOnboarding(false);
  };

  const handleResetProfile = async () => {
    if (user && user.uid !== MOCK_USER_ID) {
      try {
        await Promise.race([
          deleteUserProfile(user.uid),
          new Promise((_, reject) => setTimeout(() => reject(new Error('Firestore delete timed out')), 5000)),
        ]);
      } catch (err) {
        console.error('Failed to reset profile:', err);
      }
    }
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
      <div className="flex h-screen w-full bg-white items-center justify-center flex-col gap-4">
        <LoadingAnimation size="lg" />
        <p className="text-gray-500 text-sm font-medium">Checking profile status...</p>
      </div>
    );
  }

  return (
    <div className="flex h-screen w-full bg-white text-[#111111] font-sans antialiased relative">
      {/* Onboarding Overlay */}
      <AnimatePresence>
        {showOnboarding && (
          <OnboardingModal onClose={() => setShowOnboarding(false)} onComplete={handleOnboardingComplete} />
        )}
      </AnimatePresence>

      {/* 1. LEFT COLUMN: Sidebar (Width ~260px) */}
      <div className="w-[260px] flex flex-col justify-between py-4 border-r border-gray-200 bg-[#F9F9F9] shrink-0 h-full overflow-y-auto">
        <div className="px-4 mb-6 flex justify-between items-center">
          <div className="flex items-center gap-2">
            <div className="w-6 h-6 rounded bg-black flex items-center justify-center">
              <span className="text-white text-[10px] font-bold">A</span>
            </div>
            <span className="font-semibold text-[15px]">Atlas</span>
          </div>
          <Layout size={18} className="text-gray-400" />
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

          <div className="pt-6 pb-2 px-3 text-[11px] font-medium text-gray-500 uppercase tracking-wider">
            Recent jobs
          </div>
          <RecentJobItem company="Headway" title="Staff Technical ..." />
          <RecentJobItem company="LinkedIn" title="Sr. Staff Technica..." />
          <RecentJobItem company="ASAPP" title="Staff Technical Pro..." />
          <RecentJobItem company="Sentry" title="Staff Technical Pro..." />
          <RecentJobItem company="Roblox" title="Principal Technical ..." />
        </nav>

        {/* User Profile Area */}
        <div className="mt-4 px-4 pt-4 border-t border-gray-200">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-full bg-gray-300 overflow-hidden shrink-0">
              {user?.photoURL && <img src={user.photoURL} alt="Avatar" className="w-full h-full object-cover" />}
            </div>
            <div className="flex-1 min-w-0">
              <div className="text-[13px] font-semibold text-gray-900 truncate">{user?.displayName || 'User'}</div>
              <div className="text-[12px] text-gray-500 truncate">{user?.email || 'user@example.com'}</div>
            </div>
          </div>
          <div className="flex gap-2 mt-3 mb-1">
            <button
              onClick={handleLogout}
              className="text-[11px] font-medium text-gray-500 hover:text-gray-900 bg-gray-100 hover:bg-gray-200 px-2 py-1 rounded transition-colors flex-1"
            >
              Sign Out
            </button>
            <button
              onClick={handleResetProfile}
              className="text-[11px] font-medium text-red-600 hover:text-red-800 bg-red-50 hover:bg-red-100 px-2 py-1 rounded transition-colors flex-1"
            >
              Reset Profile
            </button>
          </div>
        </div>
      </div>

      {/* 2. CENTER COLUMN: Chat Interface */}
      <ChatInterface
        workflowThreadId={workflowThreadId || null}
        onProfileUpdate={handleProfileUpdate}
        onViewJobs={handleViewJobs}
        isHistoryLoading={isHistoryLoading}
      />

      {/* DRAG HANDLE — AGY-61: drag logic in usePanelResize */}
      <div
        className="w-1.5 cursor-col-resize hover:bg-blue-400 active:bg-blue-500 transition-colors z-10 shrink-0"
        onMouseDown={handleDragStart}
      />

      {/* 3. RIGHT COLUMN: Context Panel — AGY-60: uses extracted view components */}
      <div className="bg-[#F9F9F9] h-full overflow-y-auto shrink-0" style={{ width: rightPanelWidth }}>
        <div className="h-full">
          {activeView === 'inbox' && <InboxView />}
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
          {activeView === 'documents' && <DocumentsView />}
          {activeView === 'partner' && <PartnerView />}
        </div>
      </div>
    </div>
  );
}
