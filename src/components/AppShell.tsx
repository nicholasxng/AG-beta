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
import React, { useState, useEffect, useRef, useContext } from 'react';
import { usePanelResize } from '../hooks/usePanelResize';
import { 
  Inbox, User, Users, Briefcase, FileText, 
  ChevronDown, Search, Plus, Mic, Phone, Info, MoreHorizontal, 
  Layout, ChevronRight, CheckCircle2, ChevronLeft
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
import { SuggestionChip } from './chat/SuggestionChip';

// AGY-60: Extracted views
import { InboxView } from './views/InboxView';
import { ProfileView } from './views/ProfileView';
import { JobsView } from './views/JobsView';
import { DocumentsView } from './views/DocumentsView';
import { PartnerView } from './views/PartnerView';

import { Profile, Message } from '../types';
import { INITIAL_PROFILE, INITIAL_MESSAGES } from '../mockData';
import { deleteDoc, doc, setDoc } from 'firebase/firestore';
import { db } from '../lib/auth';
import { syncLangGraphProfileApi } from '../lib/apiClient';

// AGY-60: Renamed 'coaching' → 'partner' in ViewState
type ViewState = 'inbox' | 'profile' | 'jobs' | 'documents' | 'partner';

export default function AppShell() {
  const { user, isAuthLoading, handleLogin, handleLogout } = useAuth();
  const workflowState = useContext(WorkflowStateContext);
  const { workflowThreadId, setWorkflowThreadId } = workflowState || {};
  
  const [profile, setProfile] = useState<Profile>(INITIAL_PROFILE);
  const [messages, setMessages] = useState<Message[]>(INITIAL_MESSAGES);

  const handleSaveProfile = async (newProfile: Profile) => {
    try {
      if (user?.uid) {
        const profileRef = doc(db, 'user_profiles', user.uid);
        await setDoc(profileRef, newProfile, { merge: true });
      }
      if (workflowThreadId) {
        await syncLangGraphProfileApi(workflowThreadId, newProfile);
      }
      setProfile(newProfile);
    } catch (err: any) {
      console.error("Error saving profile:", err);
      throw err;
    }
  };
  const [inputText, setInputText] = useState("");
  const [isTyping, setIsTyping] = useState(false);
  const chatEndRef = useRef<HTMLDivElement>(null);
  
  const { showOnboarding, setShowOnboarding, isChecking } = useOnboarding(user, workflowThreadId || null);

  const [activeView, setActiveView] = useState<ViewState>('inbox');
  // AGY-61: Panel drag state isolated into usePanelResize to prevent monolith re-renders
  const { panelWidth: rightPanelWidth, handleDragStart } = usePanelResize(550, 400, 900);

  const handleOnboardingComplete = (threadId: string, userProfile?: any) => {
    if (setWorkflowThreadId) setWorkflowThreadId(threadId);
    if (userProfile && setProfile && setMessages) {
      setProfile((prev: any) => ({
        ...prev,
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
            completed: true
          }
        ],
        readinessScore: 85
      }));
      
      setMessages([
        {
          id: `welcome-${Date.now()}`,
          sender: 'coach',
          text: `Hello! I've successfully extracted your profile from the uploaded resume. I see your target is ${userProfile.nextRole || 'the next level in your career'}.\n\nTo help position you perfectly, tell me about the most complex technical bottleneck you resolved recently. Don't worry about formatting; just explain it to me as you would to a colleague.`,
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
        }
      ]);
    }
    setShowOnboarding(false);
  };

  const handleResetProfile = async () => {
    if (user && user.uid !== 'mock-user-123') {
      try {
        await Promise.race([
          deleteDoc(doc(db, 'user_profiles', user.uid)),
          new Promise((_, reject) => setTimeout(() => reject(new Error("Firestore delete timed out")), 5000))
        ]);
      } catch (err) {
        console.error("Failed to reset profile:", err);
      }
    }
    if (handleLogout) {
      await handleLogout();
      setProfile(INITIAL_PROFILE);
      setMessages(INITIAL_MESSAGES);
    }
  };

  const handleSend = async (textToSend?: string) => {
    const text = textToSend || inputText;
    if (!text.trim()) return;

    if (!textToSend) setInputText("");

    const now = new Date();
    const timeStr = now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

    const newUserMessage: Message = {
      id: `m-${Date.now()}`,
      sender: 'user',
      text: text,
      timestamp: timeStr
    };

    setMessages(prev => [...prev, newUserMessage]);
    setIsTyping(true);

    try {
      const response = await fetch('/api/chat/coach', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          messages: [...messages, newUserMessage],
          currentProfile: profile,
          workflowContext: { 
            background: workflowState?.background, 
            assessedJobs: workflowState?.assessedJobs, 
            generatedResume: workflowState?.generatedResume 
          }
        })
      });

      const data = await response.json();
      setIsTyping(false);

      if (!response.ok || data.error) {
        throw new Error(data.error || "Failed to fetch response");
      }

      if (data.reply) {
        setMessages(prev => [...prev, {
          id: `m-${Date.now() + 1}`,
          sender: 'coach',
          text: data.reply,
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
        }]);
      }

      if (data.updates) {
        setProfile(prev => {
          let updatedSkills = [...prev.skills];
          if (data.updates.newSkills && data.updates.newSkills.length > 0) {
            data.updates.newSkills.forEach((s: string) => {
              if (!updatedSkills.includes(s)) updatedSkills.push(s);
            });
          }

          let updatedExperience = [...prev.experience];
          if (data.updates.aiNote && updatedExperience[0]) {
            updatedExperience[0] = {
              ...updatedExperience[0],
              aiNote: data.updates.aiNote
            };
          }

          const scoreIncrease = data.updates.readinessIncrease || 0;
          const newScore = Math.min(100, prev.readinessScore + scoreIncrease);

          return {
            ...prev,
            extractedSummary: data.updates.summary || prev.extractedSummary,
            skills: updatedSkills,
            experience: updatedExperience,
            readinessScore: newScore
          };
        });
      }

    } catch (err) {
      console.error(err);
      setIsTyping(false);
      setMessages(prev => [...prev, {
        id: `m-${Date.now() + 2}`,
        sender: 'coach',
        text: "I was unable to complete the sync, but I'm ready for our next step.",
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
      }]);
    }
  };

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
          <OnboardingModal 
            onClose={() => setShowOnboarding(false)} 
            onComplete={handleOnboardingComplete} 
          />
        )}
      </AnimatePresence>

      {/* 1. LEFT COLUMN: Sidebar (Width ~260px) */}
      <div className="w-[260px] flex flex-col justify-between py-4 border-r border-gray-200 bg-[#F9F9F9] shrink-0 h-full overflow-y-auto">
        
        <div className="px-4 mb-6 flex justify-between items-center">
          <div className="flex items-center gap-2">
            <div className="w-6 h-6 rounded bg-black flex items-center justify-center">
              <span className="text-white text-[10px] font-bold">J</span>
            </div>
            <span className="font-semibold text-[15px]">Jack</span>
          </div>
          <Layout size={18} className="text-gray-400" />
        </div>

        <nav className="space-y-[2px] px-2 flex-1">
          <NavItem 
            icon={<Inbox size={18} />} 
            label="Inbox" 
            badge="3"
            active={activeView === 'inbox'} 
            onClick={() => setActiveView('inbox')} 
          />
          <NavItem 
            icon={<User size={18} />} 
            label="Profile" 
            active={activeView === 'profile'} 
            onClick={() => setActiveView('profile')} 
          />
          <NavItem 
            icon={<Briefcase size={18} />} 
            label="Jobs" 
            active={activeView === 'jobs'} 
            onClick={() => setActiveView('jobs')} 
          />
          <NavItem 
            icon={<FileText size={18} />} 
            label="Documents" 
            active={activeView === 'documents'} 
            onClick={() => setActiveView('documents')} 
          />
          {/* AGY-60: Renamed "Coaching" → "Partner", icon GraduationCap → Users */}
          <NavItem 
            icon={<Users size={18} />} 
            label="Partner" 
            active={activeView === 'partner'} 
            onClick={() => setActiveView('partner')} 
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
            <button onClick={handleLogout} className="text-[11px] font-medium text-gray-500 hover:text-gray-900 bg-gray-100 hover:bg-gray-200 px-2 py-1 rounded transition-colors flex-1">Sign Out</button>
            <button onClick={handleResetProfile} className="text-[11px] font-medium text-red-600 hover:text-red-800 bg-red-50 hover:bg-red-100 px-2 py-1 rounded transition-colors flex-1">Reset Profile</button>
          </div>
        </div>
      </div>

      {/* 2. CENTER COLUMN: Chat Interface (Width ~min 500px, flex) */}
      <div className="flex-1 flex flex-col bg-white border-r border-gray-200 min-w-[300px] h-full">
        
        {/* Chat Feed */}
        <div className="flex-1 overflow-y-auto p-8 lg:p-12 pb-32">
          <div className="max-w-[600px] mx-auto space-y-6 text-[15px] leading-[1.6] text-gray-800">
            {messages.map((msg, index) => (
              <div key={msg.id || index} className={`flex ${msg.sender === 'user' ? 'justify-end' : 'justify-start'}`}>
                {msg.sender === 'coach' && (
                  <div className="w-8 h-8 rounded bg-black flex items-center justify-center shrink-0 mr-3 mt-1">
                    <span className="text-white text-[11px] font-bold">J</span>
                  </div>
                )}
                <div className={`max-w-[85%] ${msg.sender === 'user' ? 'bg-gray-100 px-5 py-3 rounded-2xl rounded-tr-sm' : 'py-1'}`}>
                  {msg.sender === 'user' ? (
                    <p>{msg.text}</p>
                  ) : (
                    <p className="whitespace-pre-wrap text-gray-800">{msg.text}</p>
                  )}
                </div>
              </div>
            ))}
            
            {isTyping && (
              <div className="flex justify-start items-center text-gray-400 text-sm gap-2 py-4">
                <div className="w-8 h-8 rounded bg-black flex items-center justify-center shrink-0">
                  <span className="text-white text-[11px] font-bold">J</span>
                </div>
                <LoadingAnimation size="sm" />
              </div>
            )}
            <div ref={chatEndRef} />
          </div>
        </div>

        {/* Input Area (Pinned to bottom) */}
        <div className="p-6 bg-gradient-to-t from-white via-white to-transparent sticky bottom-0">
          <div className="max-w-[600px] mx-auto">
            {/* Suggestion Chips */}
            <div className="flex gap-2 mb-4 overflow-x-auto pb-2 scrollbar-hide">
              <SuggestionChip label="Search for roles" />
              <SuggestionChip label="Featured roles" />
              <SuggestionChip label="Update preferences" />
              <SuggestionChip label="Salary help" />
              <SuggestionChip label="CV help" />
              <SuggestionChip label="Coaching" />
            </div>

            {/* Input Box */}
            <div className="flex items-center gap-3 bg-white border border-gray-200 rounded-full px-2 py-2 shadow-sm focus-within:border-gray-300 focus-within:shadow-md transition-all">
              <button className="w-10 h-10 rounded-full hover:bg-gray-100 flex items-center justify-center text-gray-400 transition-colors shrink-0">
                <Plus size={20} />
              </button>
              <input 
                type="text" 
                placeholder="Ask Jack anything..." 
                value={inputText}
                onChange={(e) => setInputText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') handleSend();
                }}
                className="flex-1 bg-transparent border-none focus:outline-none text-[15px] placeholder-gray-400 min-w-0"
              />
              <button className="w-10 h-10 rounded-full hover:bg-gray-100 flex items-center justify-center text-gray-500 transition-colors shrink-0">
                <Mic size={18} />
              </button>
              <button 
                onClick={() => handleSend()}
                className="w-10 h-10 rounded-full bg-black hover:bg-gray-800 flex items-center justify-center text-white transition-colors shrink-0 shadow-sm"
              >
                <Phone size={16} fill="white" />
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* DRAG HANDLE — AGY-61: drag logic in usePanelResize */}
      <div 
        className="w-1.5 cursor-col-resize hover:bg-blue-400 active:bg-blue-500 transition-colors z-10 shrink-0"
        onMouseDown={handleDragStart}
      />

      {/* 3. RIGHT COLUMN: Context Panel — AGY-60: uses extracted view components */}
      <div 
        className="bg-[#F9F9F9] h-full overflow-y-auto shrink-0"
        style={{ width: rightPanelWidth }}
      >
        <div className="h-full">
          {activeView === 'inbox' && <InboxView />}
          {activeView === 'profile' && <ProfileView profile={profile} user={user} onSaveProfile={handleSaveProfile} isChatActive={isTyping} />}
          {activeView === 'jobs' && <JobsView />}
          {activeView === 'documents' && <DocumentsView />}
          {activeView === 'partner' && <PartnerView />}
        </div>
      </div>

    </div>
  );
}
