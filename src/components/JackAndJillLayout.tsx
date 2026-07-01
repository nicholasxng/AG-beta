import React, { useState, useEffect, useRef, useContext } from 'react';
import { 
  Inbox, User, Briefcase, FileText, GraduationCap, Star, 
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
import { ProfileEditor } from './ProfileEditor';

import { Profile, Message } from '../types';
import { INITIAL_PROFILE, INITIAL_MESSAGES } from '../mockData';
import { deleteDoc, doc, setDoc } from 'firebase/firestore';
import { db } from '../lib/auth';
import { syncLangGraphProfileApi } from '../lib/apiClient';

type ViewState = 'inbox' | 'profile' | 'jobs' | 'documents' | 'coaching';

export default function JackAndJillLayout() {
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
  const [rightPanelWidth, setRightPanelWidth] = useState(550);
  const isDragging = useRef(false);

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

  useEffect(() => {
    const handleMouseMove = (e: MouseEvent) => {
      if (!isDragging.current) return;
      const newWidth = document.body.clientWidth - e.clientX;
      if (newWidth >= 400 && newWidth <= 900) {
        setRightPanelWidth(newWidth);
      }
    };
    const handleMouseUp = () => {
      if (isDragging.current) {
        isDragging.current = false;
        document.body.style.cursor = 'default';
        document.body.style.userSelect = 'auto';
      }
    };
    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseup', handleMouseUp);
    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
    };
  }, []);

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
          <NavItem 
            icon={<GraduationCap size={18} />} 
            label="Coaching" 
            active={activeView === 'coaching'} 
            onClick={() => setActiveView('coaching')} 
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

      {/* DRAG HANDLE */}
      <div 
        className="w-1.5 cursor-col-resize hover:bg-blue-400 active:bg-blue-500 transition-colors z-10 shrink-0"
        onMouseDown={(e) => {
          e.preventDefault();
          isDragging.current = true;
          document.body.style.cursor = 'col-resize';
          document.body.style.userSelect = 'none';
        }}
      />

      {/* 3. RIGHT COLUMN: Context Panel */}
      <div 
        className="bg-[#F9F9F9] h-full overflow-y-auto shrink-0"
        style={{ width: rightPanelWidth }}
      >
        <div className="h-full">
          {activeView === 'inbox' && <InboxView />}
          {activeView === 'profile' && <ProfileView profile={profile} user={user} onSaveProfile={handleSaveProfile} isChatActive={isTyping} />}
          {activeView === 'jobs' && <JobsView />}
          {activeView === 'documents' && <DocumentsView />}
          {activeView === 'coaching' && <CoachingView />}
        </div>
      </div>

    </div>
  );
}


/* --- LEFT NAV SUBCOMPONENTS --- */
function NavItem({ icon, label, badge, active, onClick }: { icon: React.ReactNode, label: string, badge?: string, active?: boolean, onClick: () => void }) {
  return (
    <div 
      onClick={onClick}
      className={`flex items-center justify-between px-3 py-[7px] rounded-md cursor-pointer transition-colors ${active ? 'bg-[#EAEAEA] text-gray-900 font-medium' : 'text-gray-600 hover:bg-gray-100'}`}
    >
      <div className="flex items-center gap-3">
        <span className={`${active ? 'text-gray-900' : 'text-gray-500'}`}>{icon}</span>
        <span className="text-[14px]">{label}</span>
      </div>
      {badge && (
        <div className="bg-blue-500 text-white text-[10px] font-bold px-1.5 py-0.5 rounded-full min-w-[18px] text-center">
          {badge}
        </div>
      )}
    </div>
  );
}

function RecentJobItem({ company, title }: { company: string, title: string }) {
  return (
    <div className="flex items-center gap-2 px-3 py-1.5 cursor-pointer hover:bg-gray-100 rounded-md group text-[13px]">
      <Star size={12} className="text-gray-400 group-hover:text-gray-600 shrink-0" />
      <span className="text-gray-700 font-medium truncate">{company}</span>
      <span className="text-gray-400 truncate">· {title}</span>
    </div>
  );
}

function SuggestionChip({ label }: { label: string }) {
  return (
    <button className="whitespace-nowrap px-4 py-2 rounded-full border border-gray-200 text-[13px] text-gray-500 hover:bg-gray-50 hover:text-gray-800 transition-colors">
      {label}
    </button>
  );
}


