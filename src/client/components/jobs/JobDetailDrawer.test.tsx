import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { JobDetailDrawer } from './JobDetailDrawer';
import { TrackedJobApplication } from '../../types/jobs';
import { MOCK_TRACKED_JOBS } from '../../mocks/jobMocks';

const mockJob: TrackedJobApplication = {
  identityHash: 'temporal-principal-1',
  candidateId: 'test-user-123',
  title: 'Principal Distributed Systems Engineer',
  normalizedTitle: 'principal distributed systems engineer',
  company: 'Temporal',
  location: {
    city: 'Seattle',
    state: 'WA',
    country: 'USA',
    isRemote: true,
  },
  level: 'principal',
  applicationUrl: 'https://boards.greenhouse.io/temporal/jobs/501',
  canonicalUrl: 'https://temporal.io/careers/501',
  source: {
    type: 'DIRECT_ATS',
    atsProvider: 'greenhouse',
    sourcePlatform: 'greenhouse',
  },
  publishedAt: '2026-08-20T10:00:00Z',
  retrievedAt: '2026-08-28T09:00:00Z',
  verifiedAt: '2026-08-28T09:00:00Z',
  descriptionText: 'Temporal is looking for a Principal Engineer to scale workflow execution engines.',
  publishedSalary: {
    raw: '$250,000 - $300,000',
    min: 250000,
    max: 300000,
    currency: 'USD',
    period: 'year',
  },
  scoringDetails: {
    compositeScore: 94,
    rawSumScore: 94,
    rawSumWeight: 100,
    dimensions: {
      roleAlignment: {
        score: 19,
        weightUsed: 20,
        rationale: 'Strong staff-level systems background matching core requirements.',
        evidenceFieldRefs: ['descriptionText'],
      },
      technicalCompetencies: {
        score: 20,
        weightUsed: 20,
        rationale: 'Extensive distributed consensus, Raft, and Go experience.',
        evidenceFieldRefs: ['descriptionText'],
      },
      locationArrangement: {
        score: 20,
        weightUsed: 20,
        rationale: 'Fully remote matches candidate preference.',
        evidenceFieldRefs: ['location.isRemote'],
      },
      compensationFit: {
        score: 18,
        weightUsed: 20,
        rationale: 'Target band aligns within top quartile.',
        evidenceFieldRefs: ['publishedSalary'],
      },
      culturalFit: {
        score: 17,
        weightUsed: 20,
        rationale: 'Developer tools and open-source infrastructure alignment.',
        evidenceFieldRefs: ['descriptionText'],
      },
    },
    dealbreakerVectorApplied: [],
    isQualified: true,
    renormalizationLog: [],
  },
  presentationStatus: 'PENDING_PRESENTATION',
  stage: 'inbox',
  userNotes: 'Chat with hiring manager scheduled next week.',
  targetSalary: '$280,000 + equity',
  interviews: [
    {
      id: 'iv-1',
      name: 'Hiring Manager Screen',
      date: '2026-08-30',
      interviewerName: 'Alex Mercer',
      status: 'scheduled',
      notes: 'Focus on distributed consensus history',
    },
  ],
  checklist: [
    {
      id: 'task-1',
      task: 'Review Temporal architecture whitepaper',
      completed: false,
    },
    {
      id: 'task-2',
      task: 'Prepare GitHub link to open-source Raft implementation',
      completed: true,
    },
  ],
  contactName: 'Alex Mercer',
  contactRole: 'VP of Engineering',
  backgroundFit: {
    strengths: [
      '10+ years of distributed systems engineering with high-throughput workflow engines',
      'Extensive production experience with Raft, Paxos, and fault-tolerant state machines',
      'Strong open-source advocacy and technical community leadership',
    ],
    gaps: [
      'No direct prior experience with Temporal TypeScript SDK internals',
    ],
  },
};

