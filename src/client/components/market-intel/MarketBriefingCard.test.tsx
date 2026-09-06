import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import '@testing-library/jest-dom';
import { MarketBriefingCard } from './MarketBriefingCard';
import type { UseMarketBriefingReturn } from '../../hooks/useMarketBriefing';
import type { MarketSignal } from '../../types/marketIntel';

describe('MarketBriefingCard (T023)', () => {
  const mockSignal1: MarketSignal = {
    id: 'sig-1',
    candidateId: 'test-user',
    statement: 'Stripe expands Agentic Commerce SDK.',
    strategicImplication: 'Highlight MCP and agent protocol knowledge in screening calls.',
    targetEntity: 'Stripe',
    entityType: 'company',
    sourceUrl: 'https://stripe.com/news/agentic-commerce',
    sourceTitle: 'Stripe Press Release',
    sourceTier: 'primary',
    confidence: 'high',
    retrievedAt: new Date().toISOString(),
    provenance: { evaluatedCount: 5, passedGateCount: 1 },
    status: 'active',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };

  const mockSignal2: MarketSignal = {
    id: 'sig-2',
    candidateId: 'test-user',
    statement: 'Databricks releases open Lakeflow pipeline engine.',
    strategicImplication: 'Reference streaming ingestion latency metrics in systems design.',
    targetEntity: 'Databricks',
    entityType: 'company',
    sourceUrl: 'https://databricks.com/blog/lakeflow',
    sourceTitle: 'Databricks Blog',
    sourceTier: 'industry_press',
    confidence: 'medium',
    retrievedAt: new Date().toISOString(),
    provenance: { evaluatedCount: 5, passedGateCount: 1 },
    status: 'active',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };

  const createMockHook = (overrides?: Partial<UseMarketBriefingReturn>): UseMarketBriefingReturn => ({
    signals: [mockSignal1, mockSignal2],
    provenance: {
      lastSweepDate: new Date().toISOString(),
      evaluatedCount: 8,
      passedGateCount: 2,
      provenanceMessage: '8 candidate signals evaluated, 2 passed relevance gate',
    },
    isSparseProfile: false,
    isLoading: false,
    isSweeping: false,
    error: null,
    dismissSignal: vi.fn().mockResolvedValue(undefined),
    saveSignalToPrep: vi.fn().mockResolvedValue(undefined),
    refetch: vi.fn().mockResolvedValue(undefined),
    triggerSweep: vi.fn().mockResolvedValue(undefined),
    clearError: vi.fn(),
    ...overrides,
  });

  it('renders briefing header, provenance message, and up to 5 signals', () => {
    const mockHook = createMockHook();
    render(<MarketBriefingCard briefing={mockHook} />);

    expect(screen.getByText(/market pulse/i)).toBeInTheDocument();
    expect(screen.getByText(/8 candidate signals evaluated, 2 passed relevance gate/i)).toBeInTheDocument();
    expect(screen.getByText('Stripe expands Agentic Commerce SDK.')).toBeInTheDocument();
    expect(screen.getByText('Databricks releases open Lakeflow pipeline engine.')).toBeInTheDocument();
  });

  it('renders source tier badges and confidence pills correctly', () => {
    const mockHook = createMockHook();
    render(<MarketBriefingCard briefing={mockHook} />);

    // Primary Source badge
    expect(screen.getByText('Primary Source')).toBeInTheDocument();
    // Industry Press badge
    expect(screen.getByText('Industry Press')).toBeInTheDocument();

    // Confidence pills
    expect(screen.getByText('Verified')).toBeInTheDocument();
    expect(screen.getByText('Corroborated')).toBeInTheDocument();
  });

  it('displays candidate strategic implication prominently', () => {
    const mockHook = createMockHook();
    render(<MarketBriefingCard briefing={mockHook} />);

    expect(
      screen.getByText(/Highlight MCP and agent protocol knowledge in screening calls./i),
    ).toBeInTheDocument();
  });

  it('renders sparse profile callout banner when isSparseProfile is true', () => {
    const mockHook = createMockHook({
      signals: [],
      isSparseProfile: true,
      provenance: null,
    });
    render(<MarketBriefingCard briefing={mockHook} />);

    expect(screen.getByText(/Target Companies Not Configured/i)).toBeInTheDocument();
    expect(
      screen.getByText(/complete your search brief/i),
    ).toBeInTheDocument();
  });

  it('renders empty state message when there are no signals and profile is not sparse', () => {
    const mockHook = createMockHook({
      signals: [],
      isSparseProfile: false,
    });
    render(<MarketBriefingCard briefing={mockHook} />);

    expect(screen.getByText(/all clear/i)).toBeInTheDocument();
  });

  it('allows triggering a sweep scan via the refresh button', () => {
    const triggerSweep = vi.fn().mockResolvedValue(undefined);
    const mockHook = createMockHook({ triggerSweep });
    render(<MarketBriefingCard briefing={mockHook} />);

    const sweepBtn = screen.getByRole('button', { name: /run sweep|refresh/i });
    fireEvent.click(sweepBtn);

    expect(triggerSweep).toHaveBeenCalled();
  });

  it('enforces maximum 5 signals displayed even if more are returned', () => {
    const manySignals: MarketSignal[] = Array.from({ length: 8 }).map((_, i) => ({
      ...mockSignal1,
      id: `sig-${i}`,
      statement: `Signal statement ${i + 1}`,
    }));

    const mockHook = createMockHook({ signals: manySignals });
    render(<MarketBriefingCard briefing={mockHook} />);

    expect(screen.getByText('Signal statement 1')).toBeInTheDocument();
    expect(screen.getByText('Signal statement 5')).toBeInTheDocument();
    expect(screen.queryByText('Signal statement 6')).not.toBeInTheDocument();
  });

  it('renders 3-column responsive grid when layout is "grid" (default) (T048)', () => {
    const mockHook = createMockHook();
    const { container } = render(<MarketBriefingCard briefing={mockHook} layout="grid" />);

    const signalGrid = container.querySelector('.grid-cols-1.md\\:grid-cols-2.lg\\:grid-cols-3');
    expect(signalGrid).toBeInTheDocument();
  });

  it('renders single-column list when layout is "list" (T048)', () => {
    const mockHook = createMockHook();
    const { container } = render(<MarketBriefingCard briefing={mockHook} layout="list" />);

    const signalList = container.querySelector('.grid.grid-cols-1.gap-3');
    expect(signalList).toBeInTheDocument();
  });

  it('renders in-canvas sweep progress banner and animated button when isSweeping is true (T065 / FR-019)', () => {
    const mockHook = createMockHook({ isSweeping: true });
    render(<MarketBriefingCard briefing={mockHook} variant="flat" />);

    expect(screen.getByTestId('briefing-sweeping-banner')).toBeInTheDocument();
    expect(
      screen.getByText(/Sweeping Market Signals Across Target Companies\.\.\./i),
    ).toBeInTheDocument();
    expect(screen.getByText(/Targeting <30s delivery/i)).toBeInTheDocument();

    const sweepBtn = screen.getByRole('button', { name: /Run sweep scan/i });
    expect(sweepBtn).toBeDisabled();
    expect(screen.getByText('Sweeping Market...')).toBeInTheDocument();
  });

  it('invokes onDiscussWithAtlas with the signal when "Discuss with Atlas" is clicked', () => {
    const mockHook = createMockHook();
    const handleDiscuss = vi.fn();
    render(<MarketBriefingCard briefing={mockHook} variant="flat" onDiscussWithAtlas={handleDiscuss} />);

    const discussButtons = screen.getAllByRole('button', { name: /Discuss with Atlas/i });
    expect(discussButtons.length).toBeGreaterThan(0);
    fireEvent.click(discussButtons[0]);

    expect(handleDiscuss).toHaveBeenCalledWith(mockSignal1);
  });
});

