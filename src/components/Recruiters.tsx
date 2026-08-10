import React, { useState } from 'react';
import { motion } from 'motion/react';
import {
  Building,
  MapPin,
  TrendingUp,
  Clock,
  Calendar,
  DollarSign,
  Sparkles,
  CheckCircle,
  ChevronRight,
  ChevronLeft,
  XCircle,
  Terminal,
} from 'lucide-react';
import { JobMatch, Profile } from '../types';
import MissingInfoCard from './MissingInfoCard';
import SourcingEngine from './SourcingEngine';
import CompanyDeepDive from './recruiters/CompanyDeepDive';

interface RecruitersProps {
  matches: JobMatch[];
  profile: Profile;
  onUpdateMatches: React.Dispatch<React.SetStateAction<JobMatch[]>>;
  onUpdateProfile: React.Dispatch<React.SetStateAction<Profile>>;
  onPassToWriter?: (match: JobMatch) => void;
}

// ⚡ Bolt: Memoize ScoreGauge to prevent SVG recreation and layout recalculations on every scanning tick
const ScoreGauge = React.memo(({ score, isInterested = false }: { score: number; isInterested?: boolean }) => {
  const radius = 28;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (score / 100) * circumference;

  // PILOT 3: elite-fit glow — tertiary teal when interested (user acted = stronger
  // signal, per design contract), otherwise primary blue at score >= 90.
  const glowClass = isInterested
    ? 'glow-ring glow-ring--gauge glow-ring--tertiary'
    : score >= 90
      ? 'glow-ring glow-ring--gauge'
      : '';

  return (
    <div className={`relative w-16 h-16 flex items-center justify-center shrink-0 bg-brand-surface-lowest rounded-full border border-brand-outline-variant shadow-sm z-10 ${glowClass}`}>
      <svg className="absolute inset-0 w-full h-full -rotate-90">
        <circle
          r={radius}
          cx="32"
          cy="32"
          fill="transparent"
          stroke="var(--color-brand-surface-variant)"
          strokeWidth="3.5"
        />
        <motion.circle
          r={radius}
          cx="32"
          cy="32"
          fill="transparent"
          stroke="var(--color-brand-secondary)"
          strokeWidth="3.5"
          strokeDasharray={circumference}
          initial={{ strokeDashoffset: circumference }}
          animate={{ strokeDashoffset: offset }}
          transition={{ duration: 1 }}
        />
      </svg>
      <div className="flex flex-col items-center">
        <span className="text-lg font-bold font-mono text-brand-on-surface leading-none shrink-0">{score}</span>
        <span className="text-[8px] font-extrabold uppercase tracking-widest text-brand-secondary leading-none mt-1">
          FIT
        </span>
      </div>
    </div>
  );
});

