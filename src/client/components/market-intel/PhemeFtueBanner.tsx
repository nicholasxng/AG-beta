import React, { useState, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Sparkles,
  X,
  RotateCcw,
  CheckCircle2,
} from 'lucide-react';

export interface PhemeFtueBannerProps {
  onSelectSampleTopic?: (topic: string) => void;
  storageKey?: string;
  className?: string;
}

const DEFAULT_STORAGE_KEY = 'ai_agy_pheme_ftue_dismissed';

interface PillarDetail {
  id: number;
  badge: string;
  title: string;
  shortDesc: string;
  fullTitle: string;
  tagClass: string;
  explanation: string;
  locationNote: string;
}

const PILLARS: PillarDetail[] = [
  {
    id: 1,
    badge: 'Ambient',
    title: 'Target Market Signals',
    shortDesc: 'Daily verified shifts at companies in your Search Brief (e.g. Stripe, Figma) synthesized into ≤5 scannable cards.',
    fullTitle: 'Pillar 1: Ambient Market Signals',
    tagClass: 'text-blue-700 dark:text-blue-300 bg-blue-100 dark:bg-blue-900/50',
    explanation:
      'Pheme autonomously scans SEC 8-K filings, tier-1 engineering blogs, and verified executive press releases matching your Target Companies. When an org reorganizes, adopts new tech stacks, or expands hiring velocity, you get a 1-sentence strategic takeaway.',
    locationNote: 'Surfaced in the Market Signal Cards section below.',
  },
  {
    id: 2,
    badge: 'On-Demand',
    title: 'Commission Missions',
    shortDesc: 'Type any employer, ATS compliance ruling, or tech trend. Pheme executes real-time multi-provider sweeps.',
    fullTitle: 'Pillar 2: Commission Custom Investigations',
    tagClass: 'text-indigo-700 dark:text-indigo-300 bg-indigo-100 dark:bg-indigo-900/50',
    explanation:
      'When you have an upcoming interview or need deep intel on vendor tools or ATS litigation, dispatch an on-demand mission. Pheme synthesizes multi-perspective findings with zero candidate PII leaks.',
    locationNote: 'Triggered via the Command Bar below or chatting directly with Atlas.',
  },
  {
    id: 3,
    badge: 'Interview Edge',
    title: 'Pre-Interview Cheat Sheets',
    shortDesc: 'Avoid dated interview traps, learn what tier-1 teams expect in 2026, and get exact talking points to impress hiring managers.',
    fullTitle: 'Pillar 3: Pre-Interview Cheat Sheets & Dossiers',
    tagClass: 'text-emerald-700 dark:text-emerald-300 bg-emerald-100 dark:bg-emerald-900/50',
    explanation:
      'Unlike generic summaries, Pheme structures every dossier into 4 actionable sections: The Standard, Modern Edge, Dated Habits & Red Flags, and Candidate Talking Hooks designed to answer tough interview questions.',
    locationNote: 'Delivered directly on the canvas as expandable playbook cards with verifiable citations.',
  },
];

const SAMPLE_INQUIRIES = [
  { label: '⚖️ Workday AI Lawsuit', topic: 'Workday AI Screening Litigation (Mobley v. Workday)' },
  { label: '☸️ Kubernetes FinOps', topic: 'Kubernetes FinOps & Cloud Unit Economics' },
  { label: '💳 Stripe Infra Expansion', topic: 'Hiring Trends in FinTech & Platform Teams' },
];

