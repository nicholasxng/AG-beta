import React, { useState } from 'react';
import { AnimatePresence } from 'motion/react';

// Subcomponents
import Dashboard from './components/Dashboard';
import Coach from './components/Coach';
import Recruiters from './components/Recruiters';
import ResumeLab from './components/ResumeLab';

// Layout Components
import Sidebar from './components/layout/Sidebar';
import Header from './components/layout/Header';
import MobileNav from './components/layout/MobileNav';

// Hooks
import { useResumeEdits } from './hooks/useResumeEdits';

// Shared interfaces and mock data
import { Profile, JobMatch } from './types';
import { INITIAL_PROFILE, INITIAL_MESSAGES, INITIAL_MATCHES } from './mockData';

export default function App() {
  const [activeTab, setActiveTab] = useState<string>('Strategic Overview');
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  
  // App state
  const [profile, setProfile] = useState<Profile>(INITIAL_PROFILE);
  const [messages, setMessages] = useState(INITIAL_MESSAGES);
  const [matches, setMatches] = useState<JobMatch[]>(INITIAL_MATCHES);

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
        <main className="flex-1 overflow-hidden h-[calc(100%-64px)]">
          <AnimatePresence mode="wait">
            {renderContent()}
          </AnimatePresence>
        </main>

      </div>

    </div>
  );
}
