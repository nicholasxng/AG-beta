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
import { PreInterviewSection } from '../market-intel/PreInterviewSection';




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
          <PreInterviewSection
            dossiers={dossiers}
            isSection3PromptOpen={isSection3PromptOpen}
            setIsSection3PromptOpen={setIsSection3PromptOpen}
            section3InputRef={section3InputRef}
            section3Topic={section3Topic}
            setSection3Topic={setSection3Topic}
            handleCommissionQuickTopic={handleCommissionQuickTopic}
            targetCompanies={targetCompanies}
            activeMissionOrigin={activeMissionOrigin}
            researchMission={researchMission}
            expandedDossierId={expandedDossierId}
            setExpandedDossierId={setExpandedDossierId}
            handleRefreshInvestigation={handleRefreshInvestigation}
            missionOriginsRef={missionOriginsRef}
          />
        </div>
      </div>
    );
  },
);
