import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom';
import { PreInterviewDossierCard } from './PreInterviewDossierCard';
import type { IntelligenceDossier } from '../../types/marketIntel';

describe('PreInterviewDossierCard', () => {
  const mockDossier: IntelligenceDossier = {
    id: 'dossier-stripe-payments',
    missionId: 'mission-stripe-1',
    candidateId: 'test-user',
    topicOrEntity: 'Stripe Payments Infrastructure',
    generatedAt: new Date(Date.now() - 3600 * 1000 * 48).toISOString(), // 2 days ago
    expiresAt: new Date(Date.now() + 86400 * 1000 * 14).toISOString(),
    isStale: false,
    executiveSummary:
      'Stripe is transitioning to ledger-backed idempotent transaction pipelines for global merchant processing.',
    sections: {
      standard: {
        heading: 'The Standard: Industry Baseline',
        summary: 'Standard 2-phase commit and relational ledger schemas.',
        bulletPoints: ['Synchronous reconciliation runs at midnight.'],
      },
      modernEdge: {
        heading: 'Modern Edge: High-Signal Differentiators',
        summary: 'Distributed event-sourced ledger with deterministic replay.',
        bulletPoints: ['Zero-downtime ledger partitioning.'],
      },
      traps: {
        heading: 'Dated Habits & Interview Red Flags',
        summary: 'Suggesting distributed locks over idempotency keys.',
        bulletPoints: ['Assuming single-database serializable isolation.'],
      },
      positioningPlaybook: {
        heading: 'Candidate Positioning Playbook',
        summary: 'Frame distributed consistency through idempotent event logs.',
        bulletPoints: ['Mention idempotency keys and state reconciliation loops.'],
      },
    },
    citations: [
      {
        title: 'Stripe Engineering Blog: Designing Idempotent APIs',
        url: 'https://stripe.com/blog/idempotent-api',
        tier: 'primary',
        snippet: 'How Stripe prevents duplicate charges with idempotency keys.',
      },
    ],
    overallConfidence: 'high',
  };

  it('renders card in collapsed state with summary and tags', () => {
    render(<PreInterviewDossierCard dossier={mockDossier} />);

    expect(screen.getByText('Pre-Interview Cheat Sheet')).toBeInTheDocument();
    expect(screen.getByText('Verified')).toBeInTheDocument();
    expect(screen.getByText('Stripe Payments Infrastructure')).toBeInTheDocument();
    expect(
      screen.getByText(/Stripe is transitioning to ledger-backed idempotent transaction pipelines/i),
    ).toBeInTheDocument();
    expect(screen.getByText('2d ago')).toBeInTheDocument();

    // Summary pills
    expect(screen.getByText('1. Standard')).toBeInTheDocument();
    expect(screen.getByText('2. Modern Edge')).toBeInTheDocument();
    expect(screen.getByText('3. Traps & Red Flags')).toBeInTheDocument();
    expect(screen.getByText('4. Talking Hooks')).toBeInTheDocument();

    // 4 sections not rendered in collapsed state
    expect(screen.queryByText('The Standard: Industry Baseline')).not.toBeInTheDocument();
  });

  it('toggles expansion inline on expand button click', () => {
    render(<PreInterviewDossierCard dossier={mockDossier} />);

    const expandBtn = screen.getByRole('button', { name: /Expand Cheat Sheet/i });
    fireEvent.click(expandBtn);

    expect(screen.getByText('The Standard: Industry Baseline')).toBeInTheDocument();
    expect(screen.getByText('Standard 2-phase commit and relational ledger schemas.')).toBeInTheDocument();
    expect(screen.getByText('Synchronous reconciliation runs at midnight.')).toBeInTheDocument();

    expect(screen.getByText('Modern Edge: High-Signal Differentiators')).toBeInTheDocument();
    expect(screen.getByText('Dated Habits & Interview Red Flags')).toBeInTheDocument();
    expect(screen.getByText('Candidate Positioning Playbook')).toBeInTheDocument();

    // Citations
    expect(
      screen.getByText('Stripe Engineering Blog: Designing Idempotent APIs'),
    ).toBeInTheDocument();
    expect(
      screen.getByText('How Stripe prevents duplicate charges with idempotency keys.'),
    ).toBeInTheDocument();

    // Collapse
    const collapseBtns = screen.getAllByRole('button', { name: /Collapse Cheat Sheet/i });
    fireEvent.click(collapseBtns[0]);
    expect(screen.queryByText('The Standard: Industry Baseline')).not.toBeInTheDocument();
  });

  it('renders stale warning banner and triggers refresh when stale', () => {
    const staleDossier = {
      ...mockDossier,
      isStale: true,
    };
    const onRefresh = vi.fn();

    render(
      <PreInterviewDossierCard
        dossier={staleDossier}
        isExpanded={true}
        onRefreshInvestigation={onRefresh}
      />,
    );

    expect(screen.getByText(/Stale \(30\+ days\)/i)).toBeInTheDocument();
    expect(
      screen.getByText(/This dossier may have dated findings/i),
    ).toBeInTheDocument();

    const refreshBtn = screen.getByRole('button', { name: /Refresh/i });
    fireEvent.click(refreshBtn);

    expect(onRefresh).toHaveBeenCalledWith('Stripe Payments Infrastructure');
  });

  it('submits rating and downstream actions via SC-006 feedback form', async () => {
    const onSubmitFeedback = vi.fn().mockResolvedValue(true);

    render(
      <PreInterviewDossierCard
        dossier={mockDossier}
        isExpanded={true}
        onSubmitFeedback={onSubmitFeedback}
      />,
    );

    expect(screen.getByText('Rate Cheat Sheet Usefulness (SC-006)')).toBeInTheDocument();

    // Star rating
    const star4 = screen.getByLabelText('4 star');
    fireEvent.click(star4);

    // Toggle downstream actions
    const screenAction = screen.getByRole('button', { name: /Used in Interview \/ Screen/i });
    fireEvent.click(screenAction);

    // Notes
    const notesInput = screen.getByPlaceholderText(/Optional notes/i);
    fireEvent.change(notesInput, { target: { value: 'Great system design talking points!' } });

    // Submit
    const submitBtn = screen.getByRole('button', { name: /Submit Rating/i });
    fireEvent.click(submitBtn);

    await waitFor(() => {
      expect(onSubmitFeedback).toHaveBeenCalledWith(4, 'Great system design talking points!', [
        { actionType: 'talking_point_used', description: 'Used in Interview / Screen' },
      ]);
    });

    expect(screen.getByTestId('feedback-success')).toBeInTheDocument();
  });
});
