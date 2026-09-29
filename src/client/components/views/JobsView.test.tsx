import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';
import '@testing-library/jest-dom';
import { JobsView } from './JobsView';
import * as apiClient from '../../lib/apiClient';
import { MOCK_TRACKED_JOBS, createMockTrackedJob } from '../../mocks/jobMocks';

vi.mock('../../lib/apiClient');

describe('JobsView', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(apiClient.fetchTrackedJobsApi).mockResolvedValue({
      jobs: MOCK_TRACKED_JOBS,
      total: MOCK_TRACKED_JOBS.length,
    });
    vi.mocked(apiClient.fetchMarketBriefingApi).mockResolvedValue({
      signals: [
        {
          id: 'sig-test-1',
          candidateId: 'test-cand',
          statement: 'Stripe expanding Payments team.',
          strategicImplication: 'Highlight payments background.',
          targetEntity: 'Stripe',
          entityType: 'company',
          sourceUrl: 'https://stripe.com/news',
          sourceTitle: 'Stripe News',
          sourceTier: 'primary',
          confidence: 'high',
          retrievedAt: new Date().toISOString(),
          provenance: { evaluatedCount: 4, passedGateCount: 1 },
          status: 'active',
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        },
      ],
      provenance: {
        lastSweepDate: new Date().toISOString(),
        evaluatedCount: 4,
        passedGateCount: 1,
        provenanceMessage: '4 candidate signals evaluated, 1 passed relevance gate',
      },
      isSparseProfile: false,
    });
  });

  it('does not render MarketBriefingCard or Research Playbooks button in JobsView (decoupled in AGY-215 / AGY-228)', () => {
    render(<JobsView initialJobs={MOCK_TRACKED_JOBS} />);

    expect(screen.queryByText(/Market Pulse & Intel/i)).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Research Playbooks/i })).not.toBeInTheDocument();
  });

  it('renders pipeline title and all 5 MVP Kanban columns', async () => {
    render(<JobsView initialJobs={MOCK_TRACKED_JOBS} />);

    const title = screen.getByRole('heading', { level: 2, name: 'Job Pipeline' });
    expect(title).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Run Artemis Scan/i })).toBeInTheDocument();
    expect(screen.getByText('Inbox')).toBeInTheDocument();
    expect(screen.getByText('Saved')).toBeInTheDocument();
    expect(screen.getByText('Applied')).toBeInTheDocument();
    expect(screen.getByText('Interviewing')).toBeInTheDocument();
    expect(screen.getByText('Offer')).toBeInTheDocument();
  });

  it('renders mock jobs across their respective pipeline stages', async () => {
    render(<JobsView initialJobs={MOCK_TRACKED_JOBS} />);

    // Check presence of key jobs
    expect(screen.getByText('Staff Technical Program Manager')).toBeInTheDocument();
    expect(screen.getByText('Headway')).toBeInTheDocument();
    expect(screen.getByText('Figma')).toBeInTheDocument();
    expect(screen.getByText('Roblox')).toBeInTheDocument();
  });

  it('filters jobs based on search query', () => {
    render(<JobsView initialJobs={MOCK_TRACKED_JOBS} />);

    const searchInput = screen.getByPlaceholderText('Search by role or company...');
    fireEvent.change(searchInput, { target: { value: 'Headway' } });

    expect(screen.getByText('Headway')).toBeInTheDocument();
    expect(screen.queryByText('Figma')).not.toBeInTheDocument();
  });

  it('filters jobs when clicking quick filter chips', () => {
    render(<JobsView initialJobs={MOCK_TRACKED_JOBS} />);

    const remoteChip = screen.getByRole('button', { name: 'Remote' });
    fireEvent.click(remoteChip);

    // Roblox is onsite, should be filtered out
    expect(screen.queryByText('Roblox')).not.toBeInTheDocument();
    // Headway is remote, should remain
    expect(screen.getByText('Headway')).toBeInTheDocument();
  });

  it('invokes onToggleMaximize when clicking focus mode button', () => {
    const onToggle = vi.fn();
    render(<JobsView isMaximized={false} onToggleMaximize={onToggle} initialJobs={MOCK_TRACKED_JOBS} />);

    const toggleButton = screen.getByTitle('Expand full screen');
    fireEvent.click(toggleButton);

    expect(onToggle).toHaveBeenCalledTimes(1);
  });

  it('opens detail drawer on card click and allows discussing with Atlas', () => {
    const onDiscussWithAtlas = vi.fn();
    render(<JobsView onDiscussWithAtlas={onDiscussWithAtlas} initialJobs={MOCK_TRACKED_JOBS} />);

    // Click on Headway card
    const card = screen.getByText('Staff Technical Program Manager');
    fireEvent.click(card);

    // Drawer should display full title, score breakdown, and Atlas CTA
    expect(screen.getByText('Overall Artemis Compatibility')).toBeInTheDocument();
    const atlasButton = screen.getByText('Discuss with Atlas in Chat');
    expect(atlasButton).toBeInTheDocument();

    fireEvent.click(atlasButton);
    expect(onDiscussWithAtlas).toHaveBeenCalledWith(
      expect.objectContaining({
        company: 'Headway',
        title: 'Staff Technical Program Manager',
      }),
    );
  });

  it('renders unread indicator and aging info on card', () => {
    render(<JobsView initialJobs={MOCK_TRACKED_JOBS} />);

    const unreadDots = screen.getAllByTestId('unread-indicator');
    expect(unreadDots.length).toBeGreaterThan(0);

    const agingIndicators = screen.getAllByTestId('aging-indicator');
    expect(agingIndicators.length).toBeGreaterThan(0);
  });

  it('renders "Competitive / Not Published" when compensation is omitted', () => {
    const jobWithoutSalary = createMockTrackedJob({
      identityHash: 'job-no-salary',
      company: 'Stealth AI',
      title: 'Founding Engineer',
      publishedSalary: undefined,
      stage: 'inbox',
    });

    render(<JobsView initialJobs={[jobWithoutSalary]} />);

    expect(screen.getByText('Founding Engineer')).toBeInTheDocument();
    expect(screen.getByText('Competitive / Not Published')).toBeInTheDocument();
  });

  it('triggers real Artemis discovery and displays confirmation notification', async () => {
    vi.mocked(apiClient.triggerJobDiscoveryApi).mockResolvedValueOnce({
      success: true,
      executionRecord: {
        jobsDiscoveredCount: 8,
        jobsPersistedCount: 3,
      } as any,
    });

    render(<JobsView initialJobs={MOCK_TRACKED_JOBS} />);

    const scanButton = screen.getByRole('button', { name: /Run Artemis Scan/i });
    fireEvent.click(scanButton);

    await waitFor(() => {
      expect(screen.getByText(/Artemis completed discovery: 3 high-fit matches/i)).toBeInTheDocument();
    });

    expect(apiClient.triggerJobDiscoveryApi).toHaveBeenCalledWith({ forceRun: true });
  });

  it('renders the amber warning tier for an actionable zero-yield reason, not the blue info tier', async () => {
    vi.mocked(apiClient.triggerJobDiscoveryApi).mockResolvedValueOnce({
      success: true,
      executionRecord: {
        jobsDiscoveredCount: 4,
        jobsPersistedCount: 0,
        diagnostics: { zeroYieldReason: 'JEV_UNAVAILABLE' },
      } as any,
    });

    render(<JobsView initialJobs={MOCK_TRACKED_JOBS} />);

    fireEvent.click(screen.getByRole('button', { name: /Run Artemis Scan/i }));

    const banner = await screen.findByText(/Scoring service unavailable/i);
    const liveRegion = banner.closest('[role="status"]');
    expect(liveRegion).not.toBeNull();
    expect(liveRegion?.className).toContain('bg-amber-50');
  });

  it('keeps the zero-yield notice visible after the 6s auto-dismiss window', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      vi.mocked(apiClient.triggerJobDiscoveryApi).mockResolvedValueOnce({
        success: true,
        executionRecord: {
          jobsDiscoveredCount: 4,
          jobsPersistedCount: 0,
          diagnostics: { zeroYieldReason: 'MISSING_RESUME_EVIDENCE' },
        } as any,
      });

      render(<JobsView initialJobs={MOCK_TRACKED_JOBS} />);
      fireEvent.click(screen.getByRole('button', { name: /Run Artemis Scan/i }));

      const banner = await screen.findByText(/Add a resume to start matching/i);

      await act(async () => {
        vi.advanceTimersByTime(6000);
      });

      // Actionable instructions must not self-destruct; the Dismiss button is the affordance.
      expect(screen.getByText(/Add a resume to start matching/i)).toBeInTheDocument();
      expect(banner).toBeInTheDocument();
    } finally {
      vi.useRealTimers();
    }
  });

  it('rolls back stage move and alerts user when backend patch fails', async () => {
    vi.mocked(apiClient.updateTrackedJobApi).mockRejectedValueOnce(
      new Error('Failed to persist to Firestore'),
    );

    render(<JobsView initialJobs={MOCK_TRACKED_JOBS} />);

    const stageSelects = screen.getAllByRole('combobox');
    expect(stageSelects.length).toBeGreaterThan(0);

    // Attempt to move first job from inbox to saved
    fireEvent.change(stageSelects[0], { target: { value: 'saved' } });

    await waitFor(() => {
      expect(
        screen.getByText(/Failed to update job stage: Failed to persist to Firestore\. Rolled back changes\./i),
      ).toBeInTheDocument();
    });
  });

  it('opens archive modal and updates memory on archive confirmation', async () => {
    vi.mocked(apiClient.archiveTrackedJobApi).mockResolvedValueOnce({
      success: true,
      identityHash: MOCK_TRACKED_JOBS[0].identityHash,
      memoryUpdated: true,
      exclusionsAppended: ['Location / In-Office Requirement'],
    });

    render(<JobsView initialJobs={MOCK_TRACKED_JOBS} />);

    // Find and click the archive button on the Headway card
    const archiveButtons = screen.getAllByTitle('Archive or dismiss role');
    expect(archiveButtons.length).toBeGreaterThan(0);
    fireEvent.click(archiveButtons[0]);

    // Modal should be open
    expect(screen.getByText('Archive Application')).toBeInTheDocument();
    expect(screen.getByText('Why are you dismissing this role?')).toBeInTheDocument();

    // Select reason chip
    const locationChip = screen.getByText('Location / In-Office Requirement');
    fireEvent.click(locationChip);

    // Confirm archive
    const confirmButton = screen.getByText('Archive & Train Agent');
    fireEvent.click(confirmButton);

    // Notification toast should appear mentioning memory update
    await waitFor(() => {
      expect(
        screen.getByText(/Atlas updated your Search Brief memory with exclusion/),
      ).toBeInTheDocument();
    });
  });

  it('displays simple dismissal toast when memory was not updated (e.g. closed role) (M1)', async () => {
    vi.mocked(apiClient.archiveTrackedJobApi).mockResolvedValueOnce({
      success: true,
      identityHash: 'anthropic-systems-lead-105',
      memoryUpdated: false,
      exclusionsAppended: [],
    });

    render(<JobsView initialJobs={MOCK_TRACKED_JOBS} />);

    const archiveButtons = screen.getAllByTitle('Archive or dismiss role');
    fireEvent.click(archiveButtons[0]);

    const closedChip = screen.getByText('Expired / Closed Role');
    fireEvent.click(closedChip);

    const confirmButton = screen.getByText('Archive & Train Agent');
    fireEvent.click(confirmButton);

    await waitFor(() => {
      expect(screen.getByText('Archived Anthropic.')).toBeInTheDocument();
      expect(screen.queryByText(/Atlas updated your Search Brief/)).not.toBeInTheDocument();
    });
  });



  it('permanently deletes job when permanent delete option is chosen in archive modal', async () => {
    const targetJob = MOCK_TRACKED_JOBS.find((j) => j.identityHash === 'anthropic-systems-lead-105')!;
    vi.mocked(apiClient.archiveTrackedJobApi).mockResolvedValueOnce({
      success: true,
      identityHash: targetJob.identityHash,
      memoryUpdated: false,
    });

    render(<JobsView initialJobs={MOCK_TRACKED_JOBS} />);

    const archiveButtons = screen.getAllByTitle('Archive or dismiss role');
    fireEvent.click(archiveButtons[0]);

    // Click switch to permanently delete
    const permDeleteToggle = screen.getByText('Need to permanently delete instead?');
    fireEvent.click(permDeleteToggle);

    // Confirm delete forever
    const deleteButton = screen.getByText('Delete Forever');
    fireEvent.click(deleteButton);

    await waitFor(() => {
      expect(apiClient.archiveTrackedJobApi).toHaveBeenCalledWith(
        targetJob.identityHash,
        expect.objectContaining({
          permanentDelete: true,
        }),
      );
      expect(
        screen.getByText(new RegExp(`Permanently deleted ${targetJob.title}`, 'i')),
      ).toBeInTheDocument();
    });
  });



  it('sorts new jobs to top of Inbox by retrieval time desc per FR-004', () => {
    const olderJob = createMockTrackedJob({
      identityHash: 'job-older',
      company: 'Older Company',
      title: 'Senior Engineer',
      stage: 'inbox',
      retrievedAt: '2026-08-26T10:00:00.000Z',
    });
    const newerJob = createMockTrackedJob({
      identityHash: 'job-newer',
      company: 'Newer Company',
      title: 'Staff Engineer',
      stage: 'inbox',
      retrievedAt: '2026-08-28T10:00:00.000Z',
    });

    render(<JobsView initialJobs={[olderJob, newerJob]} />);

    const titles = screen.getAllByRole('heading', { level: 4 });
    const newerIndex = titles.findIndex((t) => t.textContent === 'Staff Engineer');
    const olderIndex = titles.findIndex((t) => t.textContent === 'Senior Engineer');

    expect(newerIndex).toBeLessThan(olderIndex);
  });

  it('clears unread indicator when a card is opened per FR-004', async () => {
    vi.mocked(apiClient.updateTrackedJobApi).mockResolvedValueOnce({
      ...MOCK_TRACKED_JOBS[0],
      isUnread: false,
    });

    const unreadJob = createMockTrackedJob({
      identityHash: 'job-unread',
      title: 'Platform Lead',
      company: 'Datadog',
      stage: 'inbox',
      isUnread: true,
    });

    render(<JobsView initialJobs={[unreadJob]} />);

    const card = screen.getByText('Platform Lead');
    fireEvent.click(card);

    await waitFor(() => {
      expect(apiClient.updateTrackedJobApi).toHaveBeenCalledWith('job-unread', {
        isUnread: false,
      });
    });
  });

  it('surfaces pipelineError banner and dismisses when clicked', async () => {
    vi.mocked(apiClient.fetchTrackedJobsApi).mockRejectedValueOnce(
      new Error('Firestore connection timeout'),
    );

    render(<JobsView />);

    await waitFor(() => {
      expect(screen.getByText(/Firestore connection timeout/i)).toBeInTheDocument();
    });

    const dismissBtn = screen.getByRole('button', { name: /^Dismiss$/i });
    fireEvent.click(dismissBtn);

    expect(screen.queryByText(/Firestore connection timeout/i)).not.toBeInTheDocument();
  });

  it('disables "Run Artemis Scan" and displays "Connecting..." while initial jobs fetch is pending (T081 / AGY-192)', async () => {
    let resolveFetch: (val: any) => void = () => {};
    vi.mocked(apiClient.fetchTrackedJobsApi).mockReturnValueOnce(
      new Promise((resolve) => {
        resolveFetch = resolve;
      }),
    );

    render(<JobsView />);

    // Button should be disabled and show Connecting...
    const scanButton = screen.getByRole('button', { name: /Connecting\.\.\./i });
    expect(scanButton).toBeDisabled();
    expect(screen.getByTestId('pipeline-connecting-indicator')).toBeInTheDocument();

    // Clicking should be prevented
    fireEvent.click(scanButton);
    expect(apiClient.triggerJobDiscoveryApi).not.toHaveBeenCalled();

    // Resolve fetch
    resolveFetch({ jobs: MOCK_TRACKED_JOBS, total: MOCK_TRACKED_JOBS.length });

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Run Artemis Scan/i })).toBeEnabled();
    });
    expect(screen.queryByTestId('pipeline-connecting-indicator')).not.toBeInTheDocument();
  });

  it('allows Focus Mode to toggle immediately even while initial jobs fetch is pending (T081 / AGY-192)', () => {
    vi.mocked(apiClient.fetchTrackedJobsApi).mockReturnValueOnce(
      new Promise(() => {}),
    );

    const onToggle = vi.fn();
    render(<JobsView isMaximized={false} onToggleMaximize={onToggle} />);

    const toggleButton = screen.getByTitle('Expand full screen');
    fireEvent.click(toggleButton);

    expect(onToggle).toHaveBeenCalledTimes(1);
  });

  it('does not render "Research Playbooks" button or DossierDrawer in JobsView', async () => {
    render(<JobsView initialJobs={MOCK_TRACKED_JOBS} />);

    expect(screen.queryByRole('button', { name: /Research Playbooks/i })).not.toBeInTheDocument();
    expect(screen.queryByTestId('dossier-drawer')).not.toBeInTheDocument();
  });

  it('filters jobs by the ✨ 90%+ Match and Staff / Lead quick filter chips', () => {
    render(<JobsView initialJobs={MOCK_TRACKED_JOBS} />);

    // high_match: compositeScore >= 90 keeps Headway(94)/Roblox(91)/Anthropic(96), drops Figma(89)
    fireEvent.click(screen.getByRole('button', { name: /90%\+ Match/i }));
    expect(screen.getByText('Anthropic')).toBeInTheDocument();
    expect(screen.getByText('Roblox')).toBeInTheDocument();
    expect(screen.queryByText('Figma')).not.toBeInTheDocument();

    // staff: level in staff/principal/lead drops senior Figma
    fireEvent.click(screen.getByRole('button', { name: /Staff \/ Lead/i }));
    expect(screen.getByText('Headway')).toBeInTheDocument();
    expect(screen.queryByText('Figma')).not.toBeInTheDocument();
  });

  it('filters by high_match using tier-authoritative Jev defensibility when present', () => {
    // Job A: composite 95, but defensibility is defensible_adjacent_hire -> should NOT match high_match
    // Job B: composite 85, but defensibility is exceptional_direct_hire -> SHOULD match high_match
    const jobA = createMockTrackedJob({
      identityHash: 'job-a-adjacent-high-score',
      company: 'AdjacentHigh',
      title: 'Adjacent High Role',
      scoringDetails: {
        ...MOCK_TRACKED_JOBS[0].scoringDetails,
        compositeScore: 95,
        jev: {
          defensibility: 'defensible_adjacent_hire',
          competencyDepth: 3.0,
          atsKeywordVulnerability: 0.3,
          gapType: 'domain_or_context_adaptation',
        },
      },
    });

    const jobB = createMockTrackedJob({
      identityHash: 'job-b-direct-low-score',
      company: 'DirectModScore',
      title: 'Direct Mod Role',
      scoringDetails: {
        ...MOCK_TRACKED_JOBS[0].scoringDetails,
        compositeScore: 85,
        jev: {
          defensibility: 'exceptional_direct_hire',
          competencyDepth: 3.5,
          atsKeywordVulnerability: 0.1,
          gapType: 'direct_fit_minimal_gap',
        },
      },
    });

    render(<JobsView initialJobs={[jobA, jobB]} />);

    fireEvent.click(screen.getByRole('button', { name: /90%\+ Match/i }));
    // Job B matches because defensibility === 'exceptional_direct_hire'
    expect(screen.getByText('DirectModScore')).toBeInTheDocument();
    // Job A does NOT match because defensibility is not exceptional_direct_hire
    expect(screen.queryByText('AdjacentHigh')).not.toBeInTheDocument();
  });

  it('shows "Dock Panel" and "Dock to panel" title when Focus Mode is maximized', () => {
    render(<JobsView isMaximized={true} onToggleMaximize={vi.fn()} initialJobs={MOCK_TRACKED_JOBS} />);

    expect(screen.getByText('Dock Panel')).toBeInTheDocument();
    expect(screen.getByTitle('Dock to panel')).toBeInTheDocument();
    expect(screen.queryByText('Focus Mode')).not.toBeInTheDocument();
  });

  it('closes drawer without invoking Atlas when onDiscussWithAtlas is not provided', () => {
    render(<JobsView initialJobs={MOCK_TRACKED_JOBS} />);

    fireEvent.click(screen.getByText('Staff Technical Program Manager'));
    expect(screen.getByText('Overall Artemis Compatibility')).toBeInTheDocument();

    fireEvent.click(screen.getByText('Discuss with Atlas in Chat'));

    expect(screen.queryByText('Overall Artemis Compatibility')).not.toBeInTheDocument();
  });

  it.each([
    { stage: 'applied' as const, expected: 'PRESENTED' },
    { stage: 'inbox' as const, expected: 'PENDING_PRESENTATION' },
  ])('derives fallback presentationStatus "$expected" when the updated job omits it (stage: $stage)', async ({ stage, expected }) => {
    const fallbackJob = createMockTrackedJob({
      identityHash: 'job-no-presentation',
      company: 'Fallback Inc',
      title: 'Fallback Job',
      stage,
      presentationStatus: undefined as any,
    });
    vi.mocked(apiClient.updateTrackedJobApi).mockResolvedValueOnce(fallbackJob);

    render(<JobsView initialJobs={[fallbackJob]} />);

    fireEvent.click(screen.getByText('Fallback Job'));
    fireEvent.click(screen.getByRole('button', { name: /Application Tracker/i }));

    const salaryInput = screen.getByPlaceholderText(/e\.g\. \$240,000 \+ Equity/i);
    fireEvent.change(salaryInput, { target: { value: '$255,000' } });
    fireEvent.blur(salaryInput);

    await waitFor(() => {
      expect(apiClient.updateTrackedJobApi).toHaveBeenCalledWith(
        'job-no-presentation',
        expect.objectContaining({ presentationStatus: expected }),
      );
    });
  });

  it('surfaces a save-failure banner when an in-drawer edit fails to persist', async () => {
    vi.mocked(apiClient.updateTrackedJobApi).mockRejectedValueOnce(new Error('save boom'));

    render(<JobsView initialJobs={MOCK_TRACKED_JOBS} />);

    fireEvent.click(screen.getByText('Staff Technical Program Manager'));
    fireEvent.click(screen.getByRole('button', { name: /Application Tracker/i }));

    const notesInput = screen.getByPlaceholderText(/Add recruiter notes, referral names, or discussion topics\.\.\./i);
    fireEvent.change(notesInput, { target: { value: 'Edited notes' } });
    fireEvent.blur(notesInput);

    await waitFor(() => {
      expect(screen.getByText(/Failed to update job: save boom\. Rolled back changes\./i)).toBeInTheDocument();
    });
  });

  it('shows memory-update toast when archive succeeds with exclusions empty but memoryUpdated set', async () => {
    vi.mocked(apiClient.archiveTrackedJobApi).mockResolvedValueOnce({
      success: true,
      identityHash: 'anthropic-systems-lead-105',
      memoryUpdated: true,
      exclusionsAppended: [],
    });

    render(<JobsView initialJobs={MOCK_TRACKED_JOBS} />);

    fireEvent.click(screen.getAllByTitle('Archive or dismiss role')[0]);
    fireEvent.click(screen.getByText('Archive & Train Agent'));

    await waitFor(() => {
      expect(screen.getByText(/Atlas noted your feedback in long-term memory/i)).toBeInTheDocument();
    });
  });

  it('closes the detail drawer when the currently selected job is archived', async () => {
    vi.mocked(apiClient.archiveTrackedJobApi).mockResolvedValueOnce({
      success: true,
      identityHash: 'headway-staff-tpm-101',
      memoryUpdated: false,
      exclusionsAppended: [],
    });

    render(<JobsView initialJobs={MOCK_TRACKED_JOBS} />);

    fireEvent.click(screen.getByText('Staff Technical Program Manager'));
    expect(screen.getByText('Overall Artemis Compatibility')).toBeInTheDocument();

    const drawerArchiveBtn = screen.getByTitle('Archive or dismiss this role');
    fireEvent.click(drawerArchiveBtn);
    fireEvent.click(screen.getByText('Archive & Train Agent'));

    await waitFor(() => {
      expect(screen.queryByText('Overall Artemis Compatibility')).not.toBeInTheDocument();
    });
  });

  it('surfaces a discovery failure banner when the Artemis scan rejects', async () => {
    vi.mocked(apiClient.triggerJobDiscoveryApi).mockRejectedValueOnce(new Error('Rate limited'));

    render(<JobsView initialJobs={MOCK_TRACKED_JOBS} />);

    fireEvent.click(screen.getByRole('button', { name: /Run Artemis Scan/i }));

    await waitFor(() => {
      expect(screen.getByText(/Rate limited/i)).toBeInTheDocument();
    });
  });

  it('dismisses a non-error discovery notification and clears it from the banner', async () => {
    vi.mocked(apiClient.triggerJobDiscoveryApi).mockResolvedValueOnce({
      success: true,
      executionRecord: { jobsDiscoveredCount: 5, jobsPersistedCount: 2 } as any,
    });

    render(<JobsView initialJobs={MOCK_TRACKED_JOBS} />);

    fireEvent.click(screen.getByRole('button', { name: /Run Artemis Scan/i }));
    await waitFor(() => {
      expect(screen.getByText(/Artemis completed discovery: 2 high-fit matches in Inbox\./i)).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /^Dismiss$/i }));

    await waitFor(() => {
      expect(screen.queryByText(/Artemis completed discovery: 2 high-fit matches in Inbox\./i)).not.toBeInTheDocument();
    });
  });

  it('sorts inbox by publishedAt as a fallback when retrievedAt is absent per FR-004', () => {
    const alpha = createMockTrackedJob({
      identityHash: 'job-alpha',
      company: 'Alpha Corp',
      title: 'Alpha Eng',
      stage: 'inbox',
      retrievedAt: undefined as any,
      publishedAt: '2026-08-20T10:00:00.000Z',
    });
    const beta = createMockTrackedJob({
      identityHash: 'job-beta',
      company: 'Beta Corp',
      title: 'Beta Eng',
      stage: 'inbox',
      retrievedAt: undefined as any,
      publishedAt: '2026-08-25T10:00:00.000Z',
    });
    const gamma = createMockTrackedJob({
      identityHash: 'job-gamma',
      company: 'Gamma Corp',
      title: 'Gamma Eng',
      stage: 'inbox',
      retrievedAt: undefined as any,
      publishedAt: undefined as any,
    });

    render(<JobsView initialJobs={[alpha, beta, gamma]} />);

    const titles = screen.getAllByRole('heading', { level: 4 });
    const betaIndex = titles.findIndex((t) => t.textContent === 'Beta Eng');
    const alphaIndex = titles.findIndex((t) => t.textContent === 'Alpha Eng');
    const gammaIndex = titles.findIndex((t) => t.textContent === 'Gamma Eng');

    expect(betaIndex).toBeLessThan(alphaIndex);
    expect(alphaIndex).toBeLessThan(gammaIndex);
  });
});