/* --- RIGHT COLUMN VIEWS --- */

// 1. INBOX VIEW
function InboxView() {
  return (
    <div className="p-8">
      <div className="flex items-center gap-2 mb-8">
        <h2 className="text-xl font-semibold text-gray-900">Inbox</h2>
        <Info size={16} className="text-gray-400" />
      </div>
      
      <div className="mb-4 text-[13px] font-medium text-gray-900">
        Yesterday <span className="text-gray-400 font-normal ml-2">3 items</span>
      </div>
      
      <div className="bg-white border border-gray-200 rounded-xl overflow-hidden">
        <JobListItem 
          title="Senior Technical Program Manager" 
          company="Fundamental" 
          location="San Francisco, United States" 
          iconBg="bg-black" 
        />
        <JobListItem 
          title="Technical Program Manager, Engineering" 
          company="Scale AI" 
          location="San Francisco, CA" 
          iconBg="bg-black" 
          isNew 
        />
        <JobListItem 
          title="Technical Program Manager, Infrastructure" 
          company="Figma" 
          location="San Francisco, CA • New York, NY • United States" 
          iconBg="bg-[#F24E1E]" 
          isNew 
          isLast
        />
      </div>
    </div>
  );
}

function JobListItem({ title, company, location, iconBg, isNew, isLast }: { title: string, company: string, location: string, iconBg: string, isNew?: boolean, isLast?: boolean }) {
  return (
    <div className={`p-4 flex items-center justify-between hover:bg-gray-50 cursor-pointer ${!isLast ? 'border-b border-gray-100' : ''}`}>
      <div className="flex items-center gap-4 min-w-0">
        <div className={`w-10 h-10 rounded-lg ${iconBg} flex items-center justify-center shrink-0`}>
          {/* Logo placeholder */}
        </div>
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <h3 className="text-[14px] font-semibold text-gray-900 truncate">{title}</h3>
            {isNew && <div className="w-2 h-2 rounded-full bg-blue-500 shrink-0" />}
          </div>
          <div className="text-[13px] text-gray-500 truncate">
            {company} · {location}
          </div>
        </div>
      </div>
      <button className="ml-4 shrink-0 bg-gray-100 hover:bg-gray-200 text-gray-700 text-[12px] font-semibold px-4 py-2 rounded-md flex items-center gap-1 transition-colors">
        Review job <ChevronRight size={14} />
      </button>
    </div>
  );
}

