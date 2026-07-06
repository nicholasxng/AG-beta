import React from 'react';
import { Search, Bell, UserCircle } from 'lucide-react';

interface HeaderProps {
  onNavigate: (tab: string) => void;
}

export default function Header({ onNavigate }: HeaderProps) {
  return (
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
          onClick={() => onNavigate('Recruiters')}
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
          <button
            aria-label="Notifications"
            className="text-brand-on-surface-variant hover:text-brand-primary transition-colors relative focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary rounded"
          >
            <Bell size={18} />
            <span className="absolute top-0 right-0 w-2 h-2 bg-brand-secondary rounded-full animate-pulse" />
          </button>
          <button 
            aria-label="User Profile"
            onClick={() => onNavigate('Strategic Overview')}
            className="text-brand-on-surface-variant hover:text-brand-primary transition-colors shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary rounded"
          >
            <UserCircle size={20} />
          </button>
        </div>
      </div>

    </header>
  );
}
