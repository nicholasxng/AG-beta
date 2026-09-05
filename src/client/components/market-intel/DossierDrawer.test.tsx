import { describe, it, expect, vi, beforeEach } from 'vitest';
import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { DossierDrawer } from './DossierDrawer';
import type { IntelligenceDossier } from '../../types/marketIntel';

const mockDossier: IntelligenceDossier = {
  id: 'dos-test-1',
  missionId: 'msn-test-1',
  candidateId: 'cand-1',
  topicOrEntity: 'Stripe FinOps',
  generatedAt: new Date().toISOString(),
  expiresAt: new Date(Date.now() + 30 * 86400000).toISOString(),
  isStale: false,
  executiveSummary: 'Comprehensive FinOps tooling analysis for Stripe infrastructure.',
  sections: {
    standard: {
      heading: 'The Standard: Baseline Expectations',
      summary: 'Baseline cloud financial tooling.',
      bulletPoints: ['Cost tagging', 'Kubecost allocation'],
    },
    modernEdge: {
      heading: 'Modern Edge: High-Signal Differentiators',
      summary: 'Cutting edge automated rightsizing.',
      bulletPoints: ['Autonomous spot bidding', 'Per-tenant unit economics'],
    },
    traps: {
      heading: 'Dated Habits & Interview Red Flags',
      summary: 'Manual monthly spreadsheets.',
      bulletPoints: ['Relying only on invoices', 'Ignoring ingress traps'],
    },
    positioningPlaybook: {
      heading: 'Candidate Positioning Playbook',
      summary: 'Tactical interview answers.',
      bulletPoints: ['Frame cost as reliability', 'Highlight multi-cloud scale'],
    },
  },
  citations: [
    {
      title: 'Stripe Engineering Blog',
      url: 'https://stripe.com/blog/cloud-costs',
      tier: 'primary',
      snippet: 'Stripe cloud unit economics.',
    },
  ],
  overallConfidence: 'high',
};