// 2. PROFILE VIEW
function ProfileView({ profile, user, onSaveProfile, isChatActive }: { profile: Profile, user: any, onSaveProfile: (p: Profile) => Promise<void>, isChatActive: boolean }) {
  const [activeTab, setActiveTab] = useState<'summary' | 'editor'>('summary');

  return (
    <div className="p-8">
      <div className="flex items-center justify-between mb-8">
        <div className="flex items-center gap-2">
          <h2 className="text-xl font-semibold text-gray-900">Profile</h2>
          <Info size={16} className="text-gray-400" />
        </div>
        <div className="flex items-center gap-4">
          <div className="bg-blue-50 text-blue-700 text-[13px] font-medium px-3 py-1.5 rounded border border-blue-100">
            Profile strength: {profile.readinessScore > 70 ? 'Strong' : 'Building'} ({profile.readinessScore}/100)
          </div>
          <div className="flex gap-1 bg-gray-100 p-1 rounded-lg">
            <button 
              onClick={() => setActiveTab('summary')}
              className={`px-4 py-1.5 text-[13px] font-medium rounded-md transition-colors ${activeTab === 'summary' ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-500 hover:text-gray-700'}`}
            >
              Summary
            </button>
            <button 
              onClick={() => setActiveTab('editor')}
              className={`px-4 py-1.5 text-[13px] font-medium rounded-md transition-colors ${activeTab === 'editor' ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-500 hover:text-gray-700'}`}
            >
              Editor
            </button>
          </div>
        </div>
      </div>

      {activeTab === 'summary' ? (
        <>
          <div className="bg-white border border-gray-200 rounded-xl p-6 mb-10 shadow-sm relative overflow-hidden">
            <div className="flex justify-between items-start mb-12">
              <div>
                <h1 className="text-[22px] font-semibold text-gray-900 mb-1">{user?.displayName || 'User Profile'}</h1>
                <p className="text-[16px] text-gray-500">{profile.experience?.[0]?.role || 'Unknown Role'}</p>
              </div>
              <div className="w-16 h-16 rounded-full bg-gray-300 overflow-hidden shadow-inner flex items-center justify-center text-xl font-bold text-gray-500">
                 {user?.photoURL ? <img src={user.photoURL} alt="Avatar" className="w-full h-full object-cover" /> : user?.displayName?.charAt(0) || 'U'}
              </div>
            </div>
            <div className="flex items-center gap-2 text-[13px] text-gray-500 mt-8">
              <span>San Francisco Bay Area</span>
              <span className="inline-flex items-center gap-1.5 bg-orange-50 text-orange-700 border border-orange-100 px-2 py-0.5 rounded-full font-medium">
                <div className="w-1.5 h-1.5 rounded-full bg-orange-400"></div> {profile.experience?.[0]?.company || 'Selective'}
              </span>
            </div>
          </div>

          <div className="space-y-10">
            <section>
              <h3 className="text-[15px] font-semibold text-gray-900 mb-4">Bio</h3>
              <p className="text-[14px] text-gray-600 leading-relaxed whitespace-pre-wrap">
                {profile.extractedSummary || 'Your summary will appear here after onboarding.'}
              </p>
            </section>
            
            <section>
              <h3 className="text-[15px] font-semibold text-gray-900 mb-4">Skills</h3>
              <div className="flex flex-wrap gap-2">
                {profile.skills && profile.skills.map(skill => (
                  <span key={skill} className="px-3 py-1 bg-gray-100 text-gray-700 rounded-full text-[13px]">{skill}</span>
                ))}
              </div>
            </section>

            <section>
              <div className="flex justify-between items-center mb-4">
                <h3 className="text-[15px] font-semibold text-gray-900">Where {user?.displayName || 'you have'} worked</h3>
                <button className="text-[13px] text-gray-500 hover:text-gray-900 underline decoration-gray-300 underline-offset-4">See all experiences</button>
              </div>
              <div className="flex gap-4 overflow-x-auto pb-2">
                {[1, 2, 3, 4, 5, 6].map(i => (
                  <div key={i} className="w-16 h-16 rounded-xl border border-gray-200 bg-white flex items-center justify-center shrink-0">
                     {/* Mock company logos */}
                     {i === 3 && <div className="text-black font-bold text-xl">A</div>}
                     {i !== 3 && <FileText size={24} className="text-gray-300" />}
                  </div>
                ))}
              </div>
            </section>
          </div>
        </>
      ) : (
        <ProfileEditor profile={profile} onSave={onSaveProfile} isReadOnly={isChatActive} />
      )}
    </div>
  );
}

// 3. JOBS VIEW (Kanban)
function JobsView() {
  return (
    <div className="h-full flex flex-col p-8 bg-white">
      <div className="flex items-center justify-between mb-8 shrink-0">
        <div className="flex items-center gap-2">
          <h2 className="text-xl font-semibold text-gray-900">Jobs</h2>
          <Info size={16} className="text-gray-400" />
        </div>
        <div className="relative">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
          <input 
            type="text" 
            placeholder="Search jobs" 
            className="pl-9 pr-4 py-2 text-[13px] border border-gray-200 rounded-md focus:outline-none focus:border-gray-300 w-64 bg-gray-50"
          />
        </div>
      </div>

      <div className="flex-1 flex gap-6 overflow-x-auto pb-4">
        <KanbanColumn title="Saved" count={6} icon="⭐" />
        <KanbanColumn title="Applied" count={0} icon="↗️" isEmpty />
        <KanbanColumn title="In Process" count={0} icon="🤝" />
      </div>
    </div>
  );
}

