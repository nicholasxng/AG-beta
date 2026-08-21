/**
 * AppSidebar - A dedicated sidebar navigation component.
 *
 * Refactoring rationale: Extracted from AppShell.tsx to improve
 * readability and enforce single responsibility. Isolating the sidebar
 * layout simplifies the main application shell.
 */
import React from 'react';
import { Layout, Inbox, User as UserIcon, Users, Briefcase, FileText } from 'lucide-react';
import { NavItem } from '../sidebar/NavItem';
import { RecentJobItem } from '../sidebar/RecentJobItem';
import type { User } from 'firebase/auth';

// Using the same ViewState union as AppShell to keep navigation type-safe
export type ViewState = 'inbox' | 'profile' | 'jobs' | 'documents' | 'partner';

interface AppSidebarProps {
  user: User | null;
  activeView: ViewState;
  handleNavClick: (view: string) => void;
  handleLogout: () => void;
  handleResetProfile: () => void;
}

export function AppSidebar({
  user,
  activeView,
  handleNavClick,
  handleLogout,
  handleResetProfile,
}: AppSidebarProps) {
  return (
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
          icon={UserIcon}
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
  );
}
