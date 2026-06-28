import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  FileText, 
  Settings, 
  Sparkles, 
  Cpu, 
  Check, 
  X, 
  TrendingUp, 
  CheckCircle2, 
  RefreshCw, 
  FileEdit,
  Flame,
  UserCheck,
  ChevronRight
} from 'lucide-react';
import { ResumeData, ResumeEdit } from '../types';

interface ResumeLabProps {
  originalResume: ResumeData;
  tailoredResume: ResumeData;
  edits: ResumeEdit[];
  onAcceptEdit: (id: string) => void;
  onRejectEdit: (id: string, bulletIndex: number) => void;
  onAcceptAll: () => void;
  onRejectAll: () => void;
  onRetailor: (jobTitle: string) => void;
}

export default function ResumeLab({ 
  originalResume, 
  tailoredResume, 
  edits, 
  onAcceptEdit, 
  onRejectEdit, 
  onAcceptAll, 
  onRejectAll,
  onRetailor
}: ResumeLabProps) {
  const [activeHighlight, setActiveHighlight] = useState<string | null>(null);
  const [jobInput, setJobInput] = useState("Senior Frontend Engineer");
  const [isTailoring, setIsTailoring] = useState(false);

  // Computed ATS Score based on accepted edits
  const totalEdits = edits.length;
  const acceptedEdits = edits.filter(e => e.accepted).length;
  // Starting at 92%, if you accept all it goes to 98% or 100%
  const atsScore = Math.floor(92 + (acceptedEdits / (totalEdits || 1)) * 8);

  const handleRetailorClick = async () => {
    setIsTailoring(true);
    await onRetailor(jobInput);
    setIsTailoring(false);
  };

  return (
    <motion.div 
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      className="flex-1 flex flex-col h-full overflow-hidden bg-brand-surface"
    >
      {/* Top action bar */}
      <header className="h-16 px-6 border-b border-brand-outline-variant shrink-0 bg-brand-surface/75 backdrop-blur-md z-10 flex justify-between items-center bg-brand-surface-lowest">
        <div className="flex items-center gap-4">
          <div className="flex items-center gap-3 border-r border-brand-outline-variant pr-4">
            <FileEdit size={18} className="text-brand-primary" />
            <div>
              <h1 className="text-sm font-bold uppercase tracking-wider text-brand-on-surface">Resume Lab Workspace</h1>
              <p className="text-xxs font-bold text-brand-on-surface-variant uppercase tracking-wider">Tailoring professional experience narratives</p>
            </div>
          </div>
          <div>
            <label className="cursor-pointer bg-brand-surface hover:bg-brand-surface-container border border-brand-outline-variant text-brand-on-surface hover:text-brand-primary px-3 py-1.5 rounded text-[10px] font-bold uppercase tracking-wider transition-colors inline-block">
              Upload PDF
              <input 
                aria-label="Upload resume"
                type="file" 
                accept=".pdf,.doc,.docx" 
                className="hidden" 
                onChange={(e) => {
                   if (e.target.files && e.target.files.length > 0) {
                      // Trigger a dummy load, as requested "we just need the feature working. don't actually put any data in yet."
                      console.log("Resume uploaded:", e.target.files[0].name);
                   }
                }}
              />
            </label>
          </div>
        </div>
        
        {/* Dynamic target job editor */}
        <div className="flex items-center gap-2">
          <span className="text-[10px] font-bold uppercase text-brand-on-surface-variant">Target Job:</span>
          <div className="flex gap-1 bg-brand-surface px-1.5 py-1 rounded-md border border-brand-outline-variant items-center">
            <input 
              aria-label="Job description URL or input"
              type="text" 
              value={jobInput} 
              onChange={(e) => setJobInput(e.target.value)}
              className="text-xs font-semibold text-brand-on-surface bg-transparent border-none p-0 outline-none w-44 focus:ring-0"
              placeholder="e.g. Senior Frontend Engineer"
            />
            <button 
              onClick={handleRetailorClick}
              disabled={isTailoring}
              className="p-1 hover:text-brand-primary text-brand-on-surface-variant transition-colors"
              title="Re-tailor with AI"
            >
              <RefreshCw size={12} className={`stroke-[2.5] ${isTailoring ? 'animate-spin text-brand-primary' : ''}`} />
            </button>
          </div>
        </div>
      </header>

      {/* Grid split pane */}
      <main className="flex-1 overflow-hidden grid grid-cols-1 lg:grid-cols-[1fr_1.6fr] p-6 gap-6 h-full">
        
        {/* LEFT PANE: Inactive Original Document */}
        <section className="hidden lg:flex flex-col bg-brand-surface-lowest border border-brand-outline-variant rounded-xl overflow-hidden shadow-sm relative">
          
          {/* Box Header */}
          <div className="bg-brand-surface-low border-b border-brand-outline-variant p-4 flex justify-between items-center shrink-0">
            <div className="flex items-center gap-2">
              <FileText size={16} className="text-brand-on-surface-variant" />
              <h2 className="text-sm font-bold text-brand-on-surface uppercase tracking-wider">Original Resume</h2>
            </div>
            <div className="flex items-center gap-2 bg-brand-surface border border-brand-outline-variant rounded-md px-2.5 py-0.5">
              <span className="text-[10px] font-bold title font-sans uppercase tracking-wider text-brand-on-surface-variant">Version:</span>
              <span className="text-[10px] font-bold uppercase tracking-wider text-brand-on-surface">v1.2 (Base)</span>
            </div>
          </div>

          {/* Content Canvas */}
          <div className="flex-1 overflow-y-auto p-8 custom-scrollbar leading-relaxed opacity-65 select-none font-sans">
            <div className="max-w-[500px] mx-auto flex flex-col gap-6">
              <div>
                <h3 className="text-md font-bold text-brand-on-surface mb-2 border-b border-brand-outline-variant pb-1.5 uppercase tracking-wider">Professional Experience</h3>
                <div className="mt-4">
                  <div className="flex justify-between items-baseline mb-1">
                    <h4 className="font-bold text-brand-on-surface text-sm">{originalResume.company}</h4>
                    <span className="text-[10px] font-bold uppercase tracking-wider text-brand-on-surface-variant">{originalResume.period}</span>
                  </div>
                  <div className="italic text-xs text-brand-on-surface-variant font-medium mb-3">{originalResume.role}</div>
                  
                  <ul className="list-disc pl-5 space-y-2 text-xs font-medium text-brand-on-surface-variant">
                    {originalResume.bullets.map((bullet, i) => (
                      <li key={i}>{bullet}</li>
                    ))}
                  </ul>
                </div>
              </div>
            </div>
          </div>

          <div className="absolute inset-0 bg-brand-surface-low/5 pointer-events-none" />
        </section>

        {/* RIGHT PANE: Interactive Tailored Version + Comments Rail */}
        <section className="flex flex-col lg:flex-row bg-brand-surface border border-brand-outline-variant rounded-xl overflow-hidden shadow-md border-t-2 border-t-brand-primary">
          
          {/* Tailored Bullet Editor area */}
          <div className="flex-1 flex flex-col bg-brand-surface-lowest relative">
            
            {/* Split Page Header */}
            <div className="bg-brand-surface border-b border-brand-outline-variant p-4 flex flex-wrap justify-between items-center shrink-0">
              <div className="flex items-center gap-3">
                <div className="p-2 bg-brand-primary-container/20 border border-brand-primary-container/40 rounded-lg">
                  <Cpu size={16} className="text-brand-primary" />
                </div>
                <div>
                  <h2 className="text-sm font-bold text-brand-on-surface uppercase tracking-wider leading-tight">Tailored Draft</h2>
                  <p className="text-[10px] font-bold text-brand-primary uppercase mt-0.5 tracking-wider">Target: {jobInput}</p>
                </div>
              </div>

              {/* ATS Widget Gauge */}
              <div className="flex items-center gap-3 bg-brand-surface-lowest border border-brand-outline-variant rounded-full px-4 py-1.5 shadow-sm">
                <span className="text-[10px] font-bold uppercase tracking-wider text-brand-on-surface-variant">ATS Match</span>
                <div className="flex items-center gap-2">
                  <div className="w-16 h-1.5 bg-brand-surface-variant rounded-full overflow-hidden">
                    <motion.div 
                      className="h-full bg-brand-secondary rounded-full"
                      animate={{ width: `${atsScore}%` }}
                    />
                  </div>
                  <span className="text-xs font-mono font-bold text-brand-secondary">{atsScore}%</span>
                </div>
              </div>
            </div>

            {/* Editable Content */}
            <div className="flex-1 overflow-y-auto p-6 md:p-8 custom-scrollbar leading-relaxed">
              <div className="max-w-[500px] mx-auto flex flex-col gap-6 font-sans">
                <div>
                  <h3 className="text-md font-bold text-brand-on-surface mb-2 border-b border-brand-outline-variant pb-1.5 uppercase tracking-wider">Professional Experience</h3>
                  
                  <div className="mt-4">
                    <div className="flex justify-between items-baseline mb-1">
                      <h4 className="font-bold text-brand-on-surface text-sm">{tailoredResume.company}</h4>
                      <span className="text-[10px] font-bold uppercase tracking-wider text-brand-primary">{tailoredResume.period}</span>
                    </div>
                    <div className="italic text-xs text-brand-on-surface-variant mb-4 font-semibold">{tailoredResume.role}</div>
                    
                    <ul className="list-disc pl-5 space-y-4 text-xs font-semibold text-brand-on-surface-variant">
                      {tailoredResume.bullets.map((bullet, i) => {
                        // Detect if this bullet corresponds to any edit highlight
                        const associatedEdit = edits.find(e => bullet.includes(e.suggestedText) && !e.accepted);
                        const isHighlighted = associatedEdit && activeHighlight === associatedEdit.id;

                        if (associatedEdit) {
                          // Split the text to highlight only the tailored part
                          const parts = bullet.split(associatedEdit.suggestedText);

                          return (
                            <li key={i} className="relative group">
                              <span className="text-brand-on-surface-variant">
                                {parts[0]}
                                <button 
                                  onMouseEnter={() => setActiveHighlight(associatedEdit.id)}
                                  onMouseLeave={() => setActiveHighlight(null)}
                                  onClick={() => onAcceptEdit(associatedEdit.id)}
                                  className={`cursor-pointer transition-all border-b border-dashed font-bold rounded px-1 transition-all focus:outline-none ${
                                    isHighlighted 
                                      ? 'bg-brand-primary-container/40 text-brand-primary border-brand-primary' 
                                      : 'bg-brand-secondary-container/20 text-brand-secondary border-brand-secondary/40 hover:bg-brand-secondary-container/40'
                                  }`}
                                >
                                  {associatedEdit.suggestedText}
                                </button>
                                {parts[1]}
                              </span>
                            </li>
                          );
                        }

                        return (
                          <li key={i} className="text-brand-on-surface-variant">
                            {bullet}
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                </div>
              </div>
            </div>

          </div>

          {/* AI Comments Rail */}
          <aside className="w-full lg:w-80 bg-brand-surface-low border-t lg:border-t-0 lg:border-l border-brand-outline-variant flex flex-col shrink-0">
            <div className="p-4 border-b border-brand-outline-variant bg-brand-surface-low sticky top-0 z-10 flex items-center justify-between shrink-0">
              <span className="text-xs font-bold uppercase tracking-wider text-brand-on-surface flex items-center gap-2">
                <Sparkles size={14} className="text-brand-primary" />
                AI Writer Edits
              </span>
              <span className="bg-brand-surface-variant text-brand-on-surface-variant text-[10px] uppercase tracking-widest font-extrabold px-2 py-0.5 rounded border border-brand-outline-variant">
                {edits.filter(e => !e.accepted).length} Updates
              </span>
            </div>

            <div className="flex-1 overflow-y-auto p-4 custom-scrollbar flex flex-col gap-4 max-h-[300px] lg:max-h-none">
              <AnimatePresence initial={false}>
                {edits.map(edit => {
                  const isHovered = activeHighlight === edit.id;
                  const borderClass = edit.heading === "High Impact" 
                    ? "border-l-brand-secondary" 
                    : edit.heading === "Metrics Added" 
                      ? "border-l-brand-primary" 
                      : "border-l-brand-tertiary";

                  const textHeadingClass = edit.heading === "High Impact"
                    ? "text-brand-secondary"
                    : edit.heading === "Metrics Added"
                      ? "text-brand-primary"
                      : "text-brand-tertiary";

                  return (
                    <motion.div 
                      key={edit.id}
                      initial={{ opacity: 0, scale: 0.95 }}
                      animate={{ opacity: 1, scale: 1 }}
                      exit={{ opacity: 0, height: 0 }}
                      onMouseEnter={() => setActiveHighlight(edit.id)}
                      onMouseLeave={() => setActiveHighlight(null)}
                      className={`bg-brand-surface-lowest border border-brand-outline-variant p-4 rounded-xl flex flex-col gap-3 relative transition-all duration-300 shadow-sm border-l-4 ${borderClass} ${
                        isHovered ? 'scale-[1.02] border-brand-primary/40' : ''
                      } ${edit.accepted ? 'opacity-40' : ''}`}
                    >
                      <div className="flex items-start justify-between">
                        <div className="flex items-center gap-2">
                          <span className={`text-[10px] font-bold uppercase tracking-wider ${textHeadingClass}`}>
                            {edit.heading}
                          </span>
                        </div>
                        {edit.accepted ? (
                          <span className="text-[10px] font-bold uppercase tracking-wider text-brand-tertiary flex items-center gap-1">
                            <Check size={10} className="stroke-[3]" /> Applied
                          </span>
                        ) : (
                          <div className="flex gap-1">
                            <button 
                              onClick={() => {
                                // find associated index
                                const idx = tailoredResume.bullets.findIndex(b => b.includes(edit.suggestedText));
                                onRejectEdit(edit.id, idx >= 0 ? idx : 0);
                              }}
                              className="p-1 hover:bg-brand-surface hover:text-brand-error rounded-md transition-colors text-brand-on-surface-variant focus-visible:ring-2 focus-visible:ring-brand-primary outline-none" aria-label="Reject suggestion"
                              title="Reject"
                            >
                              <X size={10} className="stroke-[3]" />
                            </button>
                            <button 
                              onClick={() => onAcceptEdit(edit.id)}
                              className="p-1 hover:bg-brand-surface hover:text-brand-tertiary rounded-md transition-colors text-brand-on-surface-variant focus-visible:ring-2 focus-visible:ring-brand-primary outline-none" aria-label="Apply suggestion"
                              title="Apply"
                            >
                              <Check size={10} className="stroke-[3]" />
                            </button>
                          </div>
                        )}
                      </div>
                      
                      <p className="text-xs font-semibold leading-relaxed text-brand-on-surface-variant">
                        {edit.text}
                      </p>

                      <div className="bg-brand-surface-low rounded-lg p-2.5 border border-brand-outline-variant/60">
                        <span className="text-[9px] font-bold text-brand-primary uppercase tracking-widest block mb-1">ATS Logic</span>
                        <p className="text-[10px] font-medium text-brand-on-surface-variant leading-normal">
                          {edit.atsLogic}
                        </p>
                      </div>
                    </motion.div>
                  );
                })}
              </AnimatePresence>

              {edits.length === 0 && (
                <div className="text-center py-8 text-xs font-bold text-brand-on-surface-variant bg-brand-surface rounded-xl p-4 border border-brand-outline-variant/40">
                  All recommendations integrated. ATS score fully optimized!
                </div>
              )}
            </div>

            {/* Action Footer */}
            <div className="p-4 border-t border-brand-outline-variant bg-brand-surface-low shrink-0 flex gap-2">
              <button 
                onClick={onRejectAll}
                disabled={edits.every(e => e.accepted)}
                className="flex-1 bg-brand-surface-lowest hover:bg-brand-surface-high border border-brand-outline-variant text-brand-on-surface hover:text-brand-brand-on-surface duration-150 transition-colors rounded-lg py-2.5 text-xs font-bold uppercase tracking-wider disabled:opacity-50 disabled:cursor-not-allowed"
              >
                Reject All
              </button>
              <button 
                onClick={onAcceptAll}
                disabled={edits.every(e => e.accepted)}
                className="flex-1 bg-brand-primary-container text-brand-on-primary-container hover:bg-brand-primary hover:text-brand-on-primary transition-all duration-150 rounded-lg py-2.5 text-xs font-bold uppercase tracking-wider shadow-sm disabled:opacity-50 disabled:cursor-not-allowed"
              >
                Accept Draft
              </button>
            </div>
          </aside>

        </section>

      </main>
    </motion.div>
  );
}
