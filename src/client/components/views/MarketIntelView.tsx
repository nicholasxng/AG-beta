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
import { CustomInvestigationBlock } from '../market-intel/CustomInvestigationBlock';

import { PreInterviewDossierCard } from '../market-intel/PreInterviewDossierCard';
import { DossierEmptyState } from '../market-intel/DossierEmptyState';
import { PreInterviewPromptStation } from '../market-intel/PreInterviewPromptStation';


import { PhemeFtueBanner } from '../market-intel/PhemeFtueBanner';
import { useResearchMission } from '../../hooks/useResearchMission';
import type {
  IntelligenceDossier,
  ResearchMission,
} from '../../types/marketIntel';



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
      <div className="flex-1 flex flex-col h-full bg-brand-surface-low overflow-hidden font-sans">
        {/* Executive Header Bar */}
        <header className="px-6 py-4 border-b border-gray-200 dark:border-brand-outline-variant bg-white dark:bg-brand-surface flex items-center justify-between gap-3 shrink-0 h-16 min-h-[64px]">
          <div className="flex items-center gap-2.5 min-w-0">
            <h2 className="text-lg font-bold font-['Epilogue',sans-serif] text-brand-on-surface tracking-tight truncate">
              Market Intelligence & Research
            </h2>
            <span className="text-[11px] font-bold text-brand-primary bg-brand-primary-container px-2.5 py-0.5 rounded-full shrink-0">
              Pheme Analyst
            </span>
          </div>

          {/* Action buttons: Focus Mode reused from Job Pipeline (FR-017) */}
          <div className="flex items-center gap-2.5 shrink-0">
            {onToggleMaximize && (
              <button
                type="button"
                onClick={onToggleMaximize}
                className="h-9 flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-brand-surface-container hover:bg-brand-surface-high text-brand-on-surface text-[13px] font-semibold transition-colors shrink-0"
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
          <CustomInvestigationBlock
            inputRef={inputRef}
            quickTopic={quickTopic}
            setQuickTopic={setQuickTopic}
            researchMission={researchMission}
            activeMissionOrigin={activeMissionOrigin}
            handleCommissionQuickTopic={handleCommissionQuickTopic}
            handleRefreshInvestigation={handleRefreshInvestigation}
            targetCompanies={targetCompanies}
            suggestedTopics={suggestedTopics}
            onOpenSearchBrief={onOpenSearchBrief}
            activeInvestigationDossier={activeInvestigationDossier}
            setActiveInvestigationDossier={setActiveInvestigationDossier}
            expandedSection2Dossier={expandedSection2Dossier}
            setExpandedSection2Dossier={setExpandedSection2Dossier}
          />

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
                  <span className="text-[11px] font-bold text-brand-on-surface-variant bg-brand-surface-low px-2.5 py-0.5 rounded-full">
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
                    className="h-8 flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-brand-primary text-white text-xs font-semibold hover:bg-blue-700 transition-colors shadow-2xs cursor-pointer"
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
            <PreInterviewPromptStation
              isSection3PromptOpen={isSection3PromptOpen}
              setIsSection3PromptOpen={setIsSection3PromptOpen}
              section3InputRef={section3InputRef}
              section3Topic={section3Topic}
              setSection3Topic={setSection3Topic}
              handleCommissionQuickTopic={handleCommissionQuickTopic}
              targetCompanies={targetCompanies || []}
              activeMissionOrigin={activeMissionOrigin}
              researchMission={researchMission}
            />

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
              <DossierEmptyState
                researchMission={researchMission}
                activeMissionOrigin={activeMissionOrigin}
                setIsSection3PromptOpen={setIsSection3PromptOpen}
                section3InputRef={section3InputRef}
              />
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