function KanbanColumn({ title, count, icon, isEmpty }: { title: string, count: number, icon: string, isEmpty?: boolean }) {
  return (
    <div className="w-[300px] shrink-0 flex flex-col bg-gray-50 rounded-xl p-3 border border-gray-100">
      <div className="flex justify-between items-center mb-4 px-2">
        <div className="flex items-center gap-2">
          <span>{icon}</span>
          <span className="font-semibold text-[14px] text-gray-900">{title}</span>
          <span className="bg-gray-200 text-gray-700 text-[11px] font-bold px-2 py-0.5 rounded-full">{count}</span>
        </div>
        <button><MoreHorizontal size={16} className="text-gray-400 hover:text-gray-600" /></button>
      </div>
      
      <div className="flex-1 overflow-y-auto space-y-3 pb-2">
        {isEmpty ? (
          <div className="h-full flex items-center justify-center text-[13px] text-gray-400 font-medium pb-20">
            Drop jobs here
          </div>
        ) : (
          <>
            <KanbanCard title="Technical Program Manager, Infrastructure" company="Figma" date="Yesterday" />
            <KanbanCard title="Principal Technical Program Manager" company="Roblox" date="Yesterday" />
            <KanbanCard title="Staff Technical Program Manager" company="Sentry" date="Yesterday" />
            <KanbanCard title="Staff Technical Product Manager" company="ASAPP" date="Today" />
            <KanbanCard title="Sr. Staff Technical Program Manager..." company="LinkedIn" date="Today" />
          </>
        )}
      </div>
    </div>
  );
}

function KanbanCard({ title, company, date }: { title: string, company: string, date: string }) {
  return (
    <div className="bg-white p-4 rounded-xl border border-gray-200 shadow-sm cursor-pointer hover:border-gray-300">
      <div className="flex gap-3 mb-4">
        <div className="w-8 h-8 rounded-lg bg-gray-100 shrink-0"></div>
        <div>
          <h4 className="text-[13px] font-semibold leading-snug text-gray-900 line-clamp-2">{title}</h4>
          <p className="text-[12px] text-gray-500 mt-1">{company}</p>
        </div>
      </div>
      <div className="flex items-center gap-1.5 text-[11px] text-gray-400">
        <Briefcase size={12} /> {date}
      </div>
    </div>
  );
}

// 4. DOCUMENTS VIEW
function DocumentsView() {
  return (
    <div className="p-8">
      <div className="flex items-center justify-between mb-8">
        <div className="flex items-center gap-2">
          <h2 className="text-xl font-semibold text-gray-900">Documents</h2>
          <Info size={16} className="text-gray-400" />
        </div>
        <div className="relative">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
          <input 
            type="text" 
            placeholder="Search files" 
            className="pl-9 pr-4 py-2 text-[13px] border border-gray-200 rounded-md focus:outline-none focus:border-gray-300 w-64 bg-gray-50"
          />
        </div>
      </div>

      <div className="flex justify-between items-center mb-6">
        <div className="flex gap-2">
          <TabButton label="CVs" active />
          <TabButton label="Documents" />
          <TabButton label="Call notes" />
          <TabButton label="Jack internal" />
        </div>
        <div className="flex gap-3 items-center">
           <div className="flex bg-gray-100 rounded-md p-0.5">
             <button className="p-1.5 bg-white shadow-sm rounded-sm"><Layout size={14} /></button>
             <button className="p-1.5 text-gray-500"><Layout size={14} className="rotate-90" /></button>
           </div>
           <button className="flex items-center gap-2 bg-gray-100 hover:bg-gray-200 text-gray-800 text-[13px] font-medium px-4 py-2 rounded-md transition-colors">
             <Plus size={16} /> Add file
           </button>
        </div>
      </div>

      <div className="flex gap-4 flex-wrap">
        <DocCard title="Search brief" tag="Jack internal" isSearch />
        <DocCard title="Nicholas Ng.pdf" tag="CV" subTag="Public" time="Updated 13h ago" />
      </div>
    </div>
  );
}

function TabButton({ label, active }: { label: string, active?: boolean }) {
  return (
    <button className={`px-4 py-1.5 text-[13px] font-medium rounded-full ${active ? 'bg-white border border-gray-200 shadow-sm text-gray-900' : 'text-gray-500 hover:bg-gray-100'}`}>
      {label}
    </button>
  );
}

