/**
 * CandidateBackgroundFitCard.tsx
 *
 * Extracted from JobDetailDrawer.tsx to enforce single responsibility and simplify the main layout component.
 * Displays the candidate background vs role fit comparison, showing strengths and gaps.
 */
import React from 'react';
import { UserCheck, CheckCircle2, AlertTriangle, Sparkles } from 'lucide-react';
import { TrackedJobApplication } from '../../types/jobs';
import { BackgroundFit } from '../../../shared/types';

interface CandidateBackgroundFitCardProps {
  job: TrackedJobApplication;
  backgroundFit: BackgroundFit | undefined;
}

export function CandidateBackgroundFitCard({ job, backgroundFit }: CandidateBackgroundFitCardProps) {
  const isDirectTier = job.scoringDetails.jev?.defensibility === 'exceptional_direct_hire';
  const isAdjacentTier = job.scoringDetails.jev?.defensibility === 'defensible_adjacent_hire';

  const alignmentSummary = isDirectTier
    ? `High compatibility (${job.scoringDetails.compositeScore}%) based on direct profile match, role seniority (${job.level}), and technical competencies.`
    : isAdjacentTier
    ? `Defensible adjacent alignment (${job.scoringDetails.compositeScore}%) with strong transferable domain depth. Review specific dimension rationales above for growth areas.`
    : job.scoringDetails.compositeScore >= 80
      ? `High compatibility (${job.scoringDetails.compositeScore}%) based on candidate background, role seniority (${job.level}), and technical competencies.`
      : `Moderate alignment (${job.scoringDetails.compositeScore}%). Review specific dimension rationales above for growth areas or experience deltas.`;

  return (
    <div className="p-4 rounded-xl border border-brand-outline-variant bg-brand-surface-low space-y-3">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <div className="p-1 rounded-md bg-blue-100 dark:bg-blue-900/40 text-brand-primary">
            <UserCheck size={16} />
          </div>
          <h4 className="text-[13px] font-bold text-brand-on-surface uppercase tracking-wider">
            Candidate Background vs. Role Fit
          </h4>
        </div>
        <span className="text-[11px] font-semibold text-brand-outline">
          Grounded AI Alignment
        </span>
      </div>

      {backgroundFit ? (
        <div className="space-y-3 pt-1">
          {/* Strengths / Direct Overlaps */}
          <div className="space-y-1.5">
            <div className="text-[12px] font-bold text-emerald-700 dark:text-emerald-400 flex items-center gap-1.5">
              <CheckCircle2 size={13} />
              <span>Core Profile Strengths & Overlaps</span>
            </div>
            <ul className="space-y-1 pl-4 list-disc text-[12px] text-brand-on-surface-variant leading-relaxed">
              {backgroundFit.strengths.map((str: string, i: number) => (
                <li key={i}>{str}</li>
              ))}
            </ul>
          </div>

          {/* Gaps / Growth Areas */}
          {backgroundFit.gaps && backgroundFit.gaps.length > 0 && (
            <div className="space-y-1.5 pt-2 border-t border-brand-outline-variant/60">
              <div className="text-[12px] font-bold text-amber-700 dark:text-amber-400 flex items-center gap-1.5">
                <AlertTriangle size={13} />
                <span>Growth Areas & Potential Gaps</span>
              </div>
              <ul className="space-y-1 pl-4 list-disc text-[12px] text-brand-on-surface-variant leading-relaxed">
                {backgroundFit.gaps.map((gap: string, i: number) => (
                  <li key={i}>{gap}</li>
                ))}
              </ul>
            </div>
          )}
        </div>
      ) : (
        /* Grounded Fallback derived from dimensional scoring */
        <div className="space-y-3 pt-1">
          <div className="space-y-1.5">
            <div className="text-[12px] font-bold text-emerald-700 dark:text-emerald-400 flex items-center gap-1.5">
              <CheckCircle2 size={13} />
              <span>Key Profile Overlaps</span>
            </div>
            <ul className="space-y-1 pl-4 list-disc text-[12px] text-brand-on-surface-variant leading-relaxed">
              <li>{job.scoringDetails.dimensions.roleAlignment.rationale}</li>
              <li>{job.scoringDetails.dimensions.technicalCompetencies.rationale}</li>
            </ul>
          </div>
          <div className="space-y-1 pt-2 border-t border-brand-outline-variant/60">
            <div className="text-[12px] font-bold text-blue-700 dark:text-blue-400 flex items-center gap-1.5">
              <Sparkles size={13} />
              <span>Alignment Note</span>
            </div>
            <p className="text-[12px] text-brand-on-surface-variant leading-relaxed pl-4">
              {alignmentSummary}
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
