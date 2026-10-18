import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { KanbanCard } from './KanbanCard';
import { TrackedJobApplication } from '../../types/jobs';

const baseJob: TrackedJobApplication = {
  identityHash: 'hash-card-1',
  candidateId: 'user-1',
  title: 'Senior TPM, AI Compute',
  normalizedTitle: 'senior technical program manager ai compute',
  company: 'Together AI',
  location: { isRemote: true, arrangement: 'remote' },
  level: 'senior',
  applicationUrl: 'https://job-boards.greenhouse.io/togetherai/jobs/123',
  canonicalUrl: 'https://job-boards.greenhouse.io/togetherai/jobs/123',
  source: {
    type: 'SEARCH_GROUNDED',
    sourcePlatform: 'exa_neural_search',
  },
  publishedAt: '2026-08-25T00:00:00Z',
  retrievedAt: new Date().toISOString(),
  verifiedAt: new Date().toISOString(),
  descriptionText: 'Scale cluster design.',
  scoringDetails: {
    compositeScore: 92,
    rawSumScore: 92,
    rawSumWeight: 100,
    dimensions: {
      roleAlignment: { score: 18, weightUsed: 20, rationale: 'Great', evidenceFieldRefs: [] },
      technicalCompetencies: { score: 19, weightUsed: 20, rationale: 'Great', evidenceFieldRefs: [] },
      locationArrangement: { score: 20, weightUsed: 20, rationale: 'Great', evidenceFieldRefs: [] },
      compensationFit: { score: 17, weightUsed: 20, rationale: 'Great', evidenceFieldRefs: [] },
      culturalFit: { score: 18, weightUsed: 20, rationale: 'Great', evidenceFieldRefs: [] },
    },
    dealbreakerVectorApplied: [],
    isQualified: true,
    renormalizationLog: [],
  },
  presentationStatus: 'PENDING_PRESENTATION',
  stage: 'inbox',
};

