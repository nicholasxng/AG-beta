import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import '@testing-library/jest-dom';
import { MarketIntelView } from './MarketIntelView';
import * as useResearchMissionModule from '../../hooks/useResearchMission';
import * as useMarketBriefingModule from '../../hooks/useMarketBriefing';
import type { IntelligenceDossier } from '../../types/marketIntel';

vi.mock('../../hooks/useResearchMission');
vi.mock('../../hooks/useMarketBriefing');

describe('MarketIntelView (FR-017 / FR-018 / AGY-215)', () => {
  const mockCommissionMission = vi.fn().mockResolvedValue('new-mission-id');
  const mockSubmitFeedback = vi.fn().mockResolvedValue(true);
  const mockDismissSignal = vi.fn().mockResolvedValue(undefined);
  const mockSaveSignalToPrep = vi.fn().mockResolvedValue(undefined);
  const mockTriggerSweep = vi.fn().mockResolvedValue(undefined);

  const mockBriefingState = {
    signals: [
      {
        id: 'sig-stripe-1',
        candidateId: 'test-user',
        statement: 'Stripe expanding payments platform team.',
        strategicImplication: 'Prepare payments system design questions.',
        targetEntity: 'Stripe',
        entityType: 'company' as const,
        sourceUrl: 'https://stripe.com/news/infra',
        sourceTitle: 'Stripe Press Release',
        sourceTier: 'primary' as const,
        confidence: 'high' as const,
        retrievedAt: new Date().toISOString(),
        provenance: { evaluatedCount: 4, passedGateCount: 1 },
        status: 'active' as const,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      },
    ],
    provenance: {
      lastSweepDate: new Date().toISOString(),
      evaluatedCount: 4,
      passedGateCount: 1,
      provenanceMessage: '4 signals evaluated, 1 passed the gate',
    },
    isSparseProfile: false,
    isLoading: false,
    isSweeping: false,
    error: null,
    dismissSignal: mockDismissSignal,
    saveSignalToPrep: mockSaveSignalToPrep,
    refetch: vi.fn().mockResolvedValue(undefined),
    triggerSweep: mockTriggerSweep,
    clearError: vi.fn(),
  };

  const mockResearchMissionState = {
    mission: null,
    dossier: null,
    isLoading: false,
    isPolling: false,
    error: null,
    commissionMission: mockCommissionMission,
    pollMission: vi.fn().mockResolvedValue(undefined),
    submitFeedback: mockSubmitFeedback,
    clearError: vi.fn(),
    reset: vi.fn(),
  };

  const mockDossier: IntelligenceDossier = {
    id: 'dossier-workday-litigation',
    missionId: 'mission-workday',
    candidateId: 'test-user',
    topicOrEntity: 'Workday AI Screening Litigation (Mobley v. Workday)',
    generatedAt: new Date().toISOString(),
    expiresAt: new Date(Date.now() + 16 * 86400000).toISOString(),
    isStale: false,
    executiveSummary:
      'Analysis of disparate impact legal challenges against algorithmic screening tools in ATS platforms.',
    sections: {
      standard: {
        heading: 'The Industry Standard',
        summary: 'Algorithmic resume parsing and vendor liability boundaries.',
        bulletPoints: ['Vendors claimed third-party immunity.'],
      },
      modernEdge: {
        heading: 'Modern Differentiators',
        summary: 'Explainable AI frameworks.',
        bulletPoints: ['Evaluating vendor AI bias frameworks.'],
      },
      traps: {
        heading: 'Dated Habits & Red Flags',
        summary: 'Blind reliance on black-box ranking.',
        bulletPoints: ['Treating automated cutoffs as authoritative.'],
      },
      positioningPlaybook: {
        heading: 'Candidate Positioning Playbook',
        summary: 'Key talking points.',
        bulletPoints: ['Frame algorithmic screening as bounded by HITL.'],
      },
    },
    citations: [
      {
        title: 'Mobley v. Workday, Inc. Court Docket (CourtListener)',
        url: 'https://www.courtlistener.com/docket/66831340/mobley-v-workday-inc/',
        tier: 'primary',
      },
    ],
    overallConfidence: 'high',
  };

  beforeEach(() => {
    localStorage.clear();
    vi.clearAllMocks();
    vi.mocked(useMarketBriefingModule.useMarketBriefing).mockReturnValue(mockBriefingState);
    vi.mocked(useResearchMissionModule.useResearchMission).mockReturnValue(mockResearchMissionState);
  });

  afterEach(() => {
    localStorage.clear();
  });

  it('renders header, title, and Focus Mode button without Research Playbooks drawer button', () => {
    const onToggleMaximize = vi.fn();
    render(<MarketIntelView onToggleMaximize={onToggleMaximize} />);

    expect(screen.getByRole('heading', { level: 2, name: /Market Intelligence & Research/i })).toBeInTheDocument();
    expect(screen.getByText(/Pheme Analyst/i)).toBeInTheDocument();

    // Focus Mode button present
    const focusBtn = screen.getByRole('button', { name: /Focus Mode/i });
    expect(focusBtn).toBeInTheDocument();

    fireEvent.click(focusBtn);
    expect(onToggleMaximize).toHaveBeenCalledTimes(1);

    // Old drawer button must not exist
    expect(screen.queryByRole('button', { name: /Research Playbooks/i })).not.toBeInTheDocument();
  });

  it('renders Dock Panel button when isMaximized is true', () => {
    const onToggleMaximize = vi.fn();
    render(<MarketIntelView isMaximized={true} onToggleMaximize={onToggleMaximize} />);

    const dockBtn = screen.getByRole('button', { name: /Dock Panel/i });
    expect(dockBtn).toBeInTheDocument();
  });

  it('renders MarketBriefingCard in flat grid mode with signals co-located', () => {
    render(<MarketIntelView />);

    expect(screen.getByText('Market Signals & Radar')).toBeInTheDocument();
    expect(screen.getByText('Stripe expanding payments platform team.')).toBeInTheDocument();
    expect(screen.getByText('4 signals evaluated, 1 passed the gate')).toBeInTheDocument();

    // Verify grid layout container via data-testid
    expect(screen.getByTestId('market-intel-grid')).toBeInTheDocument();
  });

  it('renders all 3 section external headers and empty state with one-click starter pills', async () => {
    render(<MarketIntelView />);

    // Section 1 header
    expect(screen.getByRole('heading', { name: /Market Signals & Radar/i })).toBeInTheDocument();
    // Section 2 external header
    expect(screen.getByRole('heading', { name: /Commission Custom Investigation/i })).toBeInTheDocument();
    // Section 3 external header
    expect(screen.getByRole('heading', { name: /Pre-Interview Tactical Cheat Sheets/i })).toBeInTheDocument();

    // No duplicate sweep button anywhere in DOM
    expect(screen.queryByRole('button', { name: /Run Immediate Sweep/i })).not.toBeInTheDocument();

    // Section 3 empty state is present with 4-part tactical guide
    expect(screen.getByTestId('dossiers-empty-state')).toBeInTheDocument();
    expect(screen.getByText(/What You Get When You Commission a Dossier/i)).toBeInTheDocument();
    expect(screen.getByText(/The Baseline Standard/i)).toBeInTheDocument();
    expect(screen.getByText(/Modern Edge \(2026\)/i)).toBeInTheDocument();
    expect(screen.getByText(/Dated Habits & Red Flags/i)).toBeInTheDocument();
    expect(screen.getByText(/High-Impact Talking Hooks/i)).toBeInTheDocument();

    // Archetype prompt chips present in Section 2
    expect(screen.getByRole('button', { name: /Interview Prep/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Tech Stack & Headwinds/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Dated Habits & Traps/i })).toBeInTheDocument();

    // Unified primary CTA button present
    const commissionCta = screen.getByRole('button', { name: /Commission a Cheat Sheet for My Next Call/i });
    expect(commissionCta).toBeInTheDocument();
  });

  it('renders target company pills from Search Brief and commissions on click', async () => {
    render(<MarketIntelView targetCompanies={['Stripe', 'Figma']} />);

    const prepStripe = screen.getByRole('button', { name: /\+ Prep for Stripe/i });
    expect(prepStripe).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /\+ Prep for Figma/i })).toBeInTheDocument();

    fireEvent.click(prepStripe);
    await waitFor(() => {
      expect(mockCommissionMission).toHaveBeenCalledWith('Interview prep for Stripe');
    });
  });

  it('renders Pre-Interview Cheat Sheets shelf when dossiers exist and toggles expansion inline', () => {
    render(<MarketIntelView initialDossiers={[mockDossier]} />);

    expect(screen.getByText('Pre-Interview Tactical Cheat Sheets')).toBeInTheDocument();
    expect(screen.getByText('1 Ready')).toBeInTheDocument();
    expect(
      screen.getByText(/Workday AI Screening Litigation \(Mobley v\. Workday\)/i),
    ).toBeInTheDocument();
    expect(screen.queryByTestId('dossiers-empty-state')).not.toBeInTheDocument();

    // Initially collapsed: sections not visible yet
    expect(screen.queryByText('The Industry Standard')).not.toBeInTheDocument();

    // Expand cheat sheet inline on the canvas
    const expandBtn = screen.getByRole('button', { name: /Expand Cheat Sheet/i });
    expect(expandBtn).toHaveAttribute('aria-expanded', 'false');
    fireEvent.click(expandBtn);

    // Now all 4 sections, citations, and feedback are visible directly on canvas (no drawer/modal!)
    expect(screen.getByText('The Industry Standard')).toBeInTheDocument();
    expect(screen.getByText('Modern Differentiators')).toBeInTheDocument();
    expect(screen.getByText('Dated Habits & Red Flags')).toBeInTheDocument();
    expect(screen.getByText('Candidate Positioning Playbook')).toBeInTheDocument();
    expect(screen.getByText(/Mobley v\. Workday, Inc\. Court Docket/i)).toBeInTheDocument();
    expect(screen.getByText('Rate Cheat Sheet Usefulness (SC-006)')).toBeInTheDocument();

    // Drawer elements must NOT exist in the DOM
    expect(screen.queryByTestId('dossier-drawer')).not.toBeInTheDocument();
    expect(screen.queryByTestId('dossier-backdrop')).not.toBeInTheDocument();

    // Collapse cheat sheet
    const collapseBtns = screen.getAllByRole('button', { name: /Collapse Cheat Sheet/i });
    expect(collapseBtns[0]).toHaveAttribute('aria-expanded', 'true');
    fireEvent.click(collapseBtns[0]);
    expect(screen.queryByText('The Industry Standard')).not.toBeInTheDocument();
  });

  it('submits SC-006 usefulness feedback when rated and submitted on canvas', async () => {
    render(<MarketIntelView initialDossiers={[mockDossier]} />);

    const expandBtn = screen.getByRole('button', { name: /Expand Cheat Sheet/i });
    fireEvent.click(expandBtn);

    // Rate 5 stars
    const star5 = screen.getByLabelText('5 star');
    fireEvent.click(star5);

    // Click downstream action pill
    const actionPill = screen.getByRole('button', { name: /Used in Interview \/ Screen/i });
    fireEvent.click(actionPill);

    // Submit rating
    const submitBtn = screen.getByRole('button', { name: /Submit Rating/i });
    fireEvent.click(submitBtn);

    await waitFor(() => {
      expect(mockSubmitFeedback).toHaveBeenCalledWith(
        5,
        '',
        [{ actionType: 'talking_point_used', description: 'Used in Interview / Screen' }],
        mockDossier.id,
      );
    });

    expect(screen.getByTestId('feedback-success')).toBeInTheDocument();
  });

  it('commissions custom investigation from the quick commission card', async () => {
    render(<MarketIntelView />);

    const input = screen.getByPlaceholderText(/e\.g\. Interview prep for/i);
    fireEvent.change(input, { target: { value: 'PostgreSQL Distributed Migrations' } });

    const launchButton = screen.getByRole('button', { name: /Launch Investigation/i });
    expect(launchButton).toBeEnabled();
    fireEvent.click(launchButton);

    await waitFor(() => {
      expect(mockCommissionMission).toHaveBeenCalledWith('PostgreSQL Distributed Migrations');
    });
  });

  it('forwards onOpenSearchBrief callback to MarketBriefingCard', () => {
    const onOpenSearchBrief = vi.fn();
    vi.mocked(useMarketBriefingModule.useMarketBriefing).mockReturnValue({
      ...mockBriefingState,
      signals: [],
      isSparseProfile: true,
      provenance: null,
    });

    render(<MarketIntelView onOpenSearchBrief={onOpenSearchBrief} />);

    expect(screen.getByText(/Target Companies Not Configured/i)).toBeInTheDocument();
    const completeButton = screen.getByRole('button', { name: /Complete Search Brief/i });
    fireEvent.click(completeButton);

    expect(onOpenSearchBrief).toHaveBeenCalled();
  });

  it('renders PhemeFtueBanner and fills investigation input when sample inquiry is clicked (FR-016)', () => {
    localStorage.clear();
    render(<MarketIntelView />);

    expect(screen.getByTestId('pheme-ftue-banner')).toBeInTheDocument();

    const sampleBtn = screen.getByRole('button', { name: /⚖️ Workday AI Lawsuit/i });
    fireEvent.click(sampleBtn);

    const input = screen.getByPlaceholderText(/e\.g\. Interview prep for/i) as HTMLInputElement;
    expect(input.value).toBe('Workday AI Screening Litigation (Mobley v. Workday)');
  });

  it('calls onOpenSearchBrief with targetCompanies section when Edit Target Companies is clicked', () => {
    const onOpenSearchBrief = vi.fn();
    render(
      <MarketIntelView
        targetCompanies={['Acme Corp']}
        onOpenSearchBrief={onOpenSearchBrief}
      />,
    );

    const editButton = screen.getByRole('button', { name: /\+ Edit Target Companies/i });
    fireEvent.click(editButton);

    expect(onOpenSearchBrief).toHaveBeenCalledWith({
      section: 'targetCompanies',
      subField: 'wouldLike',
    });
  });

  describe('Phase 10: In-Place Sectional Locality & Progress Parity (AGY-230 / FR-019 & FR-020)', () => {
    it('shows loading micro-interaction and in-canvas banner in Section 2 when investigation is running', async () => {
      vi.mocked(useResearchMissionModule.useResearchMission).mockReturnValue({
        ...mockResearchMissionState,
        isLoading: true,
        isPolling: true,
        mission: {
          id: 'mission-sec2',
          candidateId: 'test-user',
          rawPrompt: 'Distributed Transactions',
          refinedObjective: 'Distributed Transactions',
          status: 'in_progress',
          progressState: 'Scanning tech journals and case studies...',
          requestedAt: new Date().toISOString(),
        },
      });

      render(<MarketIntelView />);

      const input = screen.getByPlaceholderText(/e\.g\. Interview prep for/i);
      fireEvent.change(input, { target: { value: 'Distributed Transactions' } });

      const launchBtn = screen.getByRole('button', { name: /Launch Investigation/i });
      fireEvent.click(launchBtn);

      // Section 2 button should show Synthesizing Intel... and be disabled
      await waitFor(() => {
        expect(screen.getByText('Synthesizing Intel...')).toBeInTheDocument();
      });
      const loadingBtn = screen.getByRole('button', { name: /Synthesizing Intel\.\.\./i });
      expect(loadingBtn).toBeDisabled();

      // Section 2 in-canvas progress banner should be displayed
      expect(screen.getByTestId('mission-loading-banner')).toBeInTheDocument();
      expect(screen.getByText('Synthesizing Custom Investigation...')).toBeInTheDocument();
      expect(screen.getByText('Scanning tech journals and case studies...')).toBeInTheDocument();
      expect(screen.getByText(/Targeting <60s delivery/i)).toBeInTheDocument();
    });

    it('renders investigation findings strictly inside Section 2 and clears on Clear Result click', async () => {
      // First commission from Section 2
      const { rerender } = render(<MarketIntelView isMaximized={false} />);

      const input = screen.getByPlaceholderText(/e\.g\. Interview prep for/i);
      fireEvent.change(input, { target: { value: 'Workday AI Screening Litigation (Mobley v. Workday)' } });

      const launchBtn = screen.getByRole('button', { name: /Launch Investigation/i });
      fireEvent.click(launchBtn);

      await waitFor(() => {
        expect(mockCommissionMission).toHaveBeenCalledWith('Workday AI Screening Litigation (Mobley v. Workday)');
      });

      // Now hook returns the completed dossier from Section 2 mission
      vi.mocked(useResearchMissionModule.useResearchMission).mockReturnValue({
        ...mockResearchMissionState,
        dossier: mockDossier,
      });

      // Pass a changed prop to ensure React.memo does not bail out
      rerender(<MarketIntelView isMaximized={true} />);

      // Section 2 should render the result card
      await waitFor(() => {
        expect(screen.getByTestId('section2-investigation-result')).toBeInTheDocument();
      });
      expect(
        screen.getByText(/Investigation Findings: Workday AI Screening Litigation \(Mobley v\. Workday\)/i),
      ).toBeInTheDocument();

      // Section 3 should still be in empty state (the result must NOT leak into Section 3)
      expect(screen.getByTestId('dossiers-empty-state')).toBeInTheDocument();

      // Click Clear Result in Section 2
      const clearBtn = screen.getByRole('button', { name: /Clear Result/i });
      fireEvent.click(clearBtn);

      expect(screen.queryByTestId('section2-investigation-result')).not.toBeInTheDocument();
    });

    it('opens Section 3 Option B inline prompt station, allows entering topic or choosing company, and cancels cleanly', async () => {
      render(<MarketIntelView targetCompanies={['Stripe', 'Netflix']} />);

      // Section 3 empty state CTA
      const commissionCta = screen.getByRole('button', { name: /Commission a Cheat Sheet for My Next Call/i });
      fireEvent.click(commissionCta);

      // Section 3 prompt station appears
      const station = screen.getByTestId('section3-inline-prompt-station');
      expect(station).toBeInTheDocument();
      expect(within(station).getByText('Who is your next call with?')).toBeInTheDocument();
      expect(
        within(station).getByText(/Enter a company or interview domain to generate a tailored 4-part tactical cheat sheet\./i),
      ).toBeInTheDocument();

      // Target company pills from pipeline are available in the prompt station
      expect(within(station).getByRole('button', { name: /\+ Prep for Netflix/i })).toBeInTheDocument();

      // Cancel closes the prompt station
      const cancelBtn = within(station).getByRole('button', { name: /Cancel/i });
      fireEvent.click(cancelBtn);
      expect(screen.queryByTestId('section3-inline-prompt-station')).not.toBeInTheDocument();

      // Re-open and submit topic
      fireEvent.click(screen.getByRole('button', { name: /Commission a Cheat Sheet for My Next Call/i }));
      const reopenStation = screen.getByTestId('section3-inline-prompt-station');
      const promptInput = within(reopenStation).getByPlaceholderText(/e\.g\. Anthropic, Stripe, Figma/i);
      fireEvent.change(promptInput, { target: { value: 'Anthropic Claude Team' } });

      const generateBtn = within(reopenStation).getByRole('button', { name: /Generate Cheat Sheet/i });
      fireEvent.click(generateBtn);

      await waitFor(() => {
        expect(mockCommissionMission).toHaveBeenCalledWith('Anthropic Claude Team');
      });
    });

    it('toggles Section 3 prompt station from header when dossiers already exist', () => {
      render(<MarketIntelView initialDossiers={[mockDossier]} />);

      // Shelf is populated, header shows "+ New Cheat Sheet"
      const newSheetBtn = screen.getByRole('button', { name: /New Cheat Sheet/i });
      expect(newSheetBtn).toBeInTheDocument();

      fireEvent.click(newSheetBtn);
      expect(screen.getByTestId('section3-inline-prompt-station')).toBeInTheDocument();
      expect(screen.getByText('Close Prompt')).toBeInTheDocument();

      fireEvent.click(screen.getByRole('button', { name: /Close Prompt/i }));
      expect(screen.queryByTestId('section3-inline-prompt-station')).not.toBeInTheDocument();
    });

    it('renders unified progress card in Section 3 during cheat sheet synthesis', () => {
      vi.mocked(useResearchMissionModule.useResearchMission).mockReturnValue({
        ...mockResearchMissionState,
        isLoading: true,
        isPolling: true,
        mission: {
          id: 'mission-sec3',
          candidateId: 'test-user',
          rawPrompt: 'Stripe Staff SWE',
          refinedObjective: 'Stripe Staff SWE',
          status: 'in_progress',
          progressState: 'Distilling candidate positioning playbook...',
          requestedAt: new Date().toISOString(),
        },
      });

      render(<MarketIntelView />);

      expect(screen.getByTestId('dossier-synthesizing-card')).toBeInTheDocument();
      expect(
        screen.getByText(/Synthesizing 4-Part Pre-Interview Tactical Cheat Sheet\.\.\./i),
      ).toBeInTheDocument();
      expect(screen.getByText('Distilling candidate positioning playbook...')).toBeInTheDocument();
    });
  });

  describe('Mission errors, retries, refresh, and prompt intake edge paths (AGY-230 / AGY-204)', () => {
    it('renders the mission error banner and retries using the stored mission origin', async () => {
      const { rerender } = render(<MarketIntelView />);

      // Prime a Section 2 mission so the view records its origin
      const input = screen.getByPlaceholderText(/e\.g\. Interview prep for/i);
      fireEvent.change(input, { target: { value: 'Distributed Transactions' } });
      fireEvent.click(screen.getByRole('button', { name: /Launch Investigation/i }));

      await waitFor(() => {
        expect(mockCommissionMission).toHaveBeenCalledWith('Distributed Transactions');
      });

      // Hook now reports that exact mission failed
      vi.mocked(useResearchMissionModule.useResearchMission).mockReturnValue({
        ...mockResearchMissionState,
        error: 'Mission execution failed: provider timeout',
        mission: {
          id: 'new-mission-id',
          candidateId: 'test-user',
          rawPrompt: 'Distributed Transactions',
          refinedObjective: 'Distributed Transactions',
          status: 'failed',
          requestedAt: new Date().toISOString(),
        },
      });

      rerender(<MarketIntelView isMaximized={true} />);

      await waitFor(() => {
        expect(screen.getByTestId('mission-error-banner')).toBeInTheDocument();
      });
      expect(screen.getByText('Synthesis Incomplete')).toBeInTheDocument();

      fireEvent.click(screen.getByRole('button', { name: /Retry/i }));

      await waitFor(() => {
        // Priming call + retry call both carry the raw prompt (origin is tracked internally)
        expect(mockCommissionMission).toHaveBeenCalledTimes(2);
      });
      expect(mockCommissionMission).toHaveBeenLastCalledWith('Distributed Transactions');
    });

    it('retries with a target-company fallback prompt when the failed mission has no prompt', async () => {
      vi.mocked(useResearchMissionModule.useResearchMission).mockReturnValue({
        ...mockResearchMissionState,
        error: 'boom',
      });

      render(<MarketIntelView targetCompanies={['Stripe']} />);

      fireEvent.click(screen.getByRole('button', { name: /Retry/i }));

      await waitFor(() => {
        expect(mockCommissionMission).toHaveBeenCalledWith('Interview prep for Stripe');
      });
    });

    it('retries with a generic topic when there is no mission or target company', async () => {
      vi.mocked(useResearchMissionModule.useResearchMission).mockReturnValue({
        ...mockResearchMissionState,
        error: 'boom',
      });

      render(<MarketIntelView />);

      fireEvent.click(screen.getByRole('button', { name: /Retry/i }));

      await waitFor(() => {
        expect(mockCommissionMission).toHaveBeenCalledWith('Tech Industry Trends');
      });
    });

    it('ignores empty Enter submissions but commissions on a non-empty Enter in Section 2', async () => {
      render(<MarketIntelView />);

      const input = screen.getByPlaceholderText(/e\.g\. Interview prep for/i);

      fireEvent.keyDown(input, { key: 'Enter' });
      expect(mockCommissionMission).not.toHaveBeenCalled();

      fireEvent.change(input, { target: { value: 'PostgreSQL Migrations' } });
      fireEvent.keyDown(input, { key: 'Enter' });

      await waitFor(() => {
        expect(mockCommissionMission).toHaveBeenCalledWith('PostgreSQL Migrations');
      });
    });

    it('pre-fills the investigation input from a prompt archetype chip', () => {
      render(<MarketIntelView />);

      fireEvent.click(screen.getByRole('button', { name: /Interview Prep/i }));

      const input = screen.getByPlaceholderText(/e\.g\. Interview prep for/i) as HTMLInputElement;
      expect(input.value).toBe('Interview prep for ');
    });

    it('renders suggestedTopics pills and commissions on click', async () => {
      render(<MarketIntelView suggestedTopics={['2026 SRE trends']} />);

      const topicPill = screen.getByRole('button', { name: /2026 SRE trends/i });
      expect(topicPill).toBeInTheDocument();

      fireEvent.click(topicPill);

      await waitFor(() => {
        expect(mockCommissionMission).toHaveBeenCalledWith('2026 SRE trends');
      });
    });

    it('commissions a Section 3 topic via Enter key in the inline prompt station', async () => {
      render(<MarketIntelView />);

      fireEvent.click(screen.getByRole('button', { name: /Commission a Cheat Sheet for My Next Call/i }));
      const station = screen.getByTestId('section3-inline-prompt-station');
      const promptInput = within(station).getByPlaceholderText(/e\.g\. Anthropic, Stripe, Figma/i);

      fireEvent.change(promptInput, { target: { value: 'Anthropic Claude Team' } });
      fireEvent.keyDown(promptInput, { key: 'Enter' });

      await waitFor(() => {
        expect(mockCommissionMission).toHaveBeenCalledWith('Anthropic Claude Team');
      });
    });

    it('commissions a Section 3 cheat sheet from a target-company pill in the prompt station', async () => {
      render(<MarketIntelView targetCompanies={['Stripe', 'Netflix']} />);

      fireEvent.click(screen.getByRole('button', { name: /Commission a Cheat Sheet for My Next Call/i }));
      const station = screen.getByTestId('section3-inline-prompt-station');

      fireEvent.click(within(station).getByRole('button', { name: /\+ Prep for Netflix/i }));

      await waitFor(() => {
        expect(mockCommissionMission).toHaveBeenCalledWith('Interview prep for Netflix');
      });
    });

    it('switches Section 3 buttons and progress card into synthesizing state when a Section 3 mission is running', async () => {
      vi.mocked(useResearchMissionModule.useResearchMission).mockReturnValue({
        ...mockResearchMissionState,
        isLoading: true,
        isPolling: true,
        mission: {
          id: 'mission-sec3-loading',
          candidateId: 'test-user',
          rawPrompt: 'Stripe Staff SWE',
          refinedObjective: 'Stripe Staff SWE',
          status: 'in_progress',
          progressState: 'Distilling candidate positioning playbook...',
          requestedAt: new Date().toISOString(),
        },
      });

      render(<MarketIntelView />);

      fireEvent.click(screen.getByRole('button', { name: /Commission a Cheat Sheet for My Next Call/i }));
      const station = screen.getByTestId('section3-inline-prompt-station');
      const promptInput = within(station).getByPlaceholderText(/e\.g\. Anthropic, Stripe, Figma/i);
      fireEvent.change(promptInput, { target: { value: 'Stripe Staff SWE' } });
      fireEvent.click(within(station).getByRole('button', { name: /Generate Cheat Sheet/i }));

      await waitFor(() => {
        const synthesizingButtons = screen.getAllByRole('button', { name: /Synthesizing Cheat Sheet\.\.\./i });
        expect(synthesizingButtons.length).toBeGreaterThanOrEqual(1);
        expect(synthesizingButtons[0]).toBeDisabled();
        expect(screen.getByTestId('dossier-synthesizing-card')).toBeInTheDocument();
      });
    });

    it('adds a Section 3 dossier to the shelf and auto-expands it on generation', async () => {
      const { rerender } = render(<MarketIntelView />);

      fireEvent.click(screen.getByRole('button', { name: /Commission a Cheat Sheet for My Next Call/i }));
      const station = screen.getByTestId('section3-inline-prompt-station');
      const promptInput = within(station).getByPlaceholderText(/e\.g\. Anthropic, Stripe, Figma/i);
      fireEvent.change(promptInput, { target: { value: 'Stripe Staff SWE' } });
      fireEvent.click(within(station).getByRole('button', { name: /Generate Cheat Sheet/i }));

      await waitFor(() => {
        expect(mockCommissionMission).toHaveBeenCalledWith('Stripe Staff SWE');
      });

      vi.mocked(useResearchMissionModule.useResearchMission).mockReturnValue({
        ...mockResearchMissionState,
        dossier: mockDossier,
      });

      rerender(<MarketIntelView isMaximized={true} />);

      await waitFor(() => {
        expect(screen.queryByTestId('dossiers-empty-state')).not.toBeInTheDocument();
      });
      expect(screen.getByText('1 Ready')).toBeInTheDocument();
      expect(
        screen.getByText(/Workday AI Screening Litigation \(Mobley v\. Workday\)/i),
      ).toBeInTheDocument();
      // Auto-expanded from Section 3 generation (no manual expand click)
      expect(screen.getByText('The Industry Standard')).toBeInTheDocument();
    });

    it('refreshes the Section 2 investigation result through its onRefreshInvestigation handler', async () => {
      const { rerender } = render(<MarketIntelView />);

      const input = screen.getByPlaceholderText(/e\.g\. Interview prep for/i);
      fireEvent.change(input, {
        target: { value: 'Workday AI Screening Litigation (Mobley v. Workday)' },
      });
      fireEvent.click(screen.getByRole('button', { name: /Launch Investigation/i }));

      await waitFor(() => {
        expect(mockCommissionMission).toHaveBeenCalledWith(
          'Workday AI Screening Litigation (Mobley v. Workday)',
        );
      });

      vi.mocked(useResearchMissionModule.useResearchMission).mockReturnValue({
        ...mockResearchMissionState,
        dossier: { ...mockDossier, isStale: true },
      });

      rerender(<MarketIntelView isMaximized={true} />);

      await waitFor(() => {
        expect(screen.getByTestId('section2-investigation-result')).toBeInTheDocument();
      });

      fireEvent.click(screen.getByRole('button', { name: /Refresh/i }));

      await waitFor(() => {
        expect(mockCommissionMission).toHaveBeenCalledWith(
          'Refresh investigation for Workday AI Screening Litigation (Mobley v. Workday)',
        );
      });
    });

    it('refreshes a stale Section 3 cheat sheet dossier via its refresh banner', async () => {
      const staleDossier = { ...mockDossier, isStale: true };
      render(<MarketIntelView initialDossiers={[staleDossier]} />);

      fireEvent.click(screen.getByRole('button', { name: /Expand Cheat Sheet/i }));
      fireEvent.click(screen.getByRole('button', { name: /Refresh/i }));

      await waitFor(() => {
        expect(mockCommissionMission).toHaveBeenCalledWith(
          'Refresh investigation for Workday AI Screening Litigation (Mobley v. Workday)',
        );
      });
    });
  });
});
