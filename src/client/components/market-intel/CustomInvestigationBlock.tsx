/**
 * CustomInvestigationBlock.tsx
 * Extracted from MarketIntelView.tsx to enforce single responsibility and simplify the main layout.
 * This component renders the input, prompt archetypes, suggested topics, in-progress state,
 * and inline result for the "Section 2" Custom Investigation flow.
 */
import React from 'react';
import { Target, Plus, RefreshCw, ChevronRight } from 'lucide-react';
import { PreInterviewDossierCard } from './PreInterviewDossierCard';
import type { IntelligenceDossier, DownstreamAction } from '../../types/marketIntel';
import type { UseResearchMissionReturn } from '../../hooks/useResearchMission';

const PROMPT_ARCHETYPES = [
  {
    icon: '🏢',
    label: 'Interview Prep',
    pattern: '[Company] + [Role]',
    fill: 'Interview prep for ',
  },
  {
    icon: '⚡',
    label: 'Tech Stack & Headwinds',
    pattern: '[Company]',
    fill: 'Tech stack, headwinds, and architecture for ',
  },
  {
    icon: '⚠️',
    label: 'Dated Habits & Traps',
    pattern: '[Domain / Framework]',
    fill: '2026 modern edge vs dated traps for ',
  },
];

export interface CustomInvestigationBlockProps {
  inputRef: React.RefObject<HTMLInputElement | null>;
  quickTopic: string;
  setQuickTopic: (topic: string) => void;
  researchMission: {
    isLoading: boolean;
    isPolling: boolean;
    mission: any;
    submitFeedback: (rating: number, notes?: string, actions?: Array<{ actionType: any; description: string }>) => Promise<boolean>;
  };
  activeMissionOrigin: 'section2' | 'section3' | null;
  handleCommissionQuickTopic: (topic: string, origin?: 'section2' | 'section3') => void;
  handleRefreshInvestigation: (topicOrEntity: string, origin?: 'section2' | 'section3') => void;
  targetCompanies?: string[];
  suggestedTopics?: string[];
  onOpenSearchBrief?: (target?: { section?: string; subField?: string }) => void;
  activeInvestigationDossier: IntelligenceDossier | null;
  setActiveInvestigationDossier: (dossier: IntelligenceDossier | null) => void;
  expandedSection2Dossier: boolean;
  setExpandedSection2Dossier: React.Dispatch<React.SetStateAction<boolean>>;
}