describe('DossierDrawer Component (T035)', () => {
  const mockOnClose = vi.fn();
  const mockOnRefreshInvestigation = vi.fn();
  const mockOnSubmitFeedback = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('does not render when isOpen is false', () => {
    render(
      <DossierDrawer
        isOpen={false}
        onClose={mockOnClose}
        dossier={mockDossier}
      />
    );

    expect(screen.queryByTestId('dossier-drawer')).toBeNull();
  });

  it('renders all 4 playbook sections, summary, and citations when open', () => {
    render(
      <DossierDrawer
        isOpen={true}
        onClose={mockOnClose}
        dossier={mockDossier}
      />
    );

    expect(screen.getByTestId('dossier-drawer')).toBeDefined();
    expect(screen.getByText('Stripe FinOps')).toBeDefined();
    expect(screen.getByText('Comprehensive FinOps tooling analysis for Stripe infrastructure.')).toBeDefined();

    // 4 Sections
    expect(screen.getByText('The Standard: Baseline Expectations')).toBeDefined();
    expect(screen.getByText('Modern Edge: High-Signal Differentiators')).toBeDefined();
    expect(screen.getByText('Dated Habits & Interview Red Flags')).toBeDefined();
    expect(screen.getByText('Candidate Positioning Playbook')).toBeDefined();

    // Citations
    expect(screen.getByText('Stripe Engineering Blog')).toBeDefined();
    expect(screen.getByText('Primary Source')).toBeDefined();
  });

  it('renders loading banner when isLoading is true', () => {
    render(
      <DossierDrawer
        isOpen={true}
        onClose={mockOnClose}
        dossier={null}
        isLoading={true}
        progressState="Searching sources (2/3)..."
      />
    );

    expect(screen.getByTestId('mission-loading')).toBeDefined();
    expect(screen.getByText('Searching sources (2/3)...')).toBeDefined();
  });

  it('renders stale warning banner and triggers refresh investigation when dossier is stale (FR-013)', () => {
    const staleDossier = { ...mockDossier, isStale: true };

    render(
      <DossierDrawer
        isOpen={true}
        onClose={mockOnClose}
        dossier={staleDossier}
        onRefreshInvestigation={mockOnRefreshInvestigation}
      />
    );

    expect(screen.getByTestId('stale-warning-banner')).toBeDefined();
    const refreshBtn = screen.getByText('Refresh Investigation');
    fireEvent.click(refreshBtn);

    expect(mockOnRefreshInvestigation).toHaveBeenCalledWith('Stripe FinOps');
  });

  it('allows rating stars and submitting feedback with downstream actions (SC-006)', async () => {
    mockOnSubmitFeedback.mockResolvedValueOnce(true);

    render(
      <DossierDrawer
        isOpen={true}
        onClose={mockOnClose}
        dossier={mockDossier}
        onSubmitFeedback={mockOnSubmitFeedback}
      />
    );

    // Click 5th star
    const starBtn = screen.getByLabelText('5 star');
    fireEvent.click(starBtn);

    // Select downstream action
    const actionChip = screen.getByText('Used in Interview / Screen');
    fireEvent.click(actionChip);

    // Enter notes
    const input = screen.getByPlaceholderText(/Optional notes/);
    fireEvent.change(input, { target: { value: 'Helped in Staff round' } });

    // Submit
    const submitBtn = screen.getByText('Submit Rating');
    await React.act(async () => {
      fireEvent.click(submitBtn);
    });

    expect(mockOnSubmitFeedback).toHaveBeenCalledWith(
      5,
      'Helped in Staff round',
      [{ actionType: 'talking_point_used', description: 'Used in Interview / Screen' }]
    );
  });

  it('calls onClose when close button is clicked', () => {
    render(
      <DossierDrawer
        isOpen={true}
        onClose={mockOnClose}
        dossier={mockDossier}
      />
    );

    const closeBtn = screen.getByLabelText('Close drawer');
    fireEvent.click(closeBtn);

    expect(mockOnClose).toHaveBeenCalled();
  });

  it('renders interactive empty state when dossier is null and not loading (Codex P1 Fix)', () => {
    render(
      <DossierDrawer
        isOpen={true}
        onClose={mockOnClose}
        dossier={null}
        isLoading={false}
        suggestedTopics={['Stripe', 'Netflix']}
        onCommissionInvestigation={vi.fn()}
      />
    );

    expect(screen.getByTestId('empty-dossier-state')).toBeDefined();
    expect(screen.getByText('Commission Market Intelligence')).toBeDefined();
    expect(screen.getByText('+ Stripe')).toBeDefined();
    expect(screen.getByText('+ Netflix')).toBeDefined();
  });

  it('commissions an investigation from empty state via input field (Codex P1 Fix)', async () => {
    const mockOnCommission = vi.fn().mockResolvedValue(undefined);

    render(
      <DossierDrawer
        isOpen={true}
        onClose={mockOnClose}
        dossier={null}
        isLoading={false}
        onCommissionInvestigation={mockOnCommission}
      />
    );

    const input = screen.getByTestId('commission-input');
    fireEvent.change(input, { target: { value: 'Datadog observability platform' } });

    const submitBtn = screen.getByTestId('commission-submit-btn');
    await React.act(async () => {
      fireEvent.click(submitBtn);
    });

    expect(mockOnCommission).toHaveBeenCalledWith('Datadog observability platform');
  });

  it('commissions an investigation by clicking a suggestion chip (Codex P1 Fix)', async () => {
    const mockOnCommission = vi.fn().mockResolvedValue(undefined);

    render(
      <DossierDrawer
        isOpen={true}
        onClose={mockOnClose}
        dossier={null}
        isLoading={false}
        suggestedTopics={['Stripe']}
        onCommissionInvestigation={mockOnCommission}
      />
    );

    const chip = screen.getByTestId('suggested-topic-Stripe');
    await React.act(async () => {
      fireEvent.click(chip);
    });

    expect(mockOnCommission).toHaveBeenCalledWith('Stripe');
  });
});
