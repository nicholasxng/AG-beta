import React, { useState, useEffect, useRef } from 'react';
import { Lock, FileText, Code } from 'lucide-react';
import { SearchBrief, SEARCH_BRIEF_DESCRIPTOR, SearchBriefSection } from '../types';
import { serializeBriefToMarkdown } from '@/shared/lib/serializeBriefToMarkdown';
import { resolveSectionNarrative } from '@/shared/lib/searchBriefNarrative';

interface SearchBriefPaneProps {
  brief?: SearchBrief;
  className?: string;
}

export const SearchBriefPane: React.FC<SearchBriefPaneProps> = ({ brief, className = '' }) => {
  const [viewMode, setViewMode] = useState<'formatted' | 'raw'>('formatted');
  const [highlightedSections, setHighlightedSections] = useState<Set<string>>(new Set());
  const prevBriefRef = useRef<SearchBrief | undefined>(brief);

  // M3: Reactive highlight when deltas modify sections in real time
  useEffect(() => {
    if (!prevBriefRef.current || !brief) {
      prevBriefRef.current = brief;
      return;
    }

    const changed = new Set<string>();

    if (brief.overview?.text !== prevBriefRef.current.overview?.text) {
      changed.add('overview');
    }

    for (const [sectionKey, config] of Object.entries(SEARCH_BRIEF_DESCRIPTOR) as [SearchBriefSection, { array: readonly string[]; scalar: readonly string[] }][]) {
      const oldSec = (prevBriefRef.current as any)[sectionKey] || {};
      const newSec = (brief as any)[sectionKey] || {};

      for (const sub of config.array) {
        const oldLen = oldSec[sub]?.length || 0;
        const newLen = newSec[sub]?.length || 0;
        if (oldLen !== newLen || JSON.stringify(oldSec[sub]) !== JSON.stringify(newSec[sub])) {
          changed.add(sectionKey);
        }
      }

      for (const scalarKey of config.scalar) {
        if (oldSec[scalarKey]?.value !== newSec[scalarKey]?.value) {
          changed.add(sectionKey);
        }
      }
    }

    if (changed.size > 0) {
      setHighlightedSections(changed);
      const timer = setTimeout(() => {
        setHighlightedSections(new Set());
      }, 3000);
      prevBriefRef.current = brief;
      return () => clearTimeout(timer);
    }

    prevBriefRef.current = brief;
  }, [brief]);

  const getHighlightClass = (sectionName: string) => {
    return highlightedSections.has(sectionName)
      ? 'bg-blue-50/80 ring-2 ring-blue-300 rounded-lg p-2.5 -mx-2.5 transition-all duration-500'
      : 'transition-all duration-500';
  };

  return (
    <div
      data-testid="search-brief-pane"
      className={`flex flex-col h-full bg-white border-l border-neutral-200 overflow-y-auto ${className}`}
    >
      {/* Pane Header */}
      <div className="sticky top-0 z-10 flex items-center justify-between px-6 py-3 bg-white/95 backdrop-blur border-b border-neutral-200">
        <div className="flex items-center gap-1.5 text-xs font-medium text-neutral-500">
          <span>Documents</span>
          <span>&gt;</span>
          <span className="text-neutral-900 font-semibold">search_brief.md</span>
        </div>

        <div className="flex items-center gap-3">
          {/* Formatted / Raw Toggle */}
          <div className="flex items-center bg-neutral-100 p-0.5 rounded-lg border border-neutral-200 text-xs">
            <button
              onClick={() => setViewMode('formatted')}
              className={`flex items-center gap-1 px-2.5 py-1 rounded-md font-medium transition-colors ${
                viewMode === 'formatted'
                  ? 'bg-white text-neutral-900 shadow-xs'
                  : 'text-neutral-600 hover:text-neutral-900'
              }`}
            >
              <FileText className="w-3.5 h-3.5" />
              Formatted
            </button>
            <button
              onClick={() => setViewMode('raw')}
              className={`flex items-center gap-1 px-2.5 py-1 rounded-md font-medium transition-colors ${
                viewMode === 'raw'
                  ? 'bg-white text-neutral-900 shadow-xs'
                  : 'text-neutral-600 hover:text-neutral-900'
              }`}
            >
              <Code className="w-3.5 h-3.5" />
              Raw
            </button>
          </div>

          {/* Read-Only Status Badge */}
          <div className="flex items-center gap-1 px-2 py-1 rounded-full bg-neutral-100 border border-neutral-200 text-neutral-600 text-xs font-medium">
            <Lock className="w-3 h-3" />
            <span>Read-only</span>
          </div>
        </div>
      </div>

      {/* Pane Body */}
      <div className="p-6 max-w-3xl">
        {/* Metadata Description Callout Banner */}
        <div className="p-3.5 mb-6 rounded-lg bg-neutral-50/80 border border-neutral-200 font-mono text-xs text-neutral-700 leading-relaxed">
          <span className="text-neutral-500 font-semibold">description:</span> The durable truth about what this candidate wants from their next role. Paragraphs carry the nuance, lists grade the fit; only Exclusions lines, the compensation Minimum, and the Target jobs Level floor are hard stops. Every search starts from this doc, so keep it current.
        </div>

        {viewMode === 'raw' ? (
          <pre className="p-4 rounded-lg bg-neutral-900 text-neutral-100 font-mono text-xs leading-relaxed whitespace-pre-wrap overflow-x-auto">
            {serializeBriefToMarkdown(brief)}
          </pre>
        ) : (
          <div className="space-y-6 text-sm text-neutral-800">
            {/* Document Title & Overview */}
            <div className="mb-6">
              <h1 className="text-xl font-bold text-neutral-900 tracking-tight mb-2">Search Brief</h1>
              {brief?.overview?.text ? (
                <p className="text-[15px] leading-relaxed text-neutral-800 font-normal whitespace-pre-line mb-3">{brief.overview.text}</p>
              ) : (
                <p className="text-neutral-400 italic text-xs">
                  Candidate overview will be synthesized here upon completing the onboarding conversation.
                </p>
              )}
            </div>

            {/* Target sectors */}
            {(() => {
              const narrative = resolveSectionNarrative('targetSectors', brief);
              return (
                <section className={`pt-2 border-t border-neutral-100 ${getHighlightClass('targetSectors')}`}>
                  <h2 className="text-base font-semibold text-neutral-900 mb-2">Target sectors</h2>
                  {narrative && (
                    <p className="text-[15px] leading-relaxed text-neutral-800 font-normal mb-3">{narrative}</p>
                  )}
                  <ul className="space-y-1.5 pl-4 list-disc marker:text-neutral-400">
                    {brief?.targetSectors?.ideal && brief.targetSectors.ideal.length > 0 && (
                      <li>
                        <span className="font-semibold text-neutral-900">Ideal: </span>
                        {brief.targetSectors.ideal.map((s) => s.text).join(', ')}
                      </li>
                    )}
                    {brief?.targetSectors?.openTo && brief.targetSectors.openTo.length > 0 && (
                      <li>
                        <span className="font-semibold text-neutral-900">Open to: </span>
                        {brief.targetSectors.openTo.map((s) => s.text).join(', ')}
                      </li>
                    )}
                    {brief?.targetSectors?.exclusions && brief.targetSectors.exclusions.length > 0 && (
                      <li className="text-rose-700">
                        <span className="font-semibold text-rose-900">Exclusions (Hard stop): </span>
                        {brief.targetSectors.exclusions.map((s) => s.text).join(', ')}
                      </li>
                    )}
                  </ul>
                </section>
              );
            })()}

            {/* Target companies */}
            {(() => {
              const narrative = resolveSectionNarrative('targetCompanies', brief);
              return (
                <section className={`pt-2 border-t border-neutral-100 ${getHighlightClass('targetCompanies')}`}>
                  <h2 className="text-base font-semibold text-neutral-900 mb-2">Target companies</h2>
                  {narrative && (
                    <p className="text-[15px] leading-relaxed text-neutral-800 font-normal mb-3">{narrative}</p>
                  )}
                  <ul className="space-y-1.5 pl-4 list-disc marker:text-neutral-400">
                    {brief?.targetCompanies?.similarTo && brief.targetCompanies.similarTo.length > 0 && (
                      <li>
                        <span className="font-semibold text-neutral-900">Similar to: </span>
                        {brief.targetCompanies.similarTo.map((s) => s.text).join(', ')}
                      </li>
                    )}
                    {brief?.targetCompanies?.wouldLike && brief.targetCompanies.wouldLike.length > 0 && (
                      <li>
                        <span className="font-semibold text-neutral-900">Would like: </span>
                        {brief.targetCompanies.wouldLike.map((s) => s.text).join(', ')}
                      </li>
                    )}
                    {brief?.targetCompanies?.exclusions && brief.targetCompanies.exclusions.length > 0 && (
                      <li className="text-rose-700">
                        <span className="font-semibold text-rose-900">Exclusions (Hard stop): </span>
                        {brief.targetCompanies.exclusions.map((s) => s.text).join(', ')}
                      </li>
                    )}
                  </ul>
                </section>
              );
            })()}

            {/* Target jobs */}
            {(() => {
              const narrative = resolveSectionNarrative('targetJobs', brief);
              return (
                <section className={`pt-2 border-t border-neutral-100 ${getHighlightClass('targetJobs')}`}>
                  <h2 className="text-base font-semibold text-neutral-900 mb-2">Target jobs</h2>
                  {narrative && (
                    <p className="text-[15px] leading-relaxed text-neutral-800 font-normal mb-3">{narrative}</p>
                  )}
                  <ul className="space-y-1.5 pl-4 list-disc marker:text-neutral-400">
                    {brief?.targetJobs?.exampleRoleTitles && brief.targetJobs.exampleRoleTitles.length > 0 && (
                      <li>
                        <span className="font-semibold text-neutral-900">Example role titles: </span>
                        {brief.targetJobs.exampleRoleTitles.map((s) => s.text).join(', ')}
                      </li>
                    )}
                    {brief?.targetJobs?.levelFloor?.value && (
                      <li className="text-amber-800">
                        <span className="font-semibold text-amber-900">Level floor (Hard stop): </span>
                        {brief.targetJobs.levelFloor.value}
                      </li>
                    )}
                    {brief?.targetJobs?.exclusions && brief.targetJobs.exclusions.length > 0 && (
                      <li className="text-rose-700">
                        <span className="font-semibold text-rose-900">Exclusions (Hard stop): </span>
                        {brief.targetJobs.exclusions.map((s) => s.text).join(', ')}
                      </li>
                    )}
                  </ul>
                </section>
              );
            })()}

            {/* Location */}
            {(() => {
              const narrative = resolveSectionNarrative('location', brief);
              return (
                <section className={`pt-2 border-t border-neutral-100 ${getHighlightClass('location')}`}>
                  <h2 className="text-base font-semibold text-neutral-900 mb-2">Location</h2>
                  {narrative && (
                    <p className="text-[15px] leading-relaxed text-neutral-800 font-normal mb-3">{narrative}</p>
                  )}
                  <ul className="space-y-1.5 pl-4 list-disc marker:text-neutral-400">
                    {brief?.location?.mustHave && brief.location.mustHave.length > 0 && (
                      <li>
                        <span className="font-semibold text-neutral-900">Must have: </span>
                        {brief.location.mustHave.map((s) => s.text).join(', ')}
                      </li>
                    )}
                    {brief?.location?.wouldLike && brief.location.wouldLike.length > 0 && (
                      <li>
                        <span className="font-semibold text-neutral-900">Would like: </span>
                        {brief.location.wouldLike.map((s) => s.text).join(', ')}
                      </li>
                    )}
                    {brief?.location?.exclusions && brief.location.exclusions.length > 0 && (
                      <li className="text-rose-700">
                        <span className="font-semibold text-rose-900">Exclusions (Hard stop): </span>
                        {brief.location.exclusions.map((s) => s.text).join(', ')}
                      </li>
                    )}
                  </ul>
                </section>
              );
            })()}

            {/* Compensation */}
            {(() => {
              const narrative = resolveSectionNarrative('compensation', brief);
              return (
                <section className={`pt-2 border-t border-neutral-100 ${getHighlightClass('compensation')}`}>
                  <h2 className="text-base font-semibold text-neutral-900 mb-2">Compensation</h2>
                  {narrative && (
                    <p className="text-[15px] leading-relaxed text-neutral-800 font-normal mb-3">{narrative}</p>
                  )}
                  <ul className="space-y-1.5 pl-4 list-disc marker:text-neutral-400">
                    {brief?.compensation?.minimum?.value && (
                      <li className="text-amber-800">
                        <span className="font-semibold text-amber-900">Minimum (Hard stop): </span>
                        {brief.compensation.minimum.value}
                      </li>
                    )}
                    {brief?.compensation?.expected && brief.compensation.expected.length > 0 && (
                      <li>
                        <span className="font-semibold text-neutral-900">Expected: </span>
                        {brief.compensation.expected.map((s) => s.text).join(', ')}
                      </li>
                    )}
                  </ul>
                </section>
              );
            })()}

            {/* Skills and tools */}
            {(() => {
              const narrative = resolveSectionNarrative('skillsAndTools', brief);
              return (
                <section className={`pt-2 border-t border-neutral-100 ${getHighlightClass('skillsAndTools')}`}>
                  <h2 className="text-base font-semibold text-neutral-900 mb-2">Skills and tools</h2>
                  {narrative && (
                    <p className="text-[15px] leading-relaxed text-neutral-800 font-normal mb-3">{narrative}</p>
                  )}
                  <ul className="space-y-1.5 pl-4 list-disc marker:text-neutral-400">
                    {brief?.skillsAndTools?.wantsToWorkWith && brief.skillsAndTools.wantsToWorkWith.length > 0 && (
                      <li>
                        <span className="font-semibold text-neutral-900">Wants to work with: </span>
                        {brief.skillsAndTools.wantsToWorkWith.map((s) => s.text).join(', ')}
                      </li>
                    )}
                    {brief?.skillsAndTools?.exclusions && brief.skillsAndTools.exclusions.length > 0 && (
                      <li className="text-rose-700">
                        <span className="font-semibold text-rose-900">Exclusions (Hard stop): </span>
                        {brief.skillsAndTools.exclusions.map((s) => s.text).join(', ')}
                      </li>
                    )}
                  </ul>
                </section>
              );
            })()}

            {/* Fit calibration */}
            <section className={`pt-2 border-t border-neutral-100 ${getHighlightClass('fitCalibration')}`}>
              <h2 className="text-base font-semibold text-neutral-900 mb-2">Fit calibration</h2>
              {resolveSectionNarrative('fitCalibration', brief) && (
                <p className="text-[15px] leading-relaxed text-neutral-800 font-normal mb-3">{resolveSectionNarrative('fitCalibration', brief)}</p>
              )}
              <ul className="space-y-1.5 pl-4 list-disc marker:text-neutral-400">
                {brief?.fitCalibration?.excellent && brief.fitCalibration.excellent.length > 0 && (
                  <li>
                    <span className="font-semibold text-emerald-900">Excellent: </span>
                    {brief.fitCalibration.excellent.map((s) => s.text).join('; ')}
                  </li>
                )}
                {brief?.fitCalibration?.good && brief.fitCalibration.good.length > 0 && (
                  <li>
                    <span className="font-semibold text-blue-900">Good: </span>
                    {brief.fitCalibration.good.map((s) => s.text).join('; ')}
                  </li>
                )}
                {brief?.fitCalibration?.borderline && brief.fitCalibration.borderline.length > 0 && (
                  <li>
                    <span className="font-semibold text-neutral-700">Borderline: </span>
                    {brief.fitCalibration.borderline.map((s) => s.text).join('; ')}
                  </li>
                )}
                {brief?.fitCalibration?.notAFit && brief.fitCalibration.notAFit.length > 0 && (
                  <li className="text-rose-700">
                    <span className="font-semibold text-rose-900">Not a fit (Hard stop): </span>
                    {brief.fitCalibration.notAFit.map((s) => s.text).join('; ')}
                  </li>
                )}
              </ul>
            </section>
          </div>
        )}
      </div>
    </div>
  );
};
