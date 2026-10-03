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

  it('renders Requisition Closed badge when job.isStale is true', () => {
    const staleJob: TrackedJobApplication = {
      ...baseJob,
      isStale: true,
      staleReason: 'Position filled on employer careers page',
    };

    render(
      <KanbanCard
        job={staleJob}
        onClick={vi.fn()}
        onMoveStage={vi.fn()}
      />
    );

    const badge = screen.getByTestId('stale-requisition-badge');
    expect(badge).toBeInTheDocument();
    expect(badge).toHaveTextContent('Requisition Closed');
    expect(badge).toHaveAttribute('title', 'Position filled on employer careers page');
  });
});

