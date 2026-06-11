import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  Gauge, 
  MessageSquare, 
  Briefcase, 
  FileText, 
  HelpCircle, 
  LogOut, 
  Menu, 
  X, 
  Bell, 
  UserCircle, 
  Search, 
  ArrowUpRight,
  Headphones,
  CheckCircle2,
  Sparkles
} from 'lucide-react';

// Static assets/mock data
import { 
  INITIAL_PROFILE, 
  INITIAL_MESSAGES, 
  INITIAL_MATCHES, 
  ORIGINAL_RESUME_DATA 
} from './mockData';

// Subcomponents
import Dashboard from './components/Dashboard';
import Coach from './components/Coach';
import Recruiters from './components/Recruiters';
import ResumeLab from './components/ResumeLab';

// Shared interfaces
import { Profile, JobMatch, ResumeData, ResumeEdit } from './types';

import { AuthProvider, useAuth } from './hooks/useAuth';
import { SettingsProvider, useSettings } from './hooks/useSettings';
import { WorkflowStateProvider, useWorkflowState } from './hooks/useAgentWorkflow';
import { WorkflowUIProvider } from './hooks/useWorkflow';
import { googleSignIn } from './lib/auth';

function AppContent() {
  const [activeTab, setActiveTab] = useState<string>('Strategic Overview');
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  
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
  const [originalResume, setOriginalResume] = useState<ResumeData>(ORIGINAL_RESUME_DATA);

  // default tailored resume state loaded initially
  const [tailoredResume, setTailoredResume] = useState<ResumeData>({
    role: "Senior Frontend Engineer",
    company: "TechCorp Industries",
    period: "2020 - Present",
    bullets: [
      "Engineered scalable Single Page Applications (SPAs) utilizing React and Redux architecture for enterprise clients.",
      "Optimized core web vitals through code splitting and lazy loading, reducing Largest Contentful Paint (LCP) by 40% and improving time-to-interactive.",
      "Collaborated seamlessly with cross-functional backend engineering teams to design RESTful APIs.",
      "Mentored a pod of 3 junior developers, establishing CI/CD best practices and conducting rigorous code reviews."
    ]
  });

  // edits track state
  const [edits, setEdits] = useState<ResumeEdit[]>([
    {
      id: "c1",
      heading: "High Impact",
      text: 'Replaced passive "Developed web apps" with industry-standard terminology "Engineered SPAs".',
      originalText: "Developed web applications using React.",
      suggestedText: "Engineered scalable Single Page Applications (SPAs)",
      atsLogic: "Target JD heavily indexes for 'Single Page Applications' and 'Architecture'.",
      accepted: false
    },
    {
      id: "c2",
      heading: "Metrics Added",
      text: "Quantified performance improvements.",
      originalText: "Improved system performance and load times.",
      suggestedText: "reducing Largest Contentful Paint (LCP) by 40%",
      atsLogic: "Parsers prioritize numerical values associated with action verbs (reduced by 40%).",
      accepted: false
    },
    {
      id: "c3",
      heading: "Leadership",
      text: "Elevated management language to reflect modern agile team structures.",
      originalText: "Managed a team of 3 junior developers.",
      suggestedText: "Mentored a pod of 3 junior developers",
      atsLogic: "Senior roles require explicit demonstration of mentorship and procedural oversight (CI/CD).",
      accepted: false
    }
  ]);

  // Handle single edit acceptance
  const handleAcceptEdit = (id: string) => {
    setEdits(prev => prev.map(e => {
      if (e.id === id) return { ...e, accepted: true };
      return e;
    }));
    
    // Increment score briefly
    setProfile(prev => ({
      ...prev,
      readinessScore: Math.min(100, prev.readinessScore + 3)
    }));
  };

  // Handle single edit rejection
  const handleRejectEdit = (id: string, bulletIndex: number) => {
    // Revert that specific bullet to original
    const edit = edits.find(e => e.id === id);
    if (edit) {
      setTailoredResume(prev => {
        const updatedBullets = [...prev.bullets];
        if (updatedBullets[bulletIndex]) {
          updatedBullets[bulletIndex] = updatedBullets[bulletIndex].replace(edit.suggestedText, edit.originalText);
        }
        return { ...prev, bullets: updatedBullets };
      });
    }

    setEdits(prev => prev.filter(e => e.id !== id));
  };

  // Accept all drafts
  const handleAcceptAll = () => {
    setEdits(prev => prev.map(e => ({ ...e, accepted: true })));
    setProfile(prev => ({
      ...prev,
      readinessScore: Math.min(100, prev.readinessScore + 10)
    }));
  };

  // Reject all drafts
  const handleRejectAll = () => {
    // Revert all bullets to original values where edit was not accepted yet
    setTailoredResume(prev => {
      let updatedBullets = [...prev.bullets];
      edits.forEach((edit, idx) => {
        if (!edit.accepted && updatedBullets[idx]) {
          updatedBullets[idx] = updatedBullets[idx].replace(edit.suggestedText, edit.originalText);
        }
      });
      return { ...prev, bullets: updatedBullets };
    });

    setEdits([]);
  };

  // Real-time AI rewrite leveraging the server endpoint!
  const handleRetailor = async (jobTitle: string) => {
    try {
      const response = await fetch('/api/tailor/resume', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          originalResume: originalResume,
          jobTitle: jobTitle
        })
      });

      const data = await response.json();
      if (data.bullets) {
        setTailoredResume({
          role: data.role || jobTitle,
          company: data.company || originalResume.company,
          period: data.period || originalResume.period,
          bullets: data.bullets
        });
      }
      if (data.edits) {
        setEdits(data.edits.map((e: any) => ({ ...e, accepted: false })));
      }
    } catch (err) {
      console.error(err);
    }
  };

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

  const navItems = [
    { name: 'Strategic Overview', icon: Gauge },
    { name: 'Career Coach', icon: MessageSquare },
    { name: 'Recruiters', icon: Briefcase },
    { name: 'Resume Lab', icon: FileText }
  ];

  return (
    <div className="min-h-screen flex font-sans text-brand-on-background bg-brand-background selection:bg-brand-primary-container selection:text-brand-on-primary-container h-screen overflow-hidden">
      
      {/* 1. DESKTOP SIDEBAR NAVIGATION */}
      <aside className="hidden md:flex flex-col h-full w-64 bg-brand-surface border-r border-brand-outline-variant py-6 px-4 gap-4 fixed left-0 top-0 z-40 shrink-0">
        
        {/* Brand logo header */}
        <button 
          onClick={() => setActiveTab('Strategic Overview')}
          className="mb-6 px-3 flex flex-col gap-1 text-left w-full focus:outline-none hover:opacity-85 active:scale-[0.98] transition-all cursor-pointer"
        >
          <div className="flex items-center gap-1">
            <span className="text-2xl font-black text-brand-primary tracking-tight">CareerAgent</span>
          </div>
          <span className="text-[10px] font-bold text-brand-outline tracking-wider uppercase">
            Personal Career Suite
          </span>
        </button>

        {/* Tab logs links */}
        <nav className="flex-grow flex flex-col gap-1">
          <span className="text-[10px] font-bold text-brand-on-surface-variant uppercase tracking-widest px-3 mb-2 opacity-65">
            Agency Teams
          </span>

          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.name;

            return (
              <button
                key={item.name}
                onClick={() => {
                  setActiveTab(item.name);
                  setIsMobileMenuOpen(false);
                }}
                className={`flex items-center gap-3 px-3 py-3 rounded-lg text-xs font-bold uppercase tracking-wider text-left transition-all group ${
                  isActive 
                    ? 'bg-brand-primary-container text-brand-on-primary-container translate-x-1 shadow-[0_0_15px_rgba(223,161,41,0.15)] font-bold' 
                    : 'text-brand-on-surface-variant hover:bg-brand-surface-container/60 hover:text-brand-on-surface'
                }`}
              >
                <Icon 
                  size={16} 
                  className={`transition-colors shrink-0 ${
                    isActive ? 'text-brand-on-primary-container stroke-[2.5]' : 'text-brand-outline group-hover:text-brand-primary'
                  }`} 
                />
                {item.name}
              </button>
            );
          })}
        </nav>

        {/* Advisor CTA button */}
        <div className="mt-auto px-1 flex flex-col gap-3">
          <button className="w-full bg-brand-surface hover:bg-brand-surface-container border border-brand-outline-variant text-brand-on-surface hover:text-brand-primary font-bold text-xxs uppercase tracking-widest py-3 rounded-lg flex items-center justify-center gap-1.5 transition-colors shadow-sm">
            <span>Contact Advisor</span>
            <ArrowUpRight size={12} className="stroke-[2.5]" />
          </button>
          
          <hr className="border-brand-outline-variant/60" />

          {/* Footer guides */}
          <div className="flex flex-col gap-0.5">
            <a 
              href="#" 
              className="flex items-center gap-3 px-3 py-2 rounded-md text-[10px] uppercase tracking-wider font-bold text-brand-on-surface-variant hover:text-brand-primary hover:bg-brand-surface-low transition-colors"
            >
              <HelpCircle size={14} className="text-brand-outline shrink-0" />
              Help Center
            </a>
            <a 
              href="#" 
              className="flex items-center gap-3 px-3 py-2 rounded-md text-[10px] uppercase tracking-wider font-bold text-brand-on-surface-variant hover:text-brand-primary hover:bg-brand-surface-low transition-colors"
            >
              <LogOut size={14} className="text-brand-outline shrink-0" />
              Log Out
            </a>
          </div>
        </div>

      </aside>

      {/* 2. MOBILE TOP NAV BAR */}
      <nav className="md:hidden flex justify-between items-center w-full px-5 h-16 fixed top-0 bg-brand-surface border-b border-brand-outline-variant z-50 shadow-sm shrink-0">
        <button 
          onClick={() => {
            setActiveTab('Strategic Overview');
            setIsMobileMenuOpen(false);
          }}
          className="text-xl font-black text-brand-primary tracking-tight focus:outline-none cursor-pointer hover:opacity-85 transition-opacity"
        >
          CareerAgent
        </button>
        <div className="flex items-center gap-2">
          <button className="p-2 text-brand-on-surface-variant hover:text-brand-primary transition-colors">
            <Bell size={18} />
          </button>
          <button 
            onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
            className="p-2 text-brand-on-surface-variant hover:text-brand-primary transition-colors"
            aria-label="Toggle Menu"
          >
            {isMobileMenuOpen ? <X size={18} /> : <Menu size={18} />}
          </button>
        </div>
      </nav>

      {/* 3. MOBILE MENU SLIDEOUT */}
      <AnimatePresence>
        {isMobileMenuOpen && (
          <motion.div 
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            className="md:hidden fixed top-16 left-0 right-0 bg-brand-surface border-b border-brand-outline-variant z-40 p-4 shadow-lg shrink-0"
          >
            <div className="flex flex-col gap-1">
              <span className="text-[10px] font-bold text-brand-outline uppercase tracking-wider px-2 mb-2">Agency Navigation</span>
              {navItems.map((item) => {
                const Icon = item.icon;
                const isActive = activeTab === item.name;

                return (
                  <button
                    key={item.name}
                    onClick={() => {
                      setActiveTab(item.name);
                      setIsMobileMenuOpen(false);
                    }}
                    className={`flex items-center gap-3 px-3 py-2.5 rounded-lg text-xs font-bold uppercase tracking-wider text-left ${
                      isActive 
                        ? 'bg-brand-primary-container text-brand-on-primary-container' 
                        : 'text-brand-on-surface-variant hover:bg-brand-surface-container'
                    }`}
                  >
                    <Icon size={14} />
                    {item.name}
                  </button>
                );
              })}
              <hr className="my-2 border-brand-outline-variant" />
              <button className="w-full bg-brand-primary text-brand-on-primary font-bold text-xs uppercase tracking-wider py-2.5 rounded-lg mb-2">
                Contact Advisor
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* 4. MAIN WORKSPACE CONTENT WINDOW */}
      <div className="flex-grow flex flex-col md:ml-64 mt-16 md:mt-0 h-[calc(100vh-64px)] md:h-screen relative overflow-hidden bg-brand-surface">
        
        {/* Desktop interactive header actions */}
        <header className="hidden md:flex h-16 border-b border-brand-outline-variant bg-brand-surface-lowest items-center px-8 justify-between shrink-0">
          
          {/* Universal Commands Search */}
          <div className="relative w-64">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-brand-outline stroke-[2.5]" />
            <input 
              type="text" 
              placeholder="Search commands, jobs..." 
              className="w-full bg-brand-surface-low border border-brand-outline-variant rounded-lg pl-9 pr-3 py-1.5 text-xs text-brand-on-surface font-semibold placeholder:text-brand-on-surface-variant/40 focus:border-brand-primary focus:ring-0 outline-none transition-all shadow-inner"
            />
          </div>

          {/* User notifications/actions */}
          <div className="flex items-center gap-6 select-none shrink-0">
            <button 
              onClick={() => setActiveTab('Recruiters')}
              className="text-xs font-bold uppercase tracking-wider text-brand-on-surface-variant hover:text-brand-primary transition-colors cursor-pointer"
            >
              Find Jobs
            </button>
            <button 
              className="text-xs font-bold uppercase tracking-wider text-brand-on-surface-variant hover:text-brand-primary transition-colors cursor-pointer"
            >
              Settings
            </button>
            <div className="flex items-center gap-3.5 border-l border-brand-outline-variant/60 pl-6 shrink-0">
              <button className="text-brand-on-surface-variant hover:text-brand-primary transition-colors relative">
                <Bell size={18} />
                <span className="absolute top-0 right-0 w-2 h-2 bg-brand-secondary rounded-full animate-pulse" />
              </button>
              <button 
                onClick={() => setActiveTab('Strategic Overview')}
                className="text-brand-on-surface-variant hover:text-brand-primary transition-colors shrink-0"
              >
                {user ? (
                   <div className="w-6 h-6 rounded-full bg-brand-primary flex items-center justify-center text-[10px] text-brand-on-primary font-bold">
                     {user.displayName?.charAt(0) || <UserCircle size={20} />}
                   </div>
                ) : (
                   <UserCircle size={20} />
                )}
              </button>
            </div>
          </div>

        </header>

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
