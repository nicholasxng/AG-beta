import React, { useState, useCallback, useMemo, useEffect, useRef } from 'react';
import {
  Sparkles,
  Plus,
  Target,
  FileText,
  Maximize2,
  Minimize2,
  RefreshCw,
  ChevronRight,
} from 'lucide-react';
import { MarketBriefingCard } from '../market-intel/MarketBriefingCard';
import { PreInterviewDossierCard } from '../market-intel/PreInterviewDossierCard';
import { PhemeFtueBanner } from '../market-intel/PhemeFtueBanner';
import { useResearchMission } from '../../hooks/useResearchMission';
import type {
  IntelligenceDossier,
  ResearchMission,
} from '../../types/marketIntel';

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

export interface MarketIntelViewProps {
  onOpenSearchBrief?: (target?: { section?: string; subField?: string }) => void;
  onDiscussWithAtlas?: (topicOrPrompt: string) => void;
  suggestedTopics?: string[];
  targetCompanies?: string[];
  initialDossiers?: IntelligenceDossier[];
  isMaximized?: boolean;
  onToggleMaximize?: () => void;
}

export const MarketIntelView: React.FC<MarketIntelViewProps> = React.memo(
  function MarketIntelView({
    onOpenSearchBrief,
    onDiscussWithAtlas,
    suggestedTopics = [],
    targetCompanies = [],
    initialDossiers = [],
    isMaximized = false,
    onToggleMaximize,
  }) {
    const researchMission = useResearchMission();
    const [quickTopic, setQuickTopic] = useState('');
    const [expandedDossierId, setExpandedDossierId] = useState<string | null>(null);
    const [activeMissionOrigin, setActiveMissionOrigin] = useState<'section2' | 'section3' | null>(null);
    const [activeInvestigationDossier, setActiveInvestigationDossier] = useState<IntelligenceDossier | null>(null);
    const [expandedSection2Dossier, setExpandedSection2Dossier] = useState(true);
    const [isSection3PromptOpen, setIsSection3PromptOpen] = useState(false);
    const [section3Topic, setSection3Topic] = useState('');
    const inputRef = useRef<HTMLInputElement>(null);
    const section3InputRef = useRef<HTMLInputElement>(null);
    const missionOriginsRef = useRef<Map<string, 'section2' | 'section3'>>(new Map());

    const getOriginForCurrentMission = useCallback(() => {
      const currentMissionId = researchMission.mission?.id;
      if (currentMissionId && missionOriginsRef.current.has(currentMissionId)) {
        return missionOriginsRef.current.get(currentMissionId)!;
      }
      return activeMissionOrigin;
    }, [researchMission.mission?.id, activeMissionOrigin]);

    const dossiers = useMemo(() => {
      const merged = [...initialDossiers];
      const origin = getOriginForCurrentMission();
      if (
        researchMission.dossier &&
        origin !== 'section2' &&
        !merged.some((d) => d.id === researchMission.dossier?.id)
      ) {
        merged.unshift(researchMission.dossier);
      }
      return merged;
    }, [initialDossiers, researchMission.dossier, getOriginForCurrentMission]);

    // Auto-expand newly generated dossier and route to correct section
    useEffect(() => {
      if (researchMission.dossier?.id) {
        const origin = getOriginForCurrentMission();
        if (origin === 'section2') {
          setActiveInvestigationDossier(researchMission.dossier);
          setExpandedSection2Dossier(true);
        } else {
          setExpandedDossierId(researchMission.dossier.id);
        }
      }
    }, [researchMission.dossier?.id, getOriginForCurrentMission]);

    const handleCommissionQuickTopic = useCallback(
      async (topic: string, origin: 'section2' | 'section3' = 'section2') => {
        if (!topic.trim()) return;
        setActiveMissionOrigin(origin);
        const missionId = await researchMission.commissionMission(topic);
        if (missionId) {
          missionOriginsRef.current.set(missionId, origin);
        }
        if (origin === 'section2') {
          setQuickTopic('');
        } else {
          setSection3Topic('');
          setIsSection3PromptOpen(false);
        }
      },
      [researchMission],
    );

    const handleRefreshInvestigation = useCallback(
      async (topicOrEntity: string, origin: 'section2' | 'section3' = 'section2') => {
        setActiveMissionOrigin(origin);
        const missionId = await researchMission.commissionMission(`Refresh investigation for ${topicOrEntity}`);
        if (missionId) {
          missionOriginsRef.current.set(missionId, origin);
        }
      },
      [researchMission],
    );

    return (
      <div className="flex-1 flex flex-col h-full bg-brand-surface-low/30 overflow-hidden font-sans">
        {/* Executive Header Bar */}
        <header className="px-6 py-4 border-b border-brand-outline-variant bg-white dark:bg-brand-surface flex items-center justify-between gap-4 flex-wrap shrink-0 min-h-[64px]">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-blue-50 dark:bg-blue-950/50 text-brand-primary flex items-center justify-center font-bold shadow-2xs shrink-0">
              <Sparkles className="w-4 h-4" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-lg font-bold font-['Epilogue',sans-serif] text-brand-on-surface tracking-tight">
                  Market Intelligence & Research
                </h1>
                <span className="text-[11px] font-bold text-brand-primary bg-brand-primary-container px-2.5 py-0.5 rounded-full">
                  Pheme Analyst
                </span>
              </div>
              <p className="text-xs text-brand-on-surface-variant mt-0.5">
                Autonomous industry signals, company developments, and commissioned tactical playbooks.
              </p>
            </div>
          </div>

          {/* Action buttons: Focus Mode reused from Job Pipeline (FR-017) */}
          <div className="flex items-center gap-2.5">
            {onToggleMaximize && (
              <button
                type="button"
                onClick={onToggleMaximize}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-brand-surface-container hover:bg-brand-surface-high text-brand-on-surface text-[13px] font-semibold transition-colors"
                title={isMaximized ? 'Dock to panel' : 'Expand full screen'}
              >
                {isMaximized ? (
                  <>
                    <Minimize2 size={14} /> Dock Panel
                  </>
                ) : (
                  <>
                    <Maximize2 size={14} /> Focus Mode
                  </>
                )}
              </button>
            )}
          </div>
        </header>

        {/* Dashboard Canvas: Unified 3-Tier Vertically Stacked Architecture (FR-018) */}
        <div className="flex-1 overflow-y-auto p-6 space-y-7">
          {/* FTUE Onboarding Guide Banner (FR-016 / AGY-227) */}
          <PhemeFtueBanner
            onSelectSampleTopic={(topic) => {
              setQuickTopic(topic);
            }}
          />

          {/* Tier 1: Ambient Market Signals Card (Flat Canvas Presentation, SC-001) */}
          <MarketBriefingCard
            variant="flat"
            layout="grid"
            onConfigureSearchBrief={onOpenSearchBrief}
            onDiscussWithAtlas={(signal) => {
              if (onDiscussWithAtlas) {
                onDiscussWithAtlas(`Tell me more about ${signal.targetEntity}: ${signal.statement}`);
              }
            }}
          />

          {/* Section 2: Commission Custom Investigation (Header sits OUTSIDE container) */}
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
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-blue-50 dark:bg-blue-950/50 text-brand-primary border border-blue-200 dark:border-blue-900">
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
                  className="py-2.5 px-4 rounded-lg bg-brand-primary hover:bg-blue-700 text-white text-xs font-semibold transition-all disabled:opacity-50 disabled:cursor-not-allowed inline-flex items-center justify-center gap-1.5 shrink-0 shadow-2xs cursor-pointer"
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

          {/* Section 3: Pre-Interview Tactical Cheat Sheets */}
          <div className="space-y-4">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <div className="flex items-center gap-2">
                <div className="w-6 h-6 rounded-lg bg-blue-50 dark:bg-blue-950/50 text-brand-primary flex items-center justify-center font-bold">
                  <FileText className="w-3.5 h-3.5" />
                </div>
                <div>
                  <h2 className="text-sm font-bold font-epilogue text-brand-on-surface">
                    Pre-Interview Tactical Cheat Sheets
                  </h2>
                  <p className="text-xs text-brand-on-surface-variant mt-0.5">
                    Structured tactical intelligence designed to give you an unfair advantage in candidate conversations.
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                {dossiers.length > 0 && (
                  <span className="text-xs font-semibold text-brand-on-surface-variant bg-brand-surface-low px-2.5 py-0.5 rounded-full">
                    {dossiers.length} Ready
                  </span>
                )}
                {dossiers.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setIsSection3PromptOpen((prev) => !prev);
                      if (!isSection3PromptOpen) {
                        setTimeout(() => section3InputRef.current?.focus(), 50);
                      }
                    }}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-brand-primary text-white text-xs font-semibold hover:bg-blue-700 transition-colors shadow-2xs cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>{isSection3PromptOpen ? 'Close Prompt' : 'New Cheat Sheet'}</span>
                  </button>
                )}
              </div>
            </div>

            {/* Error Banner if mission failed */}
            {researchMission.error && (
              <div
                data-testid="mission-error-banner"
                className="p-4 rounded-xl border border-rose-200 dark:border-rose-900 bg-rose-50/80 dark:bg-rose-950/30 text-rose-900 dark:text-rose-200 flex items-start justify-between gap-3 text-xs"
              >
                <div>
                  <p className="font-semibold">Synthesis Incomplete</p>
                  <p className="text-rose-700 dark:text-rose-300 mt-0.5">{researchMission.error}</p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    const failedMissionId = researchMission.mission?.id;
                    const retryOrigin =
                      (failedMissionId && missionOriginsRef.current.get(failedMissionId)) ||
                      activeMissionOrigin ||
                      'section3';
                    const retryTopic =
                      researchMission.mission?.rawPrompt ||
                      (targetCompanies && targetCompanies[0] ? `Interview prep for ${targetCompanies[0]}` : 'Tech Industry Trends');
                    researchMission.clearError();
                    if (retryTopic) {
                      handleCommissionQuickTopic(retryTopic, retryOrigin);
                    }
                  }}
                  className="px-3 py-1.5 rounded-md bg-rose-600 hover:bg-rose-700 text-white font-medium text-xs shrink-0 cursor-pointer"
                >
                  Retry
                </button>
              </div>
            )}

            {/* Inline Prompt Station for Section 3 (T067 / Option B) */}
            {isSection3PromptOpen && (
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
                    className="py-2.5 px-4 rounded-lg bg-brand-primary hover:bg-blue-700 text-white text-xs font-semibold shadow-2xs inline-flex items-center gap-1.5 transition-all disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer shrink-0"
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
            )}

            {/* In-place Active Synthesis Card in Section 3 when mission is running (T068) */}
            {(activeMissionOrigin === 'section3' || activeMissionOrigin === null) &&
              (researchMission.isLoading || researchMission.isPolling) && (
                <div
                  data-testid="dossier-synthesizing-card"
                  className="border border-blue-200 dark:border-blue-900 rounded-2xl p-6 bg-blue-50/40 dark:bg-blue-950/20 space-y-4 shadow-2xs animate-pulse"
                >
                  <div className="flex items-center gap-3">
                    <RefreshCw className="w-5 h-5 animate-spin text-brand-primary shrink-0" />
                    <div>
                      <h3 className="text-sm font-bold text-brand-on-surface font-epilogue">
                        Synthesizing 4-Part Pre-Interview Tactical Cheat Sheet...
                      </h3>
                      <p className="text-xs text-brand-on-surface-variant mt-0.5">
                        {researchMission.mission?.progressState || 'Executing multi-angle market sweep and distilling talking points...'}
                      </p>
                    </div>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-2 text-left">
                    {[
                      '1. The Baseline Standard',
                      '2. Modern Edge (2026)',
                      '3. Dated Habits & Red Flags',
                      '4. High-Impact Talking Hooks',
                    ].map((title) => (
                      <div
                        key={title}
                        className="p-3.5 rounded-xl bg-white/80 dark:bg-brand-surface/80 border border-brand-outline-variant/60 space-y-2"
                      >
                        <span className="text-xs font-semibold text-brand-primary">{title}</span>
                        <div className="h-2.5 bg-gray-200 dark:bg-gray-700 rounded w-3/4" />
                        <div className="h-2.5 bg-gray-200 dark:bg-gray-700 rounded w-1/2" />
                      </div>
                    ))}
                  </div>
                  <div className="text-[11px] text-brand-on-surface-variant flex items-center justify-between pt-1">
                    <span>Targeting delivery under 60s. You can continue browsing.</span>
                    <span className="font-semibold text-brand-primary">Synthesizing in progress...</span>
                  </div>
                </div>
              )}

            {/* Responsive List of Pre-Interview Dossier Cards or Guided Anatomy Empty State */}
            {dossiers.length === 0 ? (
              <div
                data-testid="dossiers-empty-state"
                className="border border-brand-outline-variant rounded-2xl p-6 bg-white dark:bg-brand-surface space-y-6 shadow-2xs"
              >
                <div className="max-w-2xl mx-auto text-center space-y-1.5">
                  <h3 className="text-sm font-bold text-brand-on-surface font-epilogue">
                    What You Get When You Commission a Dossier
                  </h3>
                  <p className="text-xs text-brand-on-surface-variant leading-relaxed">
                    Rather than generic company summaries, Pheme synthesizes an immediate{' '}
                    <strong>4-Part Tactical Cheat Sheet</strong> tailored for your upcoming conversation:
                  </p>
                </div>

                {/* 4-Part Tactical Anatomy Visual Guide */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 max-w-3xl mx-auto text-left">
                  <div className="p-4 rounded-xl bg-brand-surface-low/50 dark:bg-brand-surface-high/30 border border-brand-outline-variant space-y-1.5">
                    <div className="flex items-center gap-2">
                      <span className="w-5 h-5 rounded-md bg-blue-50 dark:bg-blue-950/50 text-brand-primary flex items-center justify-center text-[11px] font-bold">
                        1
                      </span>
                      <h4 className="text-xs font-bold font-epilogue text-brand-on-surface">
                        The Baseline Standard
                      </h4>
                    </div>
                    <p className="text-[11px] text-brand-on-surface-variant leading-relaxed">
                      What every competent candidate is expected to know about the company's stack, market position, and tier-1 expectations.
                    </p>
                  </div>

                  <div className="p-4 rounded-xl bg-brand-surface-low/50 dark:bg-brand-surface-high/30 border border-brand-outline-variant space-y-1.5">
                    <div className="flex items-center gap-2">
                      <span className="w-5 h-5 rounded-md bg-blue-50 dark:bg-blue-950/50 text-brand-primary flex items-center justify-center text-[11px] font-bold">
                        2
                      </span>
                      <h4 className="text-xs font-bold font-epilogue text-brand-on-surface">
                        Modern Edge (2026)
                      </h4>
                    </div>
                    <p className="text-[11px] text-brand-on-surface-variant leading-relaxed">
                      What elite teams are doing right now. Technical architectural choices and recent innovations that set top 5% talent apart.
                    </p>
                  </div>

                  <div className="p-4 rounded-xl bg-brand-surface-low/50 dark:bg-brand-surface-high/30 border border-brand-outline-variant space-y-1.5">
                    <div className="flex items-center gap-2">
                      <span className="w-5 h-5 rounded-md bg-blue-50 dark:bg-blue-950/50 text-brand-primary flex items-center justify-center text-[11px] font-bold">
                        3
                      </span>
                      <h4 className="text-xs font-bold font-epilogue text-brand-on-surface">
                        Dated Habits & Red Flags
                      </h4>
                    </div>
                    <p className="text-[11px] text-brand-on-surface-variant leading-relaxed">
                      Antipatterns and 2020-era practices that immediately signal dated thinking to modern hiring managers. Avoid these traps.
                    </p>
                  </div>

                  <div className="p-4 rounded-xl bg-brand-surface-low/50 dark:bg-brand-surface-high/30 border border-brand-outline-variant space-y-1.5">
                    <div className="flex items-center gap-2">
                      <span className="w-5 h-5 rounded-md bg-blue-50 dark:bg-blue-950/50 text-brand-primary flex items-center justify-center text-[11px] font-bold">
                        4
                      </span>
                      <h4 className="text-xs font-bold font-epilogue text-brand-on-surface">
                        High-Impact Talking Hooks
                      </h4>
                    </div>
                    <p className="text-[11px] text-brand-on-surface-variant leading-relaxed">
                      Exact strategic questions to ask the interviewer about their current bottlenecks that make them want to hire you on the spot.
                    </p>
                  </div>
                </div>

                {/* Unified Primary Action Button (Matches Launch Investigation & Run Sweep) */}
                <div className="text-center pt-1">
                  <button
                    type="button"
                    data-testid="commission-cheat-sheet-btn"
                    disabled={researchMission.isLoading && activeMissionOrigin === 'section3'}
                    onClick={() => {
                      setIsSection3PromptOpen(true);
                      setTimeout(() => section3InputRef.current?.focus(), 50);
                    }}
                    className="py-2.5 px-4 rounded-lg bg-brand-primary hover:bg-blue-700 text-white text-xs font-semibold shadow-2xs inline-flex items-center gap-1.5 transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    {researchMission.isLoading && activeMissionOrigin === 'section3' ? (
                      <>
                        <RefreshCw className="w-3.5 h-3.5 animate-spin text-white" />
                        <span>Synthesizing Cheat Sheet...</span>
                      </>
                    ) : (
                      <>
                        <Plus className="w-3.5 h-3.5" />
                        <span>Commission a Cheat Sheet for My Next Call</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-4">
                {dossiers.map((dossier) => (
                  <PreInterviewDossierCard
                    key={dossier.id}
                    dossier={dossier}
                    isExpanded={expandedDossierId === dossier.id}
                    onToggleExpand={() =>
                      setExpandedDossierId((current) => (current === dossier.id ? null : dossier.id))
                    }
                    onRefreshInvestigation={(topic) => handleRefreshInvestigation(topic, 'section3')}
                    onSubmitFeedback={async (rating, notes, actions) => {
                      return await researchMission.submitFeedback(rating, notes, actions, dossier.id);
                    }}
                  />
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    );
  },
);