export const CustomInvestigationBlock: React.FC<CustomInvestigationBlockProps> = React.memo(
  function CustomInvestigationBlock({
    inputRef,
    quickTopic,
    setQuickTopic,
    researchMission,
    activeMissionOrigin,
    handleCommissionQuickTopic,
    handleRefreshInvestigation,
    targetCompanies,
    suggestedTopics,
    onOpenSearchBrief,
    activeInvestigationDossier,
    setActiveInvestigationDossier,
    expandedSection2Dossier,
    setExpandedSection2Dossier,
  }) {
    return (
      <div className="space-y-3">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-2.5">
            <div className="w-7 h-7 rounded-lg bg-blue-50 dark:bg-blue-950/50 text-brand-primary flex items-center justify-center font-bold shadow-2xs">
              <Target className="w-4 h-4" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-sm font-bold font-epilogue text-brand-on-surface">
                  Commission Custom Investigation
                </h2>
                <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-blue-50 dark:bg-blue-950/50 text-brand-primary border border-blue-200 dark:border-blue-900">
                  On-Demand (&lt;60s)
                </span>
              </div>
              <p className="text-xs text-brand-on-surface-variant mt-0.5">
                Need immediate intel before a call? Type an employer, upcoming interview role, or tech domain.
              </p>
            </div>
          </div>
        </div>

        {/* Input + Action Card Box */}
        <div className="bg-white dark:bg-brand-surface border border-brand-outline-variant rounded-xl p-4 shadow-2xs space-y-3.5">
          <div className="flex items-center gap-2">
            <div className="relative flex-1">
              <input
                ref={inputRef}
                type="text"
                placeholder="e.g. Interview prep for [Company], or 2026 architecture challenges in [Domain]..."
                value={quickTopic}
                onChange={(e) => setQuickTopic(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    handleCommissionQuickTopic(quickTopic);
                  }
                }}
                className="w-full text-xs pl-3.5 pr-4 py-2.5 rounded-lg border border-brand-outline-variant bg-brand-surface-low/50 dark:bg-brand-surface focus:outline-none focus:border-brand-primary text-brand-on-surface placeholder:text-brand-on-surface-variant/60"
              />
            </div>
            <button
              type="button"
              disabled={
                !quickTopic.trim() ||
                (researchMission.isLoading && activeMissionOrigin === 'section2') ||
                (activeMissionOrigin === 'section3' && (researchMission.isLoading || researchMission.isPolling))
              }
              onClick={() => handleCommissionQuickTopic(quickTopic, 'section2')}
              className="h-9 px-3.5 py-2 rounded-lg bg-brand-primary hover:bg-blue-700 text-white text-xs font-semibold transition-all disabled:opacity-50 disabled:cursor-not-allowed inline-flex items-center justify-center gap-1.5 shrink-0 shadow-2xs cursor-pointer"
            >
              {researchMission.isLoading && activeMissionOrigin === 'section2' ? (
                <>
                  <RefreshCw className="w-3.5 h-3.5 animate-spin text-white" />
                  <span>Synthesizing Intel...</span>
                </>
              ) : (
                <>
                  <Plus className="w-3.5 h-3.5" />
                  <span>Launch Investigation</span>
                </>
              )}
            </button>
          </div>

          {/* Row A: Proactive Prompt Archetypes (Click to pre-fill) */}
          <div className="space-y-1.5 pt-0.5">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-bold uppercase tracking-wider text-brand-on-surface-variant">
                Prompt Archetypes (Click to pre-fill):
              </span>
            </div>
            <div className="flex items-center gap-2 flex-wrap text-xs">
              {PROMPT_ARCHETYPES.map((arch) => (
                <button
                  key={arch.label}
                  type="button"
                  onClick={() => {
                    setQuickTopic(arch.fill);
                    inputRef.current?.focus();
                  }}
                  className="px-3 py-1.5 rounded-lg bg-brand-surface-low hover:bg-brand-surface-high border border-brand-outline-variant text-brand-on-surface text-xs font-medium transition cursor-pointer flex items-center gap-1.5"
                >
                  <span>{arch.icon}</span>
                  <span>
                    <strong>{arch.label}:</strong> "{arch.pattern}"
                  </span>
                </button>
              ))}
            </div>
          </div>

          {/* Row B: Real Target Entities from Your Pipeline & Search Brief */}
          <div className="p-3 rounded-lg bg-brand-surface-low/40 dark:bg-brand-surface-high/20 border border-brand-outline-variant/80 flex items-center justify-between gap-3 flex-wrap">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-[10px] font-bold text-brand-on-surface-variant uppercase tracking-wider">
                From Your Pipeline:
              </span>
              {targetCompanies && targetCompanies.length > 0 ? (
                <div className="flex items-center gap-1.5 flex-wrap">
                  {targetCompanies.map((company) => (
                    <button
                      key={company}
                      type="button"
                      disabled={
                        (researchMission.isLoading && activeMissionOrigin === 'section2') ||
                        (activeMissionOrigin === 'section3' && (researchMission.isLoading || researchMission.isPolling))
                      }
                      onClick={() => handleCommissionQuickTopic(`Interview prep for ${company}`, 'section2')}
                      className="px-2.5 py-1 rounded-md bg-white dark:bg-brand-surface hover:bg-blue-50 dark:hover:bg-blue-950/40 border border-brand-outline-variant text-brand-on-surface hover:text-brand-primary text-[11px] font-semibold transition cursor-pointer shadow-2xs disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      + Prep for {company}
                    </button>
                  ))}
                </div>
              ) : (
                <span className="text-xs text-brand-on-surface-variant">
                  No target companies in Search Brief yet.
                </span>
              )}
            </div>
            {onOpenSearchBrief && (
              <button
                type="button"
                onClick={() => onOpenSearchBrief({ section: 'targetCompanies', subField: 'wouldLike' })}
                className="text-brand-primary hover:underline text-xs font-semibold flex items-center gap-1 cursor-pointer ml-auto"
              >
                <span>+ {targetCompanies && targetCompanies.length > 0 ? 'Edit' : 'Add'} Target Companies</span>
                <ChevronRight className="w-3 h-3" />
              </button>
            )}
          </div>

          {/* Optional custom suggested topics */}
          {suggestedTopics && suggestedTopics.length > 0 && (
            <div className="flex items-center gap-1.5 flex-wrap pt-0.5 text-[11px]">
              <span className="text-brand-on-surface-variant font-medium text-[10px] uppercase tracking-wider mr-1">
                Suggested Topics:
              </span>
              {suggestedTopics.map((topic) => (
                <button
                  key={topic}
                  type="button"
                  disabled={
                    (researchMission.isLoading && activeMissionOrigin === 'section2') ||
                    (activeMissionOrigin === 'section3' && (researchMission.isLoading || researchMission.isPolling))
                  }
                  onClick={() => handleCommissionQuickTopic(topic, 'section2')}
                  className="px-2.5 py-1 rounded-md bg-brand-surface-low hover:bg-blue-50 dark:hover:bg-blue-950/40 border border-brand-outline-variant/60 text-brand-on-surface hover:text-brand-primary text-[11px] font-medium transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {topic}
                </button>
              ))}
            </div>
          )}

          {/* In-progress progress card if Section 2 mission is currently synthesizing (T066 / T068) */}
          {activeMissionOrigin === 'section2' && (researchMission.isLoading || researchMission.isPolling) && (
            <div
              data-testid="mission-loading-banner"
              className="p-4 rounded-xl border border-blue-200 dark:border-blue-900 bg-blue-50/70 dark:bg-blue-950/30 text-xs text-blue-900 dark:text-blue-200 animate-pulse shadow-2xs space-y-2"
            >
              <div className="flex items-center justify-between gap-3 flex-wrap">
                <div className="flex items-center gap-2.5">
                  <RefreshCw className="w-4 h-4 animate-spin text-brand-primary shrink-0" />
                  <div>
                    <p className="font-bold font-epilogue text-brand-on-surface">
                      Synthesizing Custom Investigation...
                    </p>
                    <p className="text-[11px] text-brand-on-surface-variant mt-0.5">
                      {researchMission.mission?.progressState || 'Executing multi-angle market sweep and distilling strategic findings...'}
                    </p>
                  </div>
                </div>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-blue-100 dark:bg-blue-900 text-brand-primary shrink-0">
                  Targeting &lt;60s delivery
                </span>
              </div>
            </div>
          )}

          {/* In-place Investigation Result in Section 2 (T066 / FR-019) */}
          {activeInvestigationDossier && (
            <div className="space-y-3 pt-3 border-t border-brand-outline-variant/60" data-testid="section2-investigation-result">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-blue-600 shrink-0" />
                  <h4 className="text-xs font-bold uppercase tracking-wider text-brand-on-surface font-epilogue">
                    Investigation Findings: {activeInvestigationDossier.topicOrEntity}
                  </h4>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveInvestigationDossier(null)}
                  className="text-[11px] font-semibold text-brand-on-surface-variant hover:text-brand-primary cursor-pointer transition"
                >
                  Clear Result
                </button>
              </div>
              <PreInterviewDossierCard
                dossier={activeInvestigationDossier}
                isExpanded={expandedSection2Dossier}
                onToggleExpand={() => setExpandedSection2Dossier((prev) => !prev)}
                onRefreshInvestigation={(topic) => handleRefreshInvestigation(topic, 'section2')}
                onSubmitFeedback={async (rating, notes, actions) => {
                  return await researchMission.submitFeedback(rating, notes, actions);
                }}
              />
            </div>
          )}
        </div>
      </div>
    );
  },
);
