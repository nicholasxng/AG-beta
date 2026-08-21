/**
 * Extracted SourcingEngine component.
 * Refactoring rationale: The Recruiters component was over 400 lines long and mixed
 * layout/presentation with this complex sub-domain state (the "Sourcing Engine" scanner).
 * Extracting this into its own file isolates the state management and improves readability.
 */
import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Globe, Search } from 'lucide-react';
import { JobMatch } from '../types';

interface SourcingEngineProps {
  onUpdateMatches: React.Dispatch<React.SetStateAction<JobMatch[]>>;
}

export default function SourcingEngine({ onUpdateMatches }: SourcingEngineProps) {
  // Crawl States
  const [scanInterval, setScanInterval] = useState('Daily');
  const [isWebScanning, setIsWebScanning] = useState(false);
  const [webScanStep, setWebScanStep] = useState(0);
  const [lastScanTime, setLastScanTime] = useState('12 minutes ago');

  const triggerWebCrawl = async () => {
    setIsWebScanning(true);
    setWebScanStep(1);
    await new Promise((r) => setTimeout(r, 700));
    setWebScanStep(2);
    await new Promise((r) => setTimeout(r, 700));
    setWebScanStep(3);
    await new Promise((r) => setTimeout(r, 750));
    setWebScanStep(4);
    await new Promise((r) => setTimeout(r, 650));
    setIsWebScanning(false);

    setLastScanTime('Just now');

    // Smoothly increment scores or refresh listings
    onUpdateMatches((prev) =>
      prev.map((m, idx) => ({
        ...m,
        matchScore: Math.min(100, m.matchScore + (idx === 0 ? 3 : 1)),
      })),
    );
  };

  return (
    <>
      {/* Sourcing Engine Controls & Live scan feedback */}
      <section className="bg-brand-surface-low border border-brand-outline-variant rounded-xl p-4 md:p-5 flex flex-col md:flex-row md:items-center justify-between gap-4 shadow-sm relative overflow-hidden">
        <div className="absolute top-0 right-0 w-32 h-32 bg-brand-primary/5 rounded-full blur-2xl pointer-events-none" />

        {/* Left indicators */}
        <div className="flex items-center gap-3.5">
          <div className="p-2.5 bg-brand-secondary-container/20 rounded-lg border border-brand-secondary/20">
            <Globe size={18} className="text-brand-secondary animate-pulse" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-xs font-extrabold uppercase tracking-widest text-brand-on-surface">
                Auto-Sourcing Agent
              </span>
              <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded px-1.5 text-[9px] font-bold uppercase tracking-wider text-brand-secondary bg-brand-secondary-container/10 border border-brand-secondary/35">
                <span className="w-1.5 h-1.5 rounded-full bg-brand-secondary animate-ping inline-block" />
                Active Monitoring
              </span>
            </div>
            <p className="text-xxs font-bold text-brand-on-surface-variant uppercase tracking-wider mt-1">
              Interval: {scanInterval} • Last crawl: {lastScanTime} • Next auto-scan in 3h 48m
            </p>
          </div>
        </div>

        {/* Action options */}
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex items-center gap-1.5 bg-brand-surface-lowest px-2 py-1.5 border border-brand-outline-variant rounded-lg">
            <span className="text-[10px] font-extrabold uppercase text-brand-on-surface-variant tracking-wider pl-1 font-sans">
              Freq:
            </span>
            <select
              value={scanInterval}
              onChange={(e) => setScanInterval(e.target.value)}
              className="text-xs font-bold text-brand-on-surface bg-transparent border-none outline-none pr-6 cursor-pointer focus:ring-0"
            >
              <option value="Real-time">Real-time Continuous</option>
              <option value="Every 4 Hours">Every 4 Hours</option>
              <option value="Daily">Daily (Recommended)</option>
              <option value="Weekly">Weekly Digest</option>
            </select>
          </div>

          <button
            onClick={triggerWebCrawl}
            disabled={isWebScanning}
            className="px-4 py-2.5 bg-brand-surface-lowest hover:bg-brand-surface-high border border-brand-outline hover:border-brand-on-surface text-brand-on-surface text-xs font-extrabold uppercase tracking-wider rounded-lg transition-all shadow-sm flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            <Search size={13} className="stroke-[2.5]" />
            Scan Web Now
          </button>
        </div>
      </section>

      {/* Crawl Simulation overlay block */}
      <AnimatePresence>
        {isWebScanning && (
          <motion.div
            initial={{ opacity: 0, scale: 0.98, height: 0 }}
            animate={{ opacity: 1, scale: 1, height: 'auto' }}
            exit={{ opacity: 0, scale: 0.98, height: 0 }}
            className="bg-brand-surface-lowest border border-brand-outline rounded-xl p-5 shadow-inner overflow-hidden flex flex-col gap-4 relative"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="animate-spin text-brand-primary shrink-0">
                  <Globe size={15} />
                </div>
                <span className="text-xs font-bold uppercase tracking-wider text-brand-on-surface">
                  Web Recruiter Crawl Initialized
                </span>
              </div>
              <span className="text-[10px] font-mono text-brand-on-surface-variant bg-brand-surface-high border border-brand-outline-variant px-2 py-0.5 rounded">
                Searching LinkedIn, Indeed, TechCrunch
              </span>
            </div>

            <div className="space-y-2 mt-1">
              <div
                className={`flex items-center gap-2 text-xs font-semibold ${webScanStep >= 1 ? 'text-brand-on-surface font-bold' : 'text-brand-on-surface-variant/40'}`}
              >
                <div className="w-4.5 h-4.5 bg-brand-surface border border-brand-outline-variant flex items-center justify-center rounded-full text-[10px] font-mono">
                  {webScanStep > 1 ? '✓' : '1'}
                </div>
                Polling tech job boards for roles matching Staff Systems Architect...
              </div>
              <div
                className={`flex items-center gap-2 text-xs font-semibold ${webScanStep >= 2 ? 'text-brand-on-surface font-bold' : 'text-brand-on-surface-variant/40'}`}
              >
                <div className="w-4.5 h-4.5 bg-brand-surface border border-brand-outline-variant flex items-center justify-center rounded-full text-[10px] font-mono">
                  {webScanStep > 2 ? '✓' : '2'}
                </div>
                Filtering postings by technical stack match (Kafka, Go, Python)...
              </div>
              <div
                className={`flex items-center gap-2 text-xs font-semibold ${webScanStep >= 3 ? 'text-brand-on-surface font-bold' : 'text-brand-on-surface-variant/40'}`}
              >
                <div className="w-4.5 h-4.5 bg-brand-surface border border-brand-outline-variant flex items-center justify-center rounded-full text-[10px] font-mono">
                  {webScanStep > 3 ? '✓' : '3'}
                </div>
                Calculating profile compatibility score and culture fit indexing...
              </div>
              <div
                className={`flex items-center gap-2 text-xs font-semibold ${webScanStep >= 4 ? 'text-brand-on-surface font-bold' : 'text-brand-on-surface-variant/40'}`}
              >
                <div className="w-4.5 h-4.5 bg-brand-surface border border-brand-outline-variant flex items-center justify-center rounded-full text-[10px] font-mono">
                  {webScanStep > 4 ? '✓' : '4'}
                </div>
                Syncing 3 high-probability leads to Curated Matches feed. Done!
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
