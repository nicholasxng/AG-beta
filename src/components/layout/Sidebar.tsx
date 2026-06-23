import React from 'react';
import { 
  Gauge, 
  MessageSquare, 
  Briefcase, 
  FileText, 
  HelpCircle, 
  LogOut, 
  ArrowUpRight 
} from 'lucide-react';

export const NAV_ITEMS = [
  { name: 'Strategic Overview', icon: Gauge },
  { name: 'Career Coach', icon: MessageSquare },
  { name: 'Recruiters', icon: Briefcase },
  { name: 'Resume Lab', icon: FileText }
];

interface SidebarProps {
  activeTab: string;
  onNavigate: (tab: string) => void;
}

export default function Sidebar({ activeTab, onNavigate }: SidebarProps) {
  return (
    <aside className="hidden md:flex flex-col h-full w-64 bg-brand-surface border-r border-brand-outline-variant py-6 px-4 gap-4 fixed left-0 top-0 z-40 shrink-0">
      
      {/* Brand logo header */}
      <button 
        onClick={() => onNavigate('Strategic Overview')}
        className="mb-6 px-3 py-1 flex flex-col gap-1 text-left w-full focus:outline-none hover:opacity-85 active:scale-[0.98] transition-all cursor-pointer focus-visible:ring-2 focus-visible:ring-brand-primary rounded"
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

        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.name;

          return (
            <button
              key={item.name}
              onClick={() => onNavigate(item.name)}
              className={`flex items-center gap-3 px-3 py-3 rounded-lg text-xs font-bold uppercase tracking-wider text-left transition-all group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary ${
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
        <button className="w-full bg-brand-surface hover:bg-brand-surface-container border border-brand-outline-variant text-brand-on-surface hover:text-brand-primary font-bold text-xxs uppercase tracking-widest py-3 rounded-lg flex items-center justify-center gap-1.5 transition-colors shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary">
          <span>Contact Advisor</span>
          <ArrowUpRight size={12} className="stroke-[2.5]" />
        </button>
        
        <hr className="border-brand-outline-variant/60" />

        {/* Footer guides */}
        <div className="flex flex-col gap-0.5">
          <a 
            href="#" 
            className="flex items-center gap-3 px-3 py-2 rounded-md text-[10px] uppercase tracking-wider font-bold text-brand-on-surface-variant hover:text-brand-primary hover:bg-brand-surface-low transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary"
          >
            <HelpCircle size={14} className="text-brand-outline shrink-0" />
            Help Center
          </a>
          <a 
            href="#" 
            className="flex items-center gap-3 px-3 py-2 rounded-md text-[10px] uppercase tracking-wider font-bold text-brand-on-surface-variant hover:text-brand-primary hover:bg-brand-surface-low transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary"
          >
            <LogOut size={14} className="text-brand-outline shrink-0" />
            Log Out
          </a>
        </div>
      </div>

    </aside>
  );
}
