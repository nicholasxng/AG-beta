import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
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

  it('renders mounted MarketBriefingCard directly above Kanban board (T024)', async () => {
    render(<JobsView initialJobs={MOCK_TRACKED_JOBS} />);

    expect(screen.getByText(/Market Pulse & Intel/i)).toBeInTheDocument();
    await waitFor(() => {
      expect(screen.getByText('Stripe expanding Payments team.')).toBeInTheDocument();
    });
  });

  it('renders pipeline title and all 5 MVP Kanban columns', async () => {
    render(<JobsView initialJobs={MOCK_TRACKED_JOBS} />);

    expect(screen.getByText('Job Pipeline')).toBeInTheDocument();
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

  it('renders "Research Playbooks" button and opens DossierDrawer on click (T035)', async () => {
    render(<JobsView initialJobs={MOCK_TRACKED_JOBS} />);

    const dossierButton = screen.getByRole('button', { name: /Research Playbooks/i });
    expect(dossierButton).toBeInTheDocument();

    fireEvent.click(dossierButton);

    expect(screen.getByTestId('dossier-drawer')).toBeInTheDocument();
    expect(screen.getByText('Intelligence Dossier')).toBeInTheDocument();
  });
});
