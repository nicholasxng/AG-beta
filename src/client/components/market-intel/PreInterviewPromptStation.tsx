import React from 'react';
import { Sparkles, RefreshCw } from 'lucide-react';
import type { UseResearchMissionReturn } from '../../hooks/useResearchMission';

/**
 * PreInterviewPromptStation isolates the inline prompt station form
 * for generating new 4-part Pre-Interview Tactical Cheat Sheets.
 */
interface PreInterviewPromptStationProps {
  isSection3PromptOpen: boolean;
  setIsSection3PromptOpen: React.Dispatch<React.SetStateAction<boolean>>;
  section3InputRef: React.RefObject<HTMLInputElement | null>;
  section3Topic: string;
  setSection3Topic: React.Dispatch<React.SetStateAction<string>>;
  handleCommissionQuickTopic: (topic: string, origin: 'section2' | 'section3') => void;
  targetCompanies: string[];
  activeMissionOrigin: 'section2' | 'section3' | null;
  researchMission: UseResearchMissionReturn;
}

export const PreInterviewPromptStation: React.FC<PreInterviewPromptStationProps> = ({
  isSection3PromptOpen,
  setIsSection3PromptOpen,
  section3InputRef,
  section3Topic,
  setSection3Topic,
  handleCommissionQuickTopic,
  targetCompanies,
  activeMissionOrigin,
  researchMission,
}) => {
  if (!isSection3PromptOpen) return null;

  return (
    <div
      data-testid="section3-inline-prompt-station"
      className="p-4 rounded-xl border border-blue-200 dark:border-blue-900 bg-white dark:bg-brand-surface shadow-2xs space-y-3"
    >
      <div className="flex items-start justify-between gap-2">
        <div>
          <h3 className="text-xs font-bold uppercase tracking-wider text-brand-on-surface font-epilogue flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5 text-brand-primary" />
            <span>Who is your next call with?</span>
          </h3>
          <p className="text-xs text-brand-on-surface-variant mt-0.5">
            Enter a company or interview domain to generate a tailored 4-part tactical cheat sheet.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setIsSection3PromptOpen(false)}
          className="text-brand-on-surface-variant hover:text-brand-on-surface text-xs font-medium cursor-pointer"
        >
          Cancel
        </button>
      </div>

      <div className="flex items-center gap-2">
        <input
          ref={section3InputRef}
          type="text"
          placeholder="e.g. Anthropic, Stripe, Figma, or Senior Distributed Systems..."
          value={section3Topic}
          onChange={(e) => setSection3Topic(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && section3Topic.trim()) {
              handleCommissionQuickTopic(section3Topic, 'section3');
            }
          }}
          className="flex-1 text-xs px-3.5 py-2.5 rounded-lg border border-brand-outline-variant bg-brand-surface-low/50 dark:bg-brand-surface focus:outline-none focus:border-brand-primary text-brand-on-surface placeholder:text-brand-on-surface-variant/60"
        />
        <button
          type="button"
          disabled={
            !section3Topic.trim() ||
            (researchMission.isLoading && activeMissionOrigin === 'section3') ||
            (activeMissionOrigin === 'section2' && (researchMission.isLoading || researchMission.isPolling))
          }
          onClick={() => handleCommissionQuickTopic(section3Topic, 'section3')}
          className="h-9 px-3.5 py-2 rounded-lg bg-brand-primary hover:bg-blue-700 text-white text-xs font-semibold shadow-2xs inline-flex items-center gap-1.5 transition-all disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer shrink-0"
        >
          {researchMission.isLoading && activeMissionOrigin === 'section3' ? (
            <>
              <RefreshCw className="w-3.5 h-3.5 animate-spin text-white" />
              <span>Synthesizing Cheat Sheet...</span>
            </>
          ) : (
            <>
              <Sparkles className="w-3.5 h-3.5" />
              <span>Generate Cheat Sheet</span>
            </>
          )}
        </button>
      </div>

      {targetCompanies && targetCompanies.length > 0 && (
        <div className="flex items-center gap-1.5 flex-wrap pt-0.5">
          <span className="text-[10px] font-bold text-brand-on-surface-variant uppercase tracking-wider">
            From Your Pipeline:
          </span>
          {targetCompanies.map((company) => (
            <button
              key={company}
              type="button"
              disabled={
                (researchMission.isLoading && activeMissionOrigin === 'section3') ||
                (activeMissionOrigin === 'section2' && (researchMission.isLoading || researchMission.isPolling))
              }
              onClick={() => handleCommissionQuickTopic(`Interview prep for ${company}`, 'section3')}
              className="px-2.5 py-1 rounded-md bg-brand-surface-low dark:bg-brand-surface hover:bg-blue-50 dark:hover:bg-blue-950/40 border border-brand-outline-variant text-brand-on-surface hover:text-brand-primary text-[11px] font-semibold transition cursor-pointer shadow-2xs disabled:opacity-50 disabled:cursor-not-allowed"
            >
              + Prep for {company}
            </button>
          ))}
        </div>
      )}
    </div>
  );
};
