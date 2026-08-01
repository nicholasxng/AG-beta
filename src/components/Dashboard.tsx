import React from 'react';
import { motion } from 'motion/react';
import {
  Gauge,
  Briefcase,
  FileText,
  Download,
  TrendingUp,
  CheckCircle,
  AlertTriangle,
  ChevronRight,
  UserCheck,
  MapPin,
  Clock,
  MapPinIcon,
  CircleCheck,
  Circle,
} from 'lucide-react';
import { Profile, JobMatch } from '../types';

interface DashboardProps {
  profile: Profile;
  matches: JobMatch[];
  onNavigate: (tab: string) => void;
}

export default function Dashboard({ profile, matches, onNavigate }: DashboardProps) {
  // Sort matches to find highest ones
  // ⚡ Bolt: Memoize sorted matches to prevent expensive O(n log n) recalculation on every re-render
  const activeMatches = React.useMemo(() => [...matches].sort((a, b) => b.matchScore - a.matchScore), [matches]);

  return (
    <motion.div
      initial={{ opacity: 0, y: 15 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0 }}
      className="p-4 md:p-8 max-w-(--size-container-max) mx-auto flex flex-col gap-8 custom-scrollbar h-full overflow-y-auto"
    >
      {/* Header */}
      <header className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h2 className="text-3xl md:text-5xl font-sans font-bold tracking-tight text-brand-on-surface">
            Welcome back, Alex.
          </h2>
          <p className="text-lg text-brand-on-surface-variant font-medium mt-1">
            Here is your Atlas Collective strategic overview for today.
          </p>
        </div>
        <div>
          <button className="flex items-center gap-2 px-4 py-2 border border-brand-outline rounded-lg font-bold text-xs uppercase tracking-wider text-brand-on-surface hover:bg-brand-surface-container transition-colors shadow-sm">
            <Download size={14} className="stroke-[2.5]" />
            Export Report
          </button>
        </div>
      </header>

      {/* Bento Grid */}
      <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-4 gap-6">
        {/* 1. Profile Readiness Gauge (Coach Status) - Spans 2 cols on wide screens */}
        <div className="md:col-span-2 bg-brand-surface rounded-xl border border-brand-outline-variant p-6 flex flex-col justify-between relative overflow-hidden group shadow-sm">
          {/* Ambient background decoration */}
          <div className="absolute -right-20 -top-20 w-64 h-64 bg-brand-primary-container/20 rounded-full blur-3xl group-hover:bg-brand-primary-container/30 transition-all duration-700" />

          <div className="relative z-10 flex justify-between items-start mb-4">
            <div>
              <div className="flex items-center gap-2 mb-1">
                <Gauge size={16} className="text-brand-primary" />
                <h3 className="text-xs font-bold tracking-wider uppercase text-brand-on-surface">Account Partner</h3>
              </div>
              <h4 className="text-2xl font-bold tracking-tight text-brand-on-surface">Profile Readiness</h4>
            </div>
            <div className="bg-brand-surface-container px-3 py-1 rounded-lg border border-brand-outline-variant">
              <span className="text-xs font-bold uppercase tracking-wider text-brand-secondary">Needs Review</span>
            </div>
          </div>

          <div className="relative z-10 mt-4 md:mt-8">
            <div className="flex justify-between items-end mb-2">
              <span className="text-4xl md:text-5xl font-bold text-brand-on-surface">{profile.readinessScore}%</span>
              <span className="text-xs font-bold tracking-wide text-brand-on-surface-variant mb-2 bg-brand-surface-low px-2 py-0.5 rounded border border-brand-outline-variant/35">
                3 action items pending
              </span>
            </div>

            {/* Elegant Progress Bar */}
            <div className="w-full h-2.5 bg-brand-surface-lowest rounded-full overflow-hidden border border-brand-outline-variant">
              <motion.div
                initial={{ width: 0 }}
                animate={{ width: `${profile.readinessScore}%` }}
                className="h-full bg-brand-primary rounded-full relative"
                transition={{ duration: 1 }}
              >
                <div className="absolute inset-0 bg-white/20 animate-pulse" />
              </motion.div>
            </div>

            {/* Verification Checklist */}
            <div className="mt-5 flex flex-wrap gap-2">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 bg-brand-surface-lowest border border-brand-outline-variant rounded-md text-xs font-bold text-brand-on-surface-variant">
                <CheckCircle size={14} className="text-brand-tertiary stroke-[2.5]" />
                Skills Updated
              </span>
              <span className="inline-flex items-center gap-1.5 px-3 py-1 bg-brand-surface-lowest border border-brand-primary-container/60 rounded-md text-xs font-bold text-brand-primary">
                <AlertTriangle size={14} className="animate-pulse" />
                Portfolio Missing
              </span>
            </div>
          </div>
        </div>

        {/* 2. Recruiter Job Matches (Span 1 col) */}
        <div className="bg-brand-surface rounded-xl border border-brand-outline-variant flex flex-col overflow-hidden shadow-sm">
          <div className="p-4 border-b border-brand-outline-variant bg-brand-surface-low flex justify-between items-center shrink-0">
            <div className="flex items-center gap-2">
              <Briefcase size={16} className="text-brand-primary" />
              <h3 className="text-xs font-bold tracking-wider uppercase text-brand-on-surface">Recruiters Found</h3>
            </div>
            <span className="bg-brand-primary-container/40 text-brand-on-primary-container px-2 py-0.5 rounded text-xxs font-bold uppercase tracking-wider">
              New
            </span>
          </div>

          <div className="p-4 flex-1 flex flex-col gap-4 overflow-y-auto max-h-[180px] custom-scrollbar">
            {activeMatches.slice(0, 2).map((match, i) => (
              <div
                key={match.id}
                onClick={() => onNavigate('Recruiters')}
                className="group cursor-pointer hover:border-brand-primary transition-all pb-3 last:pb-0 border-b last:border-0 border-brand-outline-variant/50"
              >
                <div className="flex justify-between items-start gap-1 mb-1">
                  <h4 className="text-sm font-bold text-brand-on-surface group-hover:text-brand-primary transition-colors line-clamp-1">
                    {match.title}
                  </h4>
                  <span className="text-xxs font-bold text-brand-secondary shrink-0">{match.matchScore}% Match</span>
                </div>
                <p className="text-xs text-brand-on-surface-variant mb-1.5">{match.company}</p>
                <div className="flex gap-1">
                  <span className="text-[10px] font-bold bg-brand-surface-lowest border border-brand-outline-variant px-1.5 py-0.5 rounded-sm text-brand-on-surface-variant">
                    {match.location}
                  </span>
                  <span className="text-[10px] font-bold bg-brand-surface-lowest border border-brand-outline-variant px-1.5 py-0.5 rounded-sm text-brand-on-surface-variant font-mono">
                    {match.salary.split(' ')[0]}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* 3. Resume Lab Drafts Pending (Span 1 col) */}
        <div
          onClick={() => onNavigate('Resume Lab')}
          className="bg-brand-surface rounded-xl border border-brand-outline-variant flex flex-col overflow-hidden relative group shadow-sm cursor-pointer hover:border-brand-primary transition-all"
        >
          <div className="p-4 border-b border-brand-outline-variant bg-brand-surface-low flex justify-between items-center z-10 shrink-0">
            <div className="flex items-center gap-2">
              <FileText size={16} className="text-brand-on-surface-variant" />
              <h3 className="text-xs font-bold tracking-wider uppercase text-brand-on-surface">Resume Lab</h3>
            </div>
          </div>
          <div className="p-6 flex-1 flex flex-col justify-center items-center text-center relative z-10">
            <div className="w-14 h-14 rounded-full bg-brand-surface-lowest border border-brand-outline-variant flex items-center justify-center mb-3 group-hover:border-brand-primary group-hover:bg-brand-primary-container/10 transition-all">
              <FileText
                size={24}
                className="text-brand-on-surface-variant group-hover:text-brand-primary transition-colors"
              />
            </div>
            <h4 className="text-lg font-bold text-brand-on-surface mb-0.5">2 Drafts Pending</h4>
            <p className="text-xxs font-bold uppercase tracking-wider text-brand-on-surface-variant mb-4">
              \"FinTech Target v2\" needs review
            </p>
            <button className="w-full bg-brand-surface-lowest border border-brand-outline-variant text-[11px] font-bold uppercase tracking-wider py-2.5 rounded-lg text-brand-on-surface group-hover:border-brand-primary group-hover:text-brand-primary transition-colors">
              Review Drafts
            </button>
          </div>
        </div>

        {/* 4. Timeline of Job Search Journey - Span Full Width */}
        <div className="md:col-span-3 lg:col-span-4 bg-brand-surface rounded-xl border border-brand-outline-variant p-6 shadow-sm">
          <div className="flex items-center gap-2 mb-6">
            <TrendingUp size={18} className="text-brand-on-surface-variant" />
            <h3 className="text-lg font-bold text-brand-on-surface">Journey Timeline</h3>
          </div>

          <div className="relative">
            {/* Horizontal connection line for desktop */}
            <div className="absolute top-[14px] left-0 w-full h-[1px] bg-brand-outline-variant z-0 hidden md:block" />

            <div className="flex flex-col md:flex-row justify-between gap-6 relative z-10">
              {/* Timeline Node 1 (Completed) */}
              <div className="flex md:flex-col items-center md:items-start gap-4 md:gap-2 flex-1">
                <div className="w-7 h-7 rounded-full bg-brand-tertiary-container border border-brand-tertiary flex items-center justify-center shrink-0 z-10 shadow-sm">
                  <span className="text-[10px] font-extrabold text-brand-on-tertiary-container">✓</span>
                </div>
                <div>
                  <h4 className="text-xs font-bold text-brand-on-surface uppercase tracking-wider">Onboarding</h4>
                  <p className="text-[10px] font-bold text-brand-on-surface-variant">Oct 12</p>
                </div>
              </div>

              {/* Timeline Node 2 (Completed) */}
              <div className="flex md:flex-col items-center md:items-start gap-4 md:gap-2 flex-1">
                <div className="w-7 h-7 rounded-full bg-brand-tertiary-container border border-brand-tertiary flex items-center justify-center shrink-0 z-10 shadow-sm">
                  <span className="text-[10px] font-extrabold text-brand-on-tertiary-container">✓</span>
                </div>
                <div>
                  <h4 className="text-xs font-bold text-brand-on-surface uppercase tracking-wider">Strategy Call</h4>
                  <p className="text-[10px] font-bold text-brand-on-surface-variant">Oct 15</p>
                </div>
              </div>

              {/* Timeline Node 3 (Active) */}
              <div className="flex md:flex-col items-center md:items-start gap-4 md:gap-2 flex-1">
                <div className="w-7 h-7 rounded-full bg-brand-surface border-2 border-brand-primary flex items-center justify-center shrink-0 z-10 relative">
                  <div className="w-2.5 h-2.5 rounded-full bg-brand-primary" />
                  <div className="absolute inset-0 rounded-full border border-brand-primary animate-ping opacity-25" />
                </div>
                <div>
                  <h4 className="text-xs font-bold text-brand-primary uppercase tracking-wider">
                    Profile Optimization
                  </h4>
                  <p className="text-[10px] font-bold text-brand-on-surface-variant">Current Stage</p>
                </div>
              </div>

              {/* Timeline Node 4 (Pending) */}
              <div className="flex md:flex-col items-center md:items-start gap-4 md:gap-2 flex-1">
                <div className="w-7 h-7 rounded-full bg-brand-surface-lowest border border-brand-outline-variant flex items-center justify-center shrink-0 z-10">
                  <div className="w-1.5 h-1.5 rounded-full bg-brand-outline-variant" />
                </div>
                <div>
                  <h4 className="text-xs font-bold text-brand-on-surface-variant uppercase tracking-wider">
                    Active Sourcing
                  </h4>
                  <p className="text-[10px] font-bold text-brand-on-surface-variant">Est. Nov 1</p>
                </div>
              </div>

              {/* Timeline Node 5 (Pending) */}
              <div className="flex md:flex-col items-center md:items-start gap-4 md:gap-2 flex-1">
                <div className="w-7 h-7 rounded-full bg-brand-surface-lowest border border-brand-outline-variant flex items-center justify-center shrink-0 z-10">
                  <div className="w-1.5 h-1.5 rounded-full bg-brand-outline-variant" />
                </div>
                <div>
                  <h4 className="text-xs font-bold text-brand-on-surface-variant uppercase tracking-wider">
                    Interviews
                  </h4>
                  <p className="text-[10px] font-bold text-brand-on-surface-variant">Pending</p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </motion.div>
  );
}