export const PhemeFtueBanner: React.FC<PhemeFtueBannerProps> = React.memo(
  function PhemeFtueBanner({
    onSelectSampleTopic,
    storageKey = DEFAULT_STORAGE_KEY,
    className = '',
  }) {
    const [isDismissed, setIsDismissed] = useState<boolean>(() => {
      try {
        return localStorage.getItem(storageKey) === 'true';
      } catch {
        return false;
      }
    });

    const [selectedPillar, setSelectedPillar] = useState<number | null>(null);

    const handleDismiss = useCallback(() => {
      setIsDismissed(true);
      try {
        localStorage.setItem(storageKey, 'true');
      } catch {
        // Storage access may be restricted
      }
    }, [storageKey]);

    const handleRestore = useCallback(() => {
      setIsDismissed(false);
      try {
        localStorage.removeItem(storageKey);
      } catch {
        // Storage access may be restricted
      }
    }, [storageKey]);

    const handleTogglePillar = useCallback((id: number) => {
      setSelectedPillar((prev) => (prev === id ? null : id));
    }, []);

    const activePillarDetail = selectedPillar ? PILLARS.find((p) => p.id === selectedPillar) : null;

    if (isDismissed) {
      return (
        <div
          data-testid="pheme-ftue-dismissed-bar"
          className={`flex items-center justify-between bg-blue-50/50 dark:bg-blue-950/20 border border-blue-200/50 dark:border-blue-900/30 rounded-xl px-4 py-2 text-xs transition-all ${className}`}
        >
          <div className="flex items-center gap-2 text-brand-on-surface-variant">
            <span className="w-2 h-2 rounded-full bg-blue-500 shrink-0" />
            <span>Pheme Guide dismissed. Monitoring your active Search Brief.</span>
          </div>
          <button
            type="button"
            onClick={handleRestore}
            className="text-xs font-semibold text-brand-primary hover:text-blue-700 dark:hover:text-blue-300 underline cursor-pointer inline-flex items-center gap-1 shrink-0"
          >
            <RotateCcw className="w-3 h-3" />
            <span>Re-open Guide</span>
          </button>
        </div>
      );
    }

    return (
      <AnimatePresence>
        <motion.section
          data-testid="pheme-ftue-banner"
          aria-label="Market Intelligence Introduction"
          initial={{ opacity: 0, y: -8 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -8 }}
          transition={{ duration: 0.2 }}
          className={`bg-gradient-to-br from-blue-50/90 via-white to-indigo-50/40 dark:from-blue-950/40 dark:via-brand-surface dark:to-indigo-950/20 border border-blue-200/80 dark:border-blue-900/60 rounded-2xl p-5 shadow-2xs space-y-4 ${className}`}
        >
          {/* Header Row */}
          <div className="flex items-start justify-between gap-3 flex-wrap sm:flex-nowrap">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-brand-primary text-white flex items-center justify-center font-bold shadow-sm shadow-blue-500/20 shrink-0">
                <Sparkles className="w-5 h-5" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="text-sm font-bold font-epilogue text-brand-on-surface tracking-tight">
                    Welcome to Market Intelligence
                  </h2>
                  <span className="text-[10px] font-bold text-blue-700 dark:text-blue-300 bg-blue-100 dark:bg-blue-900/50 px-2 py-0.5 rounded-full">
                    Pheme Guide
                  </span>
                </div>
                <p className="text-xs text-brand-on-surface-variant mt-0.5">
                  Pheme is your autonomous strategic analyst. Here is how she prepares you to win technical and executive interviews:
                </p>
              </div>
            </div>

            {/* Dismiss Button */}
            <button
              type="button"
              onClick={handleDismiss}
              aria-label="Got it, hide this"
              className="text-xs font-semibold text-brand-on-surface-variant hover:text-brand-on-surface px-3 py-1.5 rounded-lg hover:bg-black/5 dark:hover:bg-white/5 transition flex items-center gap-1 shrink-0 self-start sm:self-auto cursor-pointer"
            >
              <span>Got it, hide this</span>
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* 3 Pillar Feature Cards */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-1">
            {PILLARS.map((pillar) => {
              const isSelected = selectedPillar === pillar.id;

              return (
                <div
                  key={pillar.id}
                  data-testid={`pillar-card-${pillar.id}`}
                  onClick={() => handleTogglePillar(pillar.id)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      handleTogglePillar(pillar.id);
                    }
                  }}
                  className={`border rounded-xl p-3.5 transition-all cursor-pointer space-y-2 text-left group ${
                    isSelected
                      ? 'border-brand-primary bg-blue-50/60 dark:bg-blue-950/60 ring-2 ring-brand-primary/20 shadow-xs'
                      : 'border-blue-200/60 dark:border-blue-900/40 bg-white/80 dark:bg-brand-surface hover:border-brand-primary/50 hover:shadow-2xs'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="w-6 h-6 rounded-lg bg-blue-100 dark:bg-blue-950 text-brand-primary flex items-center justify-center text-xs font-bold">
                      {pillar.id}
                    </span>
                    <span className="text-[10px] font-medium text-brand-primary bg-blue-50 dark:bg-blue-950/50 px-1.5 py-0.5 rounded border border-blue-100 dark:border-blue-900">
                      {pillar.badge}
                    </span>
                  </div>
                  <h3 className="text-xs font-bold text-brand-on-surface group-hover:text-brand-primary transition-colors">
                    {pillar.title}
                  </h3>
                  <p className="text-[11px] text-brand-on-surface-variant leading-snug">
                    {pillar.shortDesc}
                  </p>
                </div>
              );
            })}
          </div>

          {/* Expandable Pillar Detail Callout */}
          {activePillarDetail && (
            <motion.div
              data-testid="pillar-detail-callout"
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              transition={{ duration: 0.18 }}
              className="bg-white dark:bg-brand-surface border border-blue-200 dark:border-blue-900 rounded-xl p-3.5 text-xs space-y-2 shadow-2xs"
            >
              <div className="flex items-center justify-between">
                <span className={`text-[10px] font-bold px-2 py-0.5 rounded ${activePillarDetail.tagClass}`}>
                  {activePillarDetail.fullTitle}
                </span>
                <button
                  type="button"
                  onClick={() => setSelectedPillar(null)}
                  className="text-brand-on-surface-variant hover:text-brand-on-surface text-xs font-medium cursor-pointer"
                >
                  ✕ Close preview
                </button>
              </div>
              <p className="text-brand-on-surface leading-relaxed">
                {activePillarDetail.explanation}
              </p>
              <div className="pt-1 flex items-center gap-1 text-[11px] text-brand-on-surface-variant italic">
                <CheckCircle2 className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                <span>{activePillarDetail.locationNote}</span>
              </div>
            </motion.div>
          )}

          {/* Quick Starter Prompts Footer */}
          <div className="pt-2 border-t border-blue-200/50 dark:border-blue-900/40 flex items-center justify-between gap-3 flex-wrap text-xs">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-[11px] font-semibold text-brand-on-surface-variant">
                Try a sample inquiry:
              </span>
              {SAMPLE_INQUIRIES.map((sample) => (
                <button
                  key={sample.label}
                  type="button"
                  onClick={() => onSelectSampleTopic?.(sample.topic)}
                  className="px-2.5 py-1 rounded-md bg-white dark:bg-brand-surface border border-blue-200 dark:border-brand-outline-variant hover:border-brand-primary text-brand-primary dark:text-blue-300 font-medium text-[11px] hover:bg-blue-50 dark:hover:bg-blue-950/40 transition shadow-2xs cursor-pointer"
                >
                  {sample.label}
                </button>
              ))}
            </div>

            <span className="text-[11px] text-brand-outline italic">
              Tip: You can also ask Atlas directly in the left conversation pane.
            </span>
          </div>
        </motion.section>
      </AnimatePresence>
    );
  }
);
