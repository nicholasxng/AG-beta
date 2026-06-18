import React, { useState } from 'react';
import { AnimatePresence } from 'motion/react';
import { Briefcase } from 'lucide-react';

// Subcomponents
import Dashboard from './components/Dashboard';
import Coach from './components/Coach';
import Recruiters from './components/Recruiters';
import ResumeLab from './components/ResumeLab';
import { OnboardingModal } from './components/OnboardingModal';

// Layout Components
import Sidebar from './components/layout/Sidebar';
import Header from './components/layout/Header';
import MobileNav from './components/layout/MobileNav';

// Hooks
import { useResumeEdits } from './hooks/useResumeEdits';

// Shared interfaces and mock data
import { Profile, JobMatch } from './types';
import { INITIAL_PROFILE, INITIAL_MESSAGES, INITIAL_MATCHES } from './mockData';

import { AuthProvider, useAuth } from './hooks/useAuth';
import { SettingsProvider, useSettings } from './hooks/useSettings';
import { WorkflowStateProvider, useWorkflowState } from './hooks/useAgentWorkflow';
import { WorkflowUIProvider } from './hooks/useWorkflow';
import { googleSignIn } from './lib/auth';

function AppContent() {
  const [activeTab, setActiveTab] = useState<string>('Strategic Overview');
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [showOnboarding, setShowOnboarding] = useState(false);
  
  // Auth and settings state
  const { user, setUser, setToken, isAuthLoading, setIsAuthLoading, error: authError, setAuthError } = useAuth();
  
  const handleLogin = () => {
    if (isAuthLoading) return;
    const signInPromise = googleSignIn();
    setAuthError(null);
    setIsAuthLoading(true);
    signInPromise.then(result => {
      if (result) {
        setUser(result.user);
        setToken(result.accessToken);
      }
      setIsAuthLoading(false);
    }).catch((err: any) => {
      console.error(err);
      setIsAuthLoading(false);
      setAuthError("Wait... sign-in modal closed or failed.");
    });
  };

  // App state
  const [profile, setProfile] = useState<Profile>(INITIAL_PROFILE);
  const [messages, setMessages] = useState(INITIAL_MESSAGES);
  const [matches, setMatches] = useState<JobMatch[]>(INITIAL_MATCHES);
  
  const { workflowThreadId, setWorkflowThreadId } = useWorkflowState();

  React.useEffect(() => {
    if (user && !workflowThreadId) {
      setShowOnboarding(true);
    }
  }, [user, workflowThreadId]);

  const handleOnboardingComplete = (threadId: string, userProfile?: any) => {
    setWorkflowThreadId(threadId);
    if (userProfile) {
      setProfile((prev) => ({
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
    setActiveTab('Career Coach');
  };

  // Resume editing state and handlers
  const {
    originalResume,
    tailoredResume,
    edits,
    handleAcceptEdit,
    handleRejectEdit,
    handleAcceptAll,
    handleRejectAll,
    handleRetailor
  } = useResumeEdits(setProfile);

  // Render correct panel
  const renderContent = () => {
    switch (activeTab) {
      case 'Strategic Overview':
        return (
          <Dashboard 
            profile={profile} 
            matches={matches} 
            onNavigate={(tab) => setActiveTab(tab)} 
          />
        );
      case 'Career Coach':
        return (
          <Coach 
            profile={profile} 
            onUpdateProfile={setProfile} 
            messages={messages} 
            onUpdateMessages={setMessages} 
          />
        );
      case 'Recruiters':
        return (
          <Recruiters 
            matches={matches} 
            profile={profile} 
            onUpdateMatches={setMatches} 
            onUpdateProfile={setProfile} 
            onPassToWriter={async (match) => {
              setActiveTab('Resume Lab');
              await handleRetailor(match.title);
            }}
          />
        );
      case 'Resume Lab':
        return (
          <ResumeLab 
            originalResume={originalResume} 
            tailoredResume={tailoredResume} 
            edits={edits} 
            onAcceptEdit={handleAcceptEdit} 
            onRejectEdit={handleRejectEdit} 
            onAcceptAll={handleAcceptAll} 
            onRejectAll={handleRejectAll} 
            onRetailor={handleRetailor} 
          />
        );
      default:
        return <Dashboard profile={profile} matches={matches} onNavigate={setActiveTab} />;
    }
  };

  return (
    <div className="min-h-screen flex font-sans text-brand-on-background bg-brand-background selection:bg-brand-primary-container selection:text-brand-on-primary-container h-screen overflow-hidden">
      
      {/* 1. DESKTOP SIDEBAR NAVIGATION */}
      <Sidebar activeTab={activeTab} onNavigate={setActiveTab} />

      {/* 2 & 3. MOBILE TOP NAV BAR & SLIDEOUT */}
      <MobileNav 
        activeTab={activeTab} 
        onNavigate={setActiveTab} 
        isOpen={isMobileMenuOpen} 
        setIsOpen={setIsMobileMenuOpen} 
      />

      {/* 4. MAIN WORKSPACE CONTENT WINDOW */}
      <div className="flex-grow flex flex-col md:ml-64 mt-16 md:mt-0 h-[calc(100vh-64px)] md:h-screen relative overflow-hidden bg-brand-surface">
        
        {/* Desktop interactive header actions */}
        <Header onNavigate={setActiveTab} />

        {/* Tab Canvas Area */}
        <main className="flex-1 overflow-hidden h-[calc(100%-64px)] relative">
          {(!user && activeTab === 'Strategic Overview') && (
            <div className="absolute inset-0 bg-brand-surface/80 backdrop-blur-sm z-50 flex items-center justify-center p-4">
               <div className="bg-brand-surface-low border border-brand-outline-variant p-8 rounded-xl max-w-md w-full text-center shadow-xl">
                 <div className="mx-auto w-16 h-16 bg-brand-primary-container rounded-2xl flex items-center justify-center mb-6">
                    <Briefcase className="w-8 h-8 text-brand-on-primary-container" />
                 </div>
                 <h2 className="text-2xl font-bold mb-2 text-brand-on-surface">Agentic Recruiting</h2>
                 <p className="text-sm text-brand-on-surface-variant mb-8">Authenticate with Google to begin importing your profile, jobs, and resume data.</p>
                 <button 
                   onClick={handleLogin}
                   disabled={isAuthLoading}
                   className="w-full flex items-center justify-center gap-3 bg-brand-surface border border-brand-outline-variant px-6 py-3 rounded-lg text-brand-on-surface font-bold text-sm hover:bg-brand-surface-container transition-colors disabled:opacity-50"
                 >
                   {isAuthLoading ? 'Authenticating...' : 'Sign in with Google'}
                 </button>
               </div>
            </div>
          )}
          <AnimatePresence mode="wait">
            {renderContent()}
          </AnimatePresence>

          <AnimatePresence>
            {showOnboarding && (
              <OnboardingModal 
                onClose={() => setShowOnboarding(false)} 
                onComplete={handleOnboardingComplete} 
              />
            )}
          </AnimatePresence>
        </main>

      </div>

    </div>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <SettingsProvider>
        <WorkflowStateProvider>
          <WorkflowUIProvider>
            <AppContent />
          </WorkflowUIProvider>
        </WorkflowStateProvider>
      </SettingsProvider>
    </AuthProvider>
  );
}