describe('JobDetailDrawer (User Story 2 / T013)', () => {
  const mockOnClose = vi.fn();
  const mockOnUpdateJob = vi.fn();
  const mockOnDiscussWithAtlas = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders nothing when isOpen is false or job is null', () => {
    const { rerender } = render(
      <JobDetailDrawer
        job={null}
        isOpen={true}
        onClose={mockOnClose}
        onUpdateJob={mockOnUpdateJob}
        onDiscussWithAtlas={mockOnDiscussWithAtlas}
      />,
    );
    expect(screen.queryByText('Principal Distributed Systems Engineer')).not.toBeInTheDocument();

    rerender(
      <JobDetailDrawer
        job={mockJob}
        isOpen={false}
        onClose={mockOnClose}
        onUpdateJob={mockOnUpdateJob}
        onDiscussWithAtlas={mockOnDiscussWithAtlas}
      />,
    );
    expect(screen.queryByText('Principal Distributed Systems Engineer')).not.toBeInTheDocument();
  });

  it('renders job header with title, company, location, salary, and ATS provider', () => {
    render(
      <JobDetailDrawer
        job={mockJob}
        isOpen={true}
        onClose={mockOnClose}
        onUpdateJob={mockOnUpdateJob}
        onDiscussWithAtlas={mockOnDiscussWithAtlas}
      />,
    );

    expect(screen.getByText('Principal Distributed Systems Engineer')).toBeInTheDocument();
    expect(screen.getByText('Temporal')).toBeInTheDocument();
    expect(screen.getByText(/Seattle, WA/)).toBeInTheDocument();
    expect(screen.getByText('$250,000 - $300,000')).toBeInTheDocument();
    expect(screen.getByText('principal')).toBeInTheDocument();
    expect(screen.getByText('GREENHOUSE')).toBeInTheDocument();
  });

  it('triggers onDiscussWithAtlas when "Discuss with Atlas in Chat" is clicked', () => {
    render(
      <JobDetailDrawer
        job={mockJob}
        isOpen={true}
        onClose={mockOnClose}
        onUpdateJob={mockOnUpdateJob}
        onDiscussWithAtlas={mockOnDiscussWithAtlas}
      />,
    );

    const atlasBtn = screen.getByRole('button', { name: /Discuss with Atlas in Chat/i });
    fireEvent.click(atlasBtn);

    expect(mockOnDiscussWithAtlas).toHaveBeenCalledWith(mockJob);
    expect(mockOnClose).toHaveBeenCalledTimes(1);
  });

  it('allows stage switching directly via stage pill buttons', () => {
    render(
      <JobDetailDrawer
        job={mockJob}
        isOpen={true}
        onClose={mockOnClose}
        onUpdateJob={mockOnUpdateJob}
        onDiscussWithAtlas={mockOnDiscussWithAtlas}
      />,
    );

    const savedPill = screen.getByRole('button', { name: 'Saved' });
    fireEvent.click(savedPill);

    expect(mockOnUpdateJob).toHaveBeenCalledWith(
      expect.objectContaining({
        stage: 'saved',
        presentationStatus: 'PRESENTED',
      }),
    );
  });

  it('renders Artemis Fit tab with 5 dimension gauges, exact scores, weights, and rationales', () => {
    render(
      <JobDetailDrawer
        job={mockJob}
        isOpen={true}
        onClose={mockOnClose}
        onUpdateJob={mockOnUpdateJob}
        onDiscussWithAtlas={mockOnDiscussWithAtlas}
      />,
    );

    expect(screen.getByText('Overall Artemis Compatibility')).toBeInTheDocument();
    expect(screen.getByText('94')).toBeInTheDocument();

    // Verify all 5 dimensions
    expect(screen.getByText('Role Alignment')).toBeInTheDocument();
    expect(screen.getByText('19 / 20')).toBeInTheDocument();
    expect(screen.getByText(/Strong staff-level systems background/i)).toBeInTheDocument();

    expect(screen.getByText('Technical Competencies')).toBeInTheDocument();
    expect(screen.getAllByText('20 / 20').length).toBe(2);
    expect(screen.getByText(/Extensive distributed consensus, Raft, and Go experience/i)).toBeInTheDocument();

    expect(screen.getByText('Location & Arrangement')).toBeInTheDocument();
    expect(screen.getByText('Compensation Fit')).toBeInTheDocument();
    expect(screen.getByText('Culture & Environment')).toBeInTheDocument();
  });

  it('renders a simulation-only listing (no legacy scoringDetails) without crashing', () => {
    const { scoringDetails: _legacy, ...rest } = MOCK_TRACKED_JOBS[0];
    const simulationOnlyJob: TrackedJobApplication = { ...rest };
    expect(simulationOnlyJob.scoringDetails).toBeUndefined();
    expect(simulationOnlyJob.simulation).toBeDefined();

    render(
      <JobDetailDrawer
        job={simulationOnlyJob}
        isOpen={true}
        onClose={mockOnClose}
        onUpdateJob={mockOnUpdateJob}
        onDiscussWithAtlas={mockOnDiscussWithAtlas}
      />,
    );

    expect(screen.getByText('Overall Artemis Compatibility')).toBeInTheDocument();
    expect(
      screen.getByTestId('drawer-composite-score'),
    ).toHaveTextContent(String(simulationOnlyJob.simulation!.substantiveScore));
    expect(screen.queryByText('Dimensional Score Breakdown')).not.toBeInTheDocument();
  });

  it('renders an explicit no-score state when neither scoringDetails nor simulation exist', () => {
    const { scoringDetails: _legacy, simulation: _sim, ...rest } = mockJob;
    render(
      <JobDetailDrawer
        job={rest as TrackedJobApplication}
        isOpen={true}
        onClose={mockOnClose}
        onUpdateJob={mockOnUpdateJob}
        onDiscussWithAtlas={mockOnDiscussWithAtlas}
      />,
    );

    expect(screen.getByTestId('drawer-composite-score')).toHaveTextContent('—');
    expect(screen.queryByText('Dimensional Score Breakdown')).not.toBeInTheDocument();
  });

  it('renders Candidate Background vs Role Fit comparison section per FR-005', () => {
    render(
      <JobDetailDrawer
        job={mockJob}
        isOpen={true}
        onClose={mockOnClose}
        onUpdateJob={mockOnUpdateJob}
        onDiscussWithAtlas={mockOnDiscussWithAtlas}
      />,
    );

    expect(screen.getByText('Candidate Background vs. Role Fit')).toBeInTheDocument();
    expect(screen.getByText('Core Profile Strengths & Overlaps')).toBeInTheDocument();
    expect(
      screen.getByText(/10\+ years of distributed systems engineering with high-throughput workflow engines/i),
    ).toBeInTheDocument();

    expect(screen.getByText('Growth Areas & Potential Gaps')).toBeInTheDocument();
    expect(
      screen.getByText(/No direct prior experience with Temporal TypeScript SDK internals/i),
    ).toBeInTheDocument();
  });

  it('derives background fit fallback highlights when backgroundFit is not provided', () => {
    const jobWithoutBackgroundFit: TrackedJobApplication = {
      ...mockJob,
      backgroundFit: undefined,
    };

    render(
      <JobDetailDrawer
        job={jobWithoutBackgroundFit}
        isOpen={true}
        onClose={mockOnClose}
        onUpdateJob={mockOnUpdateJob}
        onDiscussWithAtlas={mockOnDiscussWithAtlas}
      />,
    );

    expect(screen.getByText('Candidate Background vs. Role Fit')).toBeInTheDocument();
    expect(screen.getByText('Key Profile Overlaps')).toBeInTheDocument();
    expect(
      screen.getAllByText(/Strong staff-level systems background matching core requirements/i).length,
    ).toBeGreaterThanOrEqual(1);
    expect(
      screen.getAllByText(/Extensive distributed consensus, Raft, and Go experience/i).length,
    ).toBeGreaterThanOrEqual(1);
  });

  it('supports backgroundFit nested inside scoringDetails (data-model compatibility)', () => {
    const jobWithNestedFit: TrackedJobApplication = {
      ...mockJob,
      backgroundFit: undefined,
      scoringDetails: {
        ...mockJob.scoringDetails,
        backgroundFit: {
          strengths: ['Nested scoring strength: deep consensus algorithms expertise'],
          gaps: ['Nested scoring gap: none'],
        },
      } as any,
    };

    render(
      <JobDetailDrawer
        job={jobWithNestedFit}
        isOpen={true}
        onClose={mockOnClose}
        onUpdateJob={mockOnUpdateJob}
        onDiscussWithAtlas={mockOnDiscussWithAtlas}
      />,
    );

    expect(
      screen.getByText(/Nested scoring strength: deep consensus algorithms expertise/i),
    ).toBeInTheDocument();
  });

  describe('Application Tracker Tab (FR-006, FR-007, FR-008)', () => {
    beforeEach(() => {
      render(
        <JobDetailDrawer
          job={mockJob}
          isOpen={true}
          onClose={mockOnClose}
          onUpdateJob={mockOnUpdateJob}
          onDiscussWithAtlas={mockOnDiscussWithAtlas}
        />,
      );

      // Switch to Application Tracker tab
      const trackerTab = screen.getByRole('button', { name: /Application Tracker/i });
      fireEvent.click(trackerTab);
    });

    it('renders checklist items and allows toggling completion status', () => {
      const task1Checkbox = screen.getByRole('checkbox', {
        name: /Review Temporal architecture whitepaper/i,
      });
      expect(task1Checkbox).not.toBeChecked();

      fireEvent.click(task1Checkbox);

      expect(mockOnUpdateJob).toHaveBeenCalledWith(
        expect.objectContaining({
          checklist: [
            expect.objectContaining({ id: 'task-1', completed: true }),
            expect.objectContaining({ id: 'task-2', completed: true }),
          ],
        }),
      );
    });

    it('allows deleting a checklist task', () => {
      const deleteButtons = screen.getAllByTitle('Delete task');
      expect(deleteButtons.length).toBeGreaterThan(0);
      fireEvent.click(deleteButtons[0]);

      expect(mockOnUpdateJob).toHaveBeenCalledWith(
        expect.objectContaining({
          checklist: [
            expect.objectContaining({ id: 'task-2' }),
          ],
        }),
      );
    });

    it('allows adding a new custom checklist task per FR-007', () => {
      const taskInput = screen.getByPlaceholderText(/Add custom preparation task\.\.\./i);
      const addTaskBtn = screen.getByRole('button', { name: /Add Task/i });

      fireEvent.change(taskInput, { target: { value: 'Prepare system design demo' } });
      fireEvent.click(addTaskBtn);

      expect(mockOnUpdateJob).toHaveBeenCalledWith(
        expect.objectContaining({
          checklist: expect.arrayContaining([
            expect.objectContaining({
              task: 'Prepare system design demo',
              completed: false,
            }),
          ]),
        }),
      );
    });

    it('allows scheduling a new interview round per FR-006', () => {
      const scheduleToggle = screen.getByRole('button', { name: /Schedule Round/i });
      fireEvent.click(scheduleToggle);

      const roundNameInput = screen.getByPlaceholderText(/Round name \(e\.g\. System Design\)/i);
      const dateInput = screen.getByPlaceholderText(/Date \(YYYY-MM-DD\)/i);
      const interviewerInput = screen.getByPlaceholderText(/Interviewer name or panel/i);
      const addRoundBtn = screen.getByRole('button', { name: /Schedule Round/i });

      fireEvent.change(roundNameInput, { target: { value: 'System Architecture Deep Dive' } });
      fireEvent.change(dateInput, { target: { value: '2026-09-05' } });
      fireEvent.change(interviewerInput, { target: { value: 'CTO & Principal Arch' } });
      fireEvent.click(addRoundBtn);

      expect(mockOnUpdateJob).toHaveBeenCalledWith(
        expect.objectContaining({
          interviews: expect.arrayContaining([
            expect.objectContaining({
              name: 'System Architecture Deep Dive',
              date: '2026-09-05',
              interviewerName: 'CTO & Principal Arch',
              status: 'scheduled',
            }),
          ]),
        }),
      );
    });

    it('allows toggling interview status and deleting an interview round', () => {
      const toggleBtn = screen.getByTitle('Mark as completed');
      fireEvent.click(toggleBtn);

      expect(mockOnUpdateJob).toHaveBeenCalledWith(
        expect.objectContaining({
          interviews: [
            expect.objectContaining({ id: 'iv-1', status: 'completed' }),
          ],
        }),
      );

      const deleteIvBtn = screen.getByTitle('Remove interview round');
      fireEvent.click(deleteIvBtn);

      expect(mockOnUpdateJob).toHaveBeenCalledWith(
        expect.objectContaining({
          interviews: [],
        }),
      );
    });

    it('auto-saves candidate target compensation and notes on blur per FR-008', () => {
      const salaryInput = screen.getByPlaceholderText(/e\.g\. \$240,000 \+ Equity/i);
      fireEvent.change(salaryInput, { target: { value: '$290,000' } });
      fireEvent.blur(salaryInput);

      expect(mockOnUpdateJob).toHaveBeenCalledWith(
        expect.objectContaining({
          targetSalary: '$290,000',
        }),
      );

      const notesTextarea = screen.getByPlaceholderText(/Add recruiter notes, referral names, or discussion topics\.\.\./i);
      fireEvent.change(notesTextarea, { target: { value: 'Updated recruiter feedback notes.' } });
      fireEvent.blur(notesTextarea);

      expect(mockOnUpdateJob).toHaveBeenCalledWith(
        expect.objectContaining({
          userNotes: 'Updated recruiter feedback notes.',
        }),
      );
    });
  });

  it('saves pending notes when drawer closes without prior blur (keystroke safety)', () => {
    render(
      <JobDetailDrawer
        job={mockJob}
        isOpen={true}
        onClose={mockOnClose}
        onUpdateJob={mockOnUpdateJob}
        onDiscussWithAtlas={mockOnDiscussWithAtlas}
      />,
    );

    // Switch to tracker tab
    fireEvent.click(screen.getByRole('button', { name: /Application Tracker/i }));

    const notesTextarea = screen.getByPlaceholderText(/Add recruiter notes, referral names, or discussion topics\.\.\./i);
    fireEvent.change(notesTextarea, { target: { value: 'Urgent note typed without clicking away.' } });

    // Click close button immediately without blurring textarea
    const closeBtn = screen.getByRole('button', { name: /Close drawer/i });
    fireEvent.click(closeBtn);

    expect(mockOnUpdateJob).toHaveBeenCalledWith(
      expect.objectContaining({
        userNotes: 'Urgent note typed without clicking away.',
      }),
    );
    expect(mockOnClose).toHaveBeenCalledTimes(1);
  });

  it('dismisses drawer and flushes notes on Escape key press', () => {
    render(
      <JobDetailDrawer
        job={mockJob}
        isOpen={true}
        onClose={mockOnClose}
        onUpdateJob={mockOnUpdateJob}
        onDiscussWithAtlas={mockOnDiscussWithAtlas}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: /Application Tracker/i }));
    const notesTextarea = screen.getByPlaceholderText(/Add recruiter notes, referral names, or discussion topics\.\.\./i);
    fireEvent.change(notesTextarea, { target: { value: 'Unsaved note before Escape' } });

    fireEvent.keyDown(window, { key: 'Escape' });

    expect(mockOnUpdateJob).toHaveBeenCalledWith(
      expect.objectContaining({
        userNotes: 'Unsaved note before Escape',
      }),
    );
    expect(mockOnClose).toHaveBeenCalledTimes(1);
  });

  it('renders Job Posting description tab correctly', () => {
    render(
      <JobDetailDrawer
        job={mockJob}
        isOpen={true}
        onClose={mockOnClose}
        onUpdateJob={mockOnUpdateJob}
        onDiscussWithAtlas={mockOnDiscussWithAtlas}
      />,
    );

    const descTab = screen.getByRole('button', { name: /Job Posting/i });
    fireEvent.click(descTab);

    expect(screen.getByText('Role Overview')).toBeInTheDocument();
    expect(
      screen.getByText(/Temporal is looking for a Principal Engineer to scale workflow execution engines\./i),
    ).toBeInTheDocument();
    expect(screen.getByText(/Discovered via greenhouse/i)).toBeInTheDocument();
  });

  it('renders flattened ATS job descriptions into structured markdown headings and list items (AGY-182)', () => {
    const rawJob: TrackedJobApplication = {
      ...mockJob,
      identityHash: 'job-unstructured-123',
      descriptionText:
        "Role Overview ABOUT THE TEAM OpenAI's Enterprise team builds AI-powered enterprise products. IN THIS ROLE, YOU WILL: - Drive technical strategy and execution. - Partner with engineering teams. About OpenAI OpenAI is an AI research company.",
    };

    render(
      <JobDetailDrawer
        job={rawJob}
        isOpen={true}
        onClose={mockOnClose}
        onUpdateJob={mockOnUpdateJob}
        onDiscussWithAtlas={mockOnDiscussWithAtlas}
      />,
    );

    const descTab = screen.getByRole('button', { name: /Job Posting/i });
    fireEvent.click(descTab);

    expect(screen.getByRole('heading', { level: 3, name: /ABOUT THE TEAM/i })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 3, name: /IN THIS ROLE, YOU WILL:/i })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 3, name: /About OpenAI/i })).toBeInTheDocument();
    expect(screen.getByText(/Drive technical strategy and execution\./i)).toBeInTheDocument();
    expect(screen.getByText(/Partner with engineering teams\./i)).toBeInTheDocument();
  });

  it('renders company market context badges and executive advisor take card (T077 / AGY-189)', () => {
    const marketJob: TrackedJobApplication = {
      ...mockJob,
      companyMarketContext: {
        category: 'AI Cloud / GPU Compute',
        fundingContext: 'Raised $305M Series B ($3.3B valuation)',
        hiringSignal: 'Scaling cluster design team post-round',
      },
      advisorTake: [
        'Direct alignment with your compute cluster experience.',
        'Strong Series B funding provides runway.',
        'Focus on distributed systems in the technical round.',
      ],
    };

    render(
      <JobDetailDrawer
        job={marketJob}
        isOpen={true}
        onClose={mockOnClose}
        onUpdateJob={mockOnUpdateJob}
        onDiscussWithAtlas={mockOnDiscussWithAtlas}
      />,
    );

    // Badges in header
    expect(screen.getByTestId('drawer-market-category')).toHaveTextContent('AI Cloud / GPU Compute');
    expect(screen.getByTestId('drawer-funding-context')).toHaveTextContent('Raised $305M Series B ($3.3B valuation)');
    expect(screen.getByTestId('drawer-hiring-signal')).toHaveTextContent('Scaling cluster design team post-round');

    // Advisor Take card in Fit tab
    expect(screen.getByTestId('drawer-advisor-take-card')).toBeInTheDocument();
    expect(screen.getByText(/Direct alignment with your compute cluster experience\./i)).toBeInTheDocument();
    expect(screen.getByText(/Strong Series B funding provides runway\./i)).toBeInTheDocument();
  });
});