function DocCard({ title, tag, subTag, time, isSearch }: { title: string, tag: string, subTag?: string, time?: string, isSearch?: boolean }) {
  return (
    <div className="bg-white border border-gray-200 p-5 rounded-xl w-[220px] flex flex-col hover:border-gray-300 cursor-pointer shadow-sm">
      <div className="flex justify-between items-start mb-4">
         <div className="w-10 h-10 rounded-lg bg-gray-50 border border-gray-100 flex items-center justify-center text-gray-400">
           {isSearch ? <Search size={20} /> : <FileText size={20} />}
         </div>
         {!isSearch && <button><MoreHorizontal size={16} className="text-gray-400" /></button>}
      </div>
      <div className="flex-1">
        <h4 className="text-[14px] font-semibold text-gray-900 mb-2 leading-snug line-clamp-2">{title}</h4>
        <div className="flex gap-2 items-center flex-wrap">
          <span className="text-[11px] font-medium text-gray-600 bg-gray-100 px-2 py-0.5 rounded">{tag}</span>
          {subTag && <span className="text-[11px] font-medium text-green-700 bg-green-50 px-2 py-0.5 rounded flex items-center gap-1"><CheckCircle2 size={10} /> {subTag}</span>}
        </div>
      </div>
      {time && (
        <div className="mt-6 text-[11px] text-gray-400 flex items-center gap-1.5">
          <Briefcase size={12} /> {time}
        </div>
      )}
    </div>
  );
}

// 5. COACHING VIEW
function CoachingView() {
  return (
    <div className="p-8">
      <div className="flex items-center justify-between mb-8">
        <div className="flex items-center gap-2">
          <h2 className="text-xl font-semibold text-gray-900">Coaching</h2>
          <Info size={16} className="text-gray-400" />
        </div>
      </div>

      <div className="flex gap-6 border-b border-gray-200 mb-8 overflow-x-auto">
        <CoachingTab label="General" icon={<Briefcase size={14} />} active />
        <CoachingTab label="Product" icon={<User size={14} />} />
        <CoachingTab label="Salary" icon={<Briefcase size={14} />} />
        <CoachingTab label="Consulting" icon={<Briefcase size={14} />} />
        <CoachingTab label="Mock interview" icon={<Briefcase size={14} />} />
        <CoachingTab label="Custom" icon={<User size={14} />} />
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
        <CoachingCard 
          title="Recover from a tough interview or rejection" 
          desc="Bad result? Turn it into one specific..."
        />
        <CoachingCard 
          title="Reflect on your job search progress" 
          desc="Mid-search check-in. What's working, what..."
        />
        <CoachingCard 
          title="Plan your next career move" 
          desc="Stuck deciding what's next? Map it out..."
        />
        <CoachingCard 
          title="Work through career anxiety" 
          desc="Feeling stuck, behind, or restless? Talk it..."
        />
        <CoachingCard 
          title="Get clarity on your career goals" 
          desc="What's your work personality? Find out..."
        />
      </div>
    </div>
  );
}

function CoachingTab({ label, icon, active }: { label: string, icon: React.ReactNode, active?: boolean }) {
  return (
    <div className={`flex items-center gap-2 pb-3 px-2 text-[13px] font-medium cursor-pointer border-b-2 transition-colors whitespace-nowrap ${active ? 'border-black text-gray-900' : 'border-transparent text-gray-500 hover:text-gray-800'}`}>
      {icon} {label}
    </div>
  );
}

function CoachingCard({ title, desc }: { title: string, desc: string }) {
  return (
    <div className="bg-white border border-gray-200 rounded-xl p-5 hover:border-gray-300 hover:shadow-sm transition-all cursor-pointer flex flex-col h-full">
      <div className="w-10 h-10 rounded-lg bg-gray-50 border border-gray-100 flex items-center justify-center text-gray-400 mb-4 shrink-0">
         <Layout size={20} />
      </div>
      <h3 className="text-[14px] font-semibold text-gray-900 mb-2 leading-snug">{title}</h3>
      <p className="text-[13px] text-gray-500 leading-relaxed mb-6 flex-1">{desc}</p>
      
      <div className="flex justify-end mt-auto">
        <span className="text-[13px] font-medium text-gray-600 group flex items-center gap-1 hover:text-gray-900">
          Begin <ChevronRight size={14} className="group-hover:translate-x-0.5 transition-transform" />
        </span>
      </div>
    </div>
  );
}
