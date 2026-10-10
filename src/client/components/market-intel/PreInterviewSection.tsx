import React from 'react';
import { FileText, Plus, RefreshCw } from 'lucide-react';
import { PreInterviewDossierCard } from './PreInterviewDossierCard';
import { DossierEmptyState } from './DossierEmptyState';
import { PreInterviewPromptStation } from './PreInterviewPromptStation';
import type { IntelligenceDossier } from '../../types/marketIntel';

// extracted from MarketIntelView.tsx to enforce single responsibility
export interface PreInterviewSectionProps {
  dossiers: IntelligenceDossier[];
  isSection3PromptOpen: boolean;
  setIsSection3PromptOpen: React.Dispatch<React.SetStateAction<boolean>>;
  section3InputRef: React.RefObject<HTMLInputElement | null>;
  section3Topic: string;
  setSection3Topic: React.Dispatch<React.SetStateAction<string>>;
  handleCommissionQuickTopic: (topic: string, origin: 'section2' | 'section3') => void;
  targetCompanies: string[];
  activeMissionOrigin: 'section2' | 'section3' | null;
  researchMission: any;
  expandedDossierId: string | null;
  setExpandedDossierId: React.Dispatch<React.SetStateAction<string | null>>;
  handleRefreshInvestigation: (topic: string, origin: 'section2' | 'section3') => void;
  missionOriginsRef: React.MutableRefObject<Map<string, 'section2' | 'section3'>>;
}

export const PreInterviewSection: React.FC<PreInterviewSectionProps> = ({
  dossiers,
  isSection3PromptOpen,
  setIsSection3PromptOpen,
  section3InputRef,
  section3Topic,
  setSection3Topic,
  handleCommissionQuickTopic,
  targetCompanies,
  activeMissionOrigin,
  researchMission,
  expandedDossierId,
  setExpandedDossierId,
  handleRefreshInvestigation,
  missionOriginsRef,
}) => {
  return (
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
  );
};