export default function Recruiters({
  matches,
  profile,
  onUpdateMatches,
  onUpdateProfile,
  onPassToWriter,
}: RecruitersProps) {
  const [selectedMatchIndex, setSelectedMatchIndex] = useState(0);

  const selectedMatch = matches[selectedMatchIndex] || matches[0];

  const handleInterestToggle = () => {
    onUpdateMatches((prev) =>
      prev.map((m, idx) => {
        if (idx === selectedMatchIndex) {
          const updated = { ...m, isInterested: !m.isInterested };
          // If they checked interested, call callback to auto-guide to Resume Lab!
          if (updated.isInterested && onPassToWriter) {
            onPassToWriter(updated);
          }
          return updated;
        }
        return m;
      }),
    );
  };

  const handleDeclineMatch = () => {
    // Navigate to next index
    setSelectedMatchIndex((prev) => (prev + 1) % matches.length);
  };

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      className="p-4 md:p-8 max-w-(--size-container-max) mx-auto flex flex-col gap-8 custom-scrollbar h-full overflow-y-auto"
    >
      {/* Page Header */}
      <header className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-brand-outline-variant pb-6 shrink-0">
        <div>
          <div className="flex items-center gap-2 mb-1.5">
            <Sparkles size={16} className="text-brand-primary" />
            <span className="text-xs font-bold text-brand-primary uppercase tracking-wider">
              Recruiter Intelligence
            </span>
          </div>
          <h2 className="text-3xl md:text-5xl font-sans font-bold text-brand-on-surface tracking-tight">
            Curated Matches
          </h2>
          <p className="text-sm font-medium text-brand-on-surface-variant mt-1.5 max-w-2xl">
            Based on your latest portfolio update, we've identified {matches.length} high-probability roles. Review the
            insights below and indicate interest to proceed to writer assignment.
          </p>
        </div>

        {/* Carousel selector & count */}
        <div className="flex items-center gap-3 bg-brand-surface-low px-4 py-2 rounded-lg border border-brand-outline-variant shadow-sm shrink-0">
          <button
            onClick={() => setSelectedMatchIndex((prev) => (prev - 1 + matches.length) % matches.length)}
            className="p-1 hover:text-brand-primary transition-colors text-brand-on-surface-variant focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary rounded"
            aria-label="Previous match"
          >
            <ChevronLeft size={16} className="stroke-[2.5]" />
          </button>
          <div className="flex flex-col items-center select-none">
            <span className="text-xs font-bold text-brand-secondary">
              {selectedMatchIndex + 1} of {matches.length} matches
            </span>
            <span className="text-[10px] font-extrabold uppercase tracking-wider text-brand-on-surface-variant opacity-70">
              Browse Jobs
            </span>
          </div>
          <button
            onClick={() => setSelectedMatchIndex((prev) => (prev + 1) % matches.length)}
            className="p-1 hover:text-brand-primary transition-colors text-brand-on-surface-variant focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary rounded"
            aria-label="Next match"
          >
            <ChevronRight size={16} className="stroke-[2.5]" />
          </button>
        </div>
      </header>

      <SourcingEngine onUpdateMatches={onUpdateMatches} />

      {/* Bento Grid layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 flex-1 min-h-[450px]">
        {/* Primary Match Card (col span 8) */}
        <section className="glow-ring glow-ring--hero col-span-1 lg:col-span-8 bg-brand-surface rounded-xl border border-brand-outline-variant overflow-hidden relative shadow-sm flex flex-col justify-between">
          <div className="absolute top-0 right-0 w-64 h-64 bg-brand-primary-container/10 rounded-full blur-3xl pointer-events-none" />

          <div className="p-6 md:p-8 relative z-10 flex flex-col h-full gap-6">
            {/* Header info / Fit score */}
            <div className="flex justify-between items-start gap-4">
              <div>
                <div className="flex flex-wrap gap-1.5 mb-2.5">
                  <span className="px-2.5 py-0.5 bg-brand-primary-container/30 border border-brand-primary/20 text-brand-on-primary-container text-[10px] font-bold uppercase tracking-widest rounded">
                    Urgent Fill
                  </span>
                  <span className="px-2.5 py-0.5 bg-brand-surface-lowest border border-brand-outline-variant text-brand-on-surface-variant text-[10px] font-bold uppercase tracking-widest rounded select-none">
                    {selectedMatch?.location}
                  </span>
                </div>
                <h3 className="text-xl md:text-2xl font-bold font-sans text-brand-on-surface leading-tight mb-1">
                  {selectedMatch?.title}
                </h3>

                <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-brand-on-surface-variant">
                  <Building size={14} className="text-brand-on-surface-variant shrink-0" />
                  <span className="text-brand-on-surface font-bold shrink-0">{selectedMatch?.company}</span>
                  <span className="opacity-40">•</span>
                  <span className="font-mono">{selectedMatch?.salary}</span>
                </div>
              </div>

              <ScoreGauge score={selectedMatch?.matchScore || 85} isInterested={selectedMatch?.isInterested} />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 flex-1">
              {/* Why it fits card */}
              <div className="bg-brand-surface-lowest p-5 border border-brand-outline-variant rounded-xl shadow-inner flex flex-col gap-3">
                <div className="flex items-center gap-2 text-brand-primary border-b border-brand-outline-variant/30 pb-2 shrink-0">
                  <CheckCircle size={15} className="stroke-[2.5]" />
                  <h4 className="text-xs font-bold uppercase tracking-wider text-brand-on-surface">Why It Fits</h4>
                </div>
                <ul className="space-y-3 flex-1 overflow-y-auto custom-scrollbar">
                  {selectedMatch?.whyItFits.map((bullet, idx) => (
                    <li key={idx} className="flex gap-2.5 items-start">
                      <div className="w-1.5 h-1.5 rounded-full bg-brand-primary mt-1.5 shrink-0" />
                      <p className="text-xs font-semibold leading-relaxed text-brand-on-surface-variant">{bullet}</p>
                    </li>
                  ))}
                </ul>
              </div>

              {/* Missing Information / Context pitch Card */}
              <MissingInfoCard
                selectedMatch={selectedMatch}
                selectedMatchIndex={selectedMatchIndex}
                onUpdateMatches={onUpdateMatches}
                onUpdateProfile={onUpdateProfile}
              />
            </div>

            {/* Bottom primary button actions */}
            <div className="flex flex-col sm:flex-row items-center gap-4 mt-auto pt-6 border-t border-brand-outline-variant/30">
              <button
                onClick={handleInterestToggle}
                className={`w-full sm:w-auto px-8 py-3 rounded-lg font-bold text-xs uppercase tracking-widest flex items-center justify-center gap-2 shadow-sm transition-all duration-250 shrink-0 ${
                  selectedMatch?.isInterested
                    ? 'bg-brand-tertiary-container text-brand-on-tertiary-container border border-brand-tertiary/20'
                    : 'bg-brand-primary text-brand-on-primary hover:bg-brand-primary/95 hover:shadow-md'
                }`}
              >
                <CheckCircle size={14} className="stroke-[2.5]" />
                {selectedMatch?.isInterested ? 'Interested - Sent to Writer' : 'Interested - Pass to Writer'}
              </button>
              <button
                onClick={handleDeclineMatch}
                className="w-full sm:w-auto px-6 py-3 bg-transparent border border-brand-outline-variant text-[11px] font-bold uppercase tracking-wider text-brand-on-surface-variant hover:bg-brand-surface-bright rounded-lg transition-colors shrink-0"
              >
                Decline Match
              </button>
            </div>
          </div>
        </section>

        {/* Company insights side panel (col span 4) */}
        <CompanyDeepDive selectedMatch={selectedMatch} />
      </div>
    </motion.div>
  );
}