describe('KanbanCard Component (T077 / AGY-189)', () => {
  it('renders market category and funding badges when companyMarketContext is present', () => {
    const jobWithMarket: TrackedJobApplication = {
      ...baseJob,
      companyMarketContext: {
        category: 'AI Cloud / GPU Compute',
        fundingContext: 'Raised $305M Series B ($3.3B valuation)',
      },
    };

    render(
      <KanbanCard
        job={jobWithMarket}
        onClick={vi.fn()}
        onMoveStage={vi.fn()}
      />
    );

    expect(screen.getByTestId('market-category-badge')).toHaveTextContent('AI Cloud / GPU Compute');
    expect(screen.getByTestId('funding-context-badge')).toHaveTextContent('Raised $305M Series B ($3.3B valuation)');
  });

  it('renders lead advisor take bullet preview when advisorTake is present', () => {
    const jobWithAdvisorTake: TrackedJobApplication = {
      ...baseJob,
      advisorTake: [
        'Direct alignment with your compute cluster experience.',
        'Strong Series B funding provides runway.',
        'Focus on distributed systems in the technical round.',
      ],
    };

    render(
      <KanbanCard
        job={jobWithAdvisorTake}
        onClick={vi.fn()}
        onMoveStage={vi.fn()}
      />
    );

    const preview = screen.getByTestId('advisor-take-preview');
    expect(preview).toBeInTheDocument();
    expect(preview).toHaveTextContent(/Direct alignment with your compute cluster experience\./i);
  });

  it('renders cleanly without market context or advisor take', () => {
    render(
      <KanbanCard
        job={baseJob}
        onClick={vi.fn()}
        onMoveStage={vi.fn()}
      />
    );

    expect(screen.queryByTestId('market-category-badge')).not.toBeInTheDocument();
    expect(screen.queryByTestId('funding-context-badge')).not.toBeInTheDocument();
    expect(screen.queryByTestId('advisor-take-preview')).not.toBeInTheDocument();
  });

  describe('Phase 7 US5: Redesigned Artemis KanbanCard (T031 / AGY-269 / T035 / AGY-273)', () => {
    it('renders company avatar monogram with company initials', () => {
      render(
        <KanbanCard
          job={baseJob}
          onClick={vi.fn()}
          onMoveStage={vi.fn()}
        />
      );

      const avatar = screen.getByTestId('company-avatar');
      expect(avatar).toBeInTheDocument();
      expect(avatar).toHaveTextContent('TO');
    });

    it('renders Level · Location · Comp triad with explicit salary', () => {
      const jobWithSalary: TrackedJobApplication = {
        ...baseJob,
        publishedSalary: {
          raw: '$190k - $240k',
          min: 190000,
          max: 240000,
          currency: 'USD',
          period: 'year',
        },
      };

      render(
        <KanbanCard
          job={jobWithSalary}
          onClick={vi.fn()}
          onMoveStage={vi.fn()}
        />
      );

      const triad = screen.getByTestId('card-metadata-triad');
      expect(triad).toBeInTheDocument();
      expect(triad).toHaveTextContent(/senior/i);
      expect(triad).toHaveTextContent(/remote/i);
      expect(triad).toHaveTextContent(/\$190k - \$240k/i);
    });

    it('renders Level · Location · Comp triad with "Unlisted" fallback when salary is omitted', () => {
      const jobWithoutSalary: TrackedJobApplication = {
        ...baseJob,
        publishedSalary: undefined,
      };

      render(
        <KanbanCard
          job={jobWithoutSalary}
          onClick={vi.fn()}
          onMoveStage={vi.fn()}
        />
      );

      const triad = screen.getByTestId('card-metadata-triad');
      expect(triad).toBeInTheDocument();
      expect(screen.getByTestId('comp-triad-item')).toHaveTextContent('Unlisted');
    });

    it('renders one-line boardPlacementReason preview when present in simulation', () => {
      const jobWithSimulation: TrackedJobApplication = {
        ...baseJob,
        simulation: {
          jobId: 'hash-card-1',
          verdict: 'stretch',
          evaluationMode: 'full_jev',
          needsResimulation: false,
          substantiveScore: 58,
          functionalDepthLevel: 2,
          verdictRationale: 'Stretch: Relevant experience with bridgeable gaps.',
          boardPlacementReason: 'Put on your board because your profile fits, but current CV lacks explicit cluster sizing bullets.',
          dimensionalBreakdown: {
            roleAlignmentPoints: 20,
            functionalDepthPoints: 38,
            locationStatus: 'pass',
            compensationStatus: 'neutral',
          },
          atsScreenDiagnosis: {
            isVulnerable: true,
            missingKeywords: ['InfiniBand'],
            guidance: 'Each is on the CV only if it is true of your work...',
          },
          tailoringPunchlist: [],
          simulatedAt: new Date().toISOString(),
          simulationVersion: 'jev-1.0.0',
        },
      };

      render(
        <KanbanCard
          job={jobWithSimulation}
          onClick={vi.fn()}
          onMoveStage={vi.fn()}
        />
      );

      const reason = screen.getByTestId('board-placement-reason');
      expect(reason).toBeInTheDocument();
      expect(reason).toHaveTextContent(
        /Put on your board because your profile fits, but current CV lacks explicit cluster sizing bullets/i,
      );
    });

    it('renders Azure Minimalist verdict pills correctly across all 4 calibrated verdicts', () => {
      const verdicts: Array<{
        verdict: 'direct_match' | 'adjacent_match' | 'stretch' | 'mismatch';
        expectedLabel: string;
        expectedColorClass: string;
      }> = [
        { verdict: 'direct_match', expectedLabel: 'Direct Match', expectedColorClass: 'text-emerald-700' },
        { verdict: 'adjacent_match', expectedLabel: 'Adjacent', expectedColorClass: 'text-blue-700' },
        { verdict: 'stretch', expectedLabel: 'Stretch', expectedColorClass: 'text-amber-700' },
        { verdict: 'mismatch', expectedLabel: 'Mismatch', expectedColorClass: 'text-slate-700' },
      ];

      for (const item of verdicts) {
        const simulatedJob: TrackedJobApplication = {
          ...baseJob,
          simulation: {
            jobId: 'hash-card-1',
            verdict: item.verdict,
            evaluationMode: 'full_jev',
            needsResimulation: false,
            substantiveScore: 80,
            functionalDepthLevel: 3,
            verdictRationale: 'Rationale',
            boardPlacementReason: 'Reason',
            dimensionalBreakdown: {
              roleAlignmentPoints: 40,
              functionalDepthPoints: 40,
              locationStatus: 'pass',
              compensationStatus: 'pass',
            },
            atsScreenDiagnosis: {
              isVulnerable: false,
              missingKeywords: [],
              guidance: 'Guidance',
            },
            tailoringPunchlist: [],
            simulatedAt: new Date().toISOString(),
            simulationVersion: 'jev-1.0.0',
          },
        };

        const { unmount } = render(
          <KanbanCard
            job={simulatedJob}
            onClick={vi.fn()}
            onMoveStage={vi.fn()}
          />
        );

        const pill = screen.getByTestId('verdict-pill');
        expect(pill).toBeInTheDocument();
        expect(pill).toHaveTextContent(item.expectedLabel);
        expect(pill.className).toContain(item.expectedColorClass);

        unmount();
      }
    });

    it('renders provisional verdict pill with dashed border when evaluationMode is provisional_no_resume or needsResimulation is true', () => {
      const provisionalJob: TrackedJobApplication = {
        ...baseJob,
        needsResimulation: true,
        simulation: {
          jobId: 'hash-card-prov',
          verdict: 'direct_match',
          evaluationMode: 'provisional_no_resume',
          needsResimulation: true,
          substantiveScore: 85,
          functionalDepthLevel: 3,
          verdictRationale: 'Provisional match based on brief.',
          boardPlacementReason: 'Provisional placement.',
          dimensionalBreakdown: {
            roleAlignmentPoints: 45,
            functionalDepthPoints: 40,
            locationStatus: 'pass',
            compensationStatus: 'pass',
          },
          atsScreenDiagnosis: {
            isVulnerable: false,
            missingKeywords: [],
            guidance: 'Guidance',
          },
          tailoringPunchlist: [],
          simulatedAt: new Date().toISOString(),
          simulationVersion: 'jev-1.0.0',
        },
      };

      render(
        <KanbanCard
          job={provisionalJob}
          onClick={vi.fn()}
          onMoveStage={vi.fn()}
        />
      );

      const pill = screen.getByTestId('verdict-pill');
      expect(pill).toBeInTheDocument();
      expect(pill).toHaveTextContent('Direct Match (Provisional)');
      expect(pill.className).toContain('border-dashed');
    });

    it('falls back to "Unlisted" when location city and isRemote are false and arrangement is unspecified', () => {
      const unlistedLocJob: TrackedJobApplication = {
        ...baseJob,
        location: {
          isRemote: false,
        },
      };

      render(
        <KanbanCard
          job={unlistedLocJob}
          onClick={vi.fn()}
          onMoveStage={vi.fn()}
        />
      );

      const triad = screen.getByTestId('card-metadata-triad');
      expect(triad).toHaveTextContent('Unlisted');
    });

    it('renders "Onsite" when location explicitly specifies onsite arrangement', () => {
      const onsiteJob: TrackedJobApplication = {
        ...baseJob,
        location: {
          isRemote: false,
          arrangement: 'onsite',
        },
      };

      render(
        <KanbanCard
          job={onsiteJob}
          onClick={vi.fn()}
          onMoveStage={vi.fn()}
        />
      );

      const triad = screen.getByTestId('card-metadata-triad');
      expect(triad).toHaveTextContent('Onsite');
    });
  });
});

