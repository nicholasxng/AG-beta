import React from 'react';
import { TrackedJobApplication } from '../../types/jobs';

/**
 * Renders the 5-dimension visual breakdown of Artemis compatibility scores
 * with individual progress bars and rationales. Extracted from JobDetailDrawer
 * to improve readability and maintainability of the main component.
 */

interface DimensionalScoreBreakdownCardProps {
  job: TrackedJobApplication;
}

export function DimensionalScoreBreakdownCard({ job }: DimensionalScoreBreakdownCardProps) {
  const dimensions = [
    {
      key: 'roleAlignment',
      label: 'Role Alignment',
      score: job.scoringDetails.dimensions.roleAlignment.score,
      max: job.scoringDetails.dimensions.roleAlignment.weightUsed,
      rationale: job.scoringDetails.dimensions.roleAlignment.rationale,
    },
    {
      key: 'technicalCompetencies',
      label: 'Technical Competencies',
      score: job.scoringDetails.dimensions.technicalCompetencies.score,
      max: job.scoringDetails.dimensions.technicalCompetencies.weightUsed,
      rationale: job.scoringDetails.dimensions.technicalCompetencies.rationale,
    },
    {
      key: 'locationArrangement',
      label: 'Location & Arrangement',
      score: job.scoringDetails.dimensions.locationArrangement.score,
      max: job.scoringDetails.dimensions.locationArrangement.weightUsed,
      rationale: job.scoringDetails.dimensions.locationArrangement.rationale,
    },
    {
      key: 'compensationFit',
      label: 'Compensation Fit',
      score: job.scoringDetails.dimensions.compensationFit.score,
      max: job.scoringDetails.dimensions.compensationFit.weightUsed,
      rationale: job.scoringDetails.dimensions.compensationFit.rationale,
    },
    {
      key: 'culturalFit',
      label: 'Culture & Environment',
      score: job.scoringDetails.dimensions.culturalFit.score,
      max: job.scoringDetails.dimensions.culturalFit.weightUsed,
      rationale: job.scoringDetails.dimensions.culturalFit.rationale,
    },
  ];

  return (
    <div className="space-y-4">
      <h4 className="text-[13px] font-bold text-brand-on-surface uppercase tracking-wider">
        Dimensional Score Breakdown
      </h4>
      {dimensions.map((dim) => {
        // Clamp percentage between 0 and 100
        const percentage = Math.min(
          100,
          Math.max(0, Math.round((dim.score / (dim.max || 20)) * 100)),
        );
        return (
          <div
            key={dim.key}
            className="p-3.5 rounded-xl border border-brand-outline-variant bg-brand-surface-low space-y-2"
          >
            <div className="flex items-center justify-between text-[13px]">
              <span className="font-semibold text-brand-on-surface">{dim.label}</span>
              <span className="font-mono font-bold text-brand-on-surface">
                {dim.score} / {dim.max}
              </span>
            </div>
            {/* Progress Bar */}
            <div className="w-full h-2 rounded-full bg-brand-surface-container overflow-hidden">
              <div
                className="h-full rounded-full bg-brand-primary transition-all duration-500"
                style={{ width: `${percentage}%` }}
              />
            </div>
            <p className="text-[12px] text-brand-on-surface-variant leading-relaxed">
              {dim.rationale}
            </p>
          </div>
        );
      })}
    </div>
  );
}
