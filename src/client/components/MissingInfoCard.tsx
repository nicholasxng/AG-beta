import React, { useState } from 'react';
import { HelpCircle, CheckCircle } from 'lucide-react';
import { JobMatch, Profile } from '../types';
import { calculateProfileReadiness } from '@/shared/lib/profileScorer';

interface MissingInfoCardProps {
  selectedMatch: JobMatch | undefined;
  selectedMatchIndex: number;
  onUpdateMatches: React.Dispatch<React.SetStateAction<JobMatch[]>>;
  onUpdateProfile: React.Dispatch<React.SetStateAction<Profile>>;
}

export default function MissingInfoCard({
  selectedMatch,
  selectedMatchIndex,
  onUpdateMatches,
  onUpdateProfile,
}: MissingInfoCardProps) {
  const [inputText, setInputText] = useState('');
  const [submittingResponse, setSubmittingResponse] = useState(false);

  const handleSubmitResponse = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inputText.trim() || !selectedMatch) return;

    setSubmittingResponse(true);
    await new Promise((resolve) => setTimeout(resolve, 600)); // Cinematic delay for AI indexing

    // Add skill dynamically based on text keywords
    const textLower = inputText.toLowerCase();
    let newSkillsFound: string[] = [];
    if (textLower.includes('webgl') || textLower.includes('three.js') || textLower.includes('3d')) {
      newSkillsFound.push('WebGL', 'Three.js');
    }
    if (textLower.includes('kubernetes') || textLower.includes('k8s') || textLower.includes('cluster')) {
      newSkillsFound.push('Kubernetes', 'Container Orch.');
    }
    if (textLower.includes('aws') || textLower.includes('security') || textLower.includes('cloud')) {
      newSkillsFound.push('Cloud Security', 'AWS IAM');
    }

    onUpdateMatches((prev) =>
      prev.map((m, idx) => {
        if (idx === selectedMatchIndex) {
          return {
            ...m,
            matchScore: Math.min(100, m.matchScore + 8),
            userResponse: inputText,
          };
        }
        return m;
      }),
    );

    if (newSkillsFound.length > 0) {
      onUpdateProfile((prev) => {
        const mergedSkills = [...prev.skills];
        newSkillsFound.forEach((s) => {
          if (!mergedSkills.includes(s)) mergedSkills.push(s);
        });
        // Use stored score if positive, otherwise fall back to computed readiness baseline
        const baseScore =
          prev.readinessScore && prev.readinessScore > 0
            ? prev.readinessScore
            : calculateProfileReadiness(prev);
        return {
          ...prev,
          skills: mergedSkills,
          readinessScore: Math.min(100, baseScore + 3),
        };
      });
    }

    setInputText('');
    setSubmittingResponse(false);
  };

  return (
    <div className="bg-brand-surface-lowest border border-brand-outline-variant rounded-xl p-5 relative overflow-hidden flex flex-col gap-3 shadow-inner">
      <div className="absolute left-0 top-0 bottom-0 w-1.5 bg-brand-secondary" />
      <div className="flex items-center gap-2 text-brand-secondary border-b border-brand-outline-variant/30 pb-2 shrink-0">
        <HelpCircle size={15} className="stroke-[2.5]" />
        <h4 className="text-xs font-bold uppercase tracking-wider text-brand-on-surface">Missing Information</h4>
      </div>

      {selectedMatch?.userResponse ? (
        <div className="flex-1 flex flex-col justify-center items-center text-center p-4">
          <CheckCircle className="text-brand-tertiary mb-2 shrink-0" size={20} />
          <span className="text-xs font-bold text-brand-on-surface">Response Recorded Successfully!</span>
          <p className="text-[10px] font-semibold text-brand-on-surface-variant font-medium mt-1 leading-normal italic bg-brand-surface-low border border-brand-outline-variant/55 px-2 py-1 rounded max-w-full truncate">
            "{selectedMatch.userResponse}"
          </p>
          <span className="text-[10px] font-bold text-brand-secondary uppercase mt-3 bg-brand-secondary-container/30 border border-brand-secondary/35 px-2.5 py-0.5 rounded-full shadow-sm">
            +8% Match Score applied
          </span>
        </div>
      ) : (
        <form onSubmit={handleSubmitResponse} className="flex-1 flex flex-col justify-between gap-4">
          <p className="text-[11px] font-bold text-brand-on-surface-variant leading-relaxed">
            We need a bit more context to strengthen the pitch:
          </p>

          <div className="bg-brand-surface border border-brand-outline-variant p-3 rounded-lg focus-within:border-brand-primary focus-within:ring-1 focus-within:ring-brand-primary transition-all flex flex-col gap-2 shadow-inner">
            <label className="block text-[11px] font-bold leading-normal text-brand-on-surface">
              {selectedMatch?.missingInfoQuestion}
            </label>
            <input
              type="text"
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              className="w-full bg-transparent border-none text-xs text-brand-on-surface font-semibold p-0 focus:ring-0 placeholder:text-brand-on-surface-variant/40 h-8 font-sans outline-none"
              placeholder="Type a brief response..."
            />
          </div>

          <button
            type="submit"
            disabled={submittingResponse || !inputText.trim()}
            className="w-full py-2 bg-brand-surface hover:bg-brand-surface-high border border-brand-outline-variant text-brand-on-surface font-bold text-xs uppercase tracking-wider transition-colors duration-150 rounded-lg flex items-center justify-center gap-1.5 disabled:opacity-55 disabled:cursor-not-allowed shadow-sm shrink-0"
          >
            {submittingResponse ? 'Saving Response...' : 'Submit Response'}
          </button>
        </form>
      )}
    </div>
  );
}
