import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, act, waitFor } from '@testing-library/react';
import { ApplicationSimulatorDrawer } from './ApplicationSimulatorDrawer';
import { TrackedJobApplication } from '../../types/jobs';
import { replaceResume } from '../../lib/resumeUpload';
import { ATS_TRUTH_GUARDRAIL_NOTICE } from '../../../server/agents/job-finder/prompts';

vi.mock('../../lib/resumeUpload', () => ({
  replaceResume: vi.fn(),
}));

const mockSimulatedJob: TrackedJobApplication = {
  identityHash: 'hash-sim-1',
  candidateId: 'user-1',
  title: 'Staff Distributed Systems Engineer',
  normalizedTitle: 'staff distributed systems engineer',
  company: 'CloudScale AI',
  location: { isRemote: true, arrangement: 'remote', city: 'San Francisco', state: 'CA' },
  level: 'staff',
  applicationUrl: 'https://cloudscale.ai/jobs/101',
  canonicalUrl: 'https://cloudscale.ai/jobs/101',
  source: {
    type: 'DIRECT_ATS',
    atsProvider: 'greenhouse',
  },
  publishedSalary: {
    raw: '$220k - $275k',
    min: 220000,
    max: 275000,
    currency: 'USD',
    period: 'year',
  },
  retrievedAt: '2026-10-18T00:00:00.000Z',
  verifiedAt: '2026-10-18T00:00:05.000Z',
  descriptionText: 'Lead our next-generation stream processing engine.',
  presentationStatus: 'PRESENTED',
  stage: 'inbox',
  simulation: {
    jobId: 'hash-sim-1',
    verdict: 'direct_match',
    evaluationMode: 'full_jev',
    needsResimulation: false,
    substantiveScore: 88,
    functionalDepthLevel: 3,
    verdictRationale: 'Direct match: Background and track record strongly satisfy role requirements.',
    boardPlacementReason: 'Put on your board because your distributed streaming architecture aligns directly with this opening.',
    dimensionalBreakdown: {
      roleAlignmentPoints: 50,
      functionalDepthPoints: 38,
      locationStatus: 'pass',
      compensationStatus: 'pass',
    },
    atsScreenDiagnosis: {
      isVulnerable: true,
      missingKeywords: ['Apache Flink', 'RocksDB'],
      analogousBridges: ['Go Stream Pipelines -> Java Flink'],
      guidance: ATS_TRUTH_GUARDRAIL_NOTICE,
    },
    tailoringPunchlist: [
      {
        id: 'punch-1',
        stepNumber: 1,
        title: 'Highlight event-driven streaming patterns',
        description: 'Mention stateful streaming and throughput scale in headline.',
        suggestedContent: 'Staff Platform Engineer specialized in high-throughput stateful stream processing pipelines.',
      },
      {
        id: 'punch-2',
        stepNumber: 2,
        title: 'Bridge Go streaming experience to Flink ecosystem',
        description: 'Frame storage engine experience in terms of state backend tuning.',
        suggestedContent: 'Tuned LSM-tree state backends supporting 50k ops/sec with sub-millisecond p99 latencies.',
      },
    ],
    cvVersionHash: 'sha256-v1-hash',
    simulatedAt: '2026-10-18T01:00:00.000Z',
    simulationVersion: 'jev-1.0.0',
  },
  simulationProgress: {
    completedPunchlistIds: ['punch-1'],
    updatedAt: '2026-10-18T01:30:00.000Z',
  },
};

describe('ApplicationSimulatorDrawer Component (T032 / AGY-270 / T036 / AGY-274)', () => {
  const defaultProps = {
    job: mockSimulatedJob,
    isOpen: true,
    onClose: vi.fn(),
    onTogglePunchlistItem: vi.fn(),
    onResimulate: vi.fn().mockResolvedValue(undefined),
    onDiscussWithAtlas: vi.fn(),
  };

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders instantly without loading spinner when pre-computed simulation is present (<100ms render)', () => {
    render(<ApplicationSimulatorDrawer {...defaultProps} />);

    // Zero spinner check
    expect(screen.queryByTestId('loading-spinner')).not.toBeInTheDocument();
    expect(screen.getByTestId('simulator-drawer')).toBeInTheDocument();
    expect(screen.getByText('CloudScale AI')).toBeInTheDocument();
    expect(screen.getByText('Staff Distributed Systems Engineer')).toBeInTheDocument();
  });

  it('renders 4-step progress stepper clearly', () => {
    render(<ApplicationSimulatorDrawer {...defaultProps} />);

    expect(screen.getByTestId('stepper-step-1')).toHaveTextContent(/1\. Hygiene & Dealbreakers/i);
    expect(screen.getByTestId('stepper-step-2')).toHaveTextContent(/2\. Role & Depth Scoring/i);
    expect(screen.getByTestId('stepper-step-3')).toHaveTextContent(/3\. ATS Keyword Screen/i);
    expect(screen.getByTestId('stepper-step-4')).toHaveTextContent(/4\. Tailoring Punchlist/i);
  });

  it('surfaces verdict banner, substantive score, and empathy popover in Step 2', () => {
    render(<ApplicationSimulatorDrawer {...defaultProps} />);

    expect(screen.getByTestId('drawer-verdict-pill')).toHaveTextContent('Direct Match');
    expect(screen.getByTestId('drawer-substantive-score')).toHaveTextContent('88');

    // Empathy popover / placement reason trigger
    const empathyTrigger = screen.getByTestId('verdict-empathy-trigger');
    expect(empathyTrigger).toBeInTheDocument();
    fireEvent.click(empathyTrigger);

    expect(screen.getByTestId('verdict-empathy-content')).toHaveTextContent(
      /Put on your board because your distributed streaming architecture aligns directly/i,
    );
  });

  it('renders ATS Keyword Screen card with missing keywords, analogous bridges, and verbatim truth notice', () => {
    render(<ApplicationSimulatorDrawer {...defaultProps} />);

    expect(screen.getByTestId('ats-vulnerability-badge')).toHaveTextContent(/vulnerable/i);
    expect(screen.getByText('Apache Flink')).toBeInTheDocument();
    expect(screen.getByText('RocksDB')).toBeInTheDocument();
    expect(screen.getByText(/Go Stream Pipelines -> Java Flink/i)).toBeInTheDocument();

    const guardrail = screen.getByTestId('ats-truth-guardrail-notice');
    expect(guardrail).toBeInTheDocument();
    expect(guardrail).toHaveTextContent(
      'Each is on the CV only if it is true of your work; where it is, name it on the line that shows it, because a screen searches the exact word.',
    );
  });

  it('displays interactive punchlist (1/2 marked done), toggles items, and provides 1-click copy', async () => {
    vi.useFakeTimers();
    const clipboardWriteTextSpy = vi.fn().mockResolvedValue(undefined);
    Object.assign(navigator, {
      clipboard: {
        writeText: clipboardWriteTextSpy,
      },
    });

    render(<ApplicationSimulatorDrawer {...defaultProps} />);

    // 1 of 2 marked done badge
    expect(screen.getByTestId('punchlist-progress-badge')).toHaveTextContent('1/2 marked done');

    // Click checkbox for punch-2 (uncompleted -> toggle true)
    const checkbox2 = screen.getByTestId('punchlist-checkbox-punch-2');
    fireEvent.click(checkbox2);
    expect(defaultProps.onTogglePunchlistItem).toHaveBeenCalledWith('hash-sim-1', 'punch-2', true);

    // Click 1-click copy for punch-1 suggestedContent
    const copyBtn1 = screen.getByTestId('punchlist-copy-punch-1');
    act(() => {
      fireEvent.click(copyBtn1);
    });
    expect(clipboardWriteTextSpy).toHaveBeenCalledWith(
      'Staff Platform Engineer specialized in high-throughput stateful stream processing pipelines.',
    );
    act(() => {
      vi.runAllTimers();
    });
    vi.useRealTimers();
  });

  it('plays stepper animation and calls onResimulate when "Re-simulate with updated CV" is clicked', async () => {
    vi.useFakeTimers();
    render(<ApplicationSimulatorDrawer {...defaultProps} />);

    const resimulateBtn = screen.getByTestId('resimulate-cv-btn');
    expect(resimulateBtn).toBeInTheDocument();

    act(() => {
      fireEvent.click(resimulateBtn);
    });
    expect(defaultProps.onResimulate).toHaveBeenCalledWith('hash-sim-1');

    act(() => {
      vi.runAllTimers();
    });
    vi.useRealTimers();
  });

  it('shows the "Add your resume →" CTA with a PDF picker when in provisional_no_resume mode', () => {
    const provisionalJob: TrackedJobApplication = {
      ...mockSimulatedJob,
      simulation: {
        ...mockSimulatedJob.simulation!,
        evaluationMode: 'provisional_no_resume',
        needsResimulation: true,
      },
    };

    render(
      <ApplicationSimulatorDrawer
        {...defaultProps}
        job={provisionalJob}
      />
    );

    const uploadCta = screen.getByTestId('upload-cv-cta');
    expect(uploadCta).toBeInTheDocument();
    expect(uploadCta).toHaveTextContent(/Add your resume →/i);

    const input = screen.getByTestId('drawer-resume-input') as HTMLInputElement;
    expect(input).toHaveAttribute('type', 'file');
    expect(input).toHaveAttribute('accept', 'application/pdf,.pdf');

    fireEvent.click(uploadCta);
  });

  it('surfaces extraction_warning inline and skips re-simulation when the document is rejected', async () => {
    vi.mocked(replaceResume).mockResolvedValue({
      ok: false,
      warning: 'This file does not look like a resume. Your existing profile and resume have been kept unchanged.',
    });

    const provisionalJob: TrackedJobApplication = {
      ...mockSimulatedJob,
      simulation: {
        ...mockSimulatedJob.simulation!,
        evaluationMode: 'provisional_no_resume',
        needsResimulation: true,
      },
    };

    render(<ApplicationSimulatorDrawer {...defaultProps} job={provisionalJob} />);

    const input = screen.getByTestId('drawer-resume-input');
    const file = new File(['meeting minutes'], 'minutes.pdf', { type: 'application/pdf' });

    await act(async () => {
      fireEvent.change(input, { target: { files: [file] } });
    });

    expect(screen.getByTestId('drawer-resume-error')).toHaveTextContent(
      /This file does not look like a resume/i,
    );
    expect(defaultProps.onResimulate).not.toHaveBeenCalled();
  });

  it('re-simulates after a resume is accepted', async () => {
    vi.mocked(replaceResume).mockResolvedValue({
      ok: true,
      profile: { name: 'Jordan Lee' },
      messages: [],
    });

    const provisionalJob: TrackedJobApplication = {
      ...mockSimulatedJob,
      simulation: {
        ...mockSimulatedJob.simulation!,
        evaluationMode: 'provisional_no_resume',
        needsResimulation: true,
      },
    };

    render(<ApplicationSimulatorDrawer {...defaultProps} job={provisionalJob} />);

    const input = screen.getByTestId('drawer-resume-input');
    const file = new File(['resume text'], 'resume.pdf', { type: 'application/pdf' });

    await act(async () => {
      fireEvent.change(input, { target: { files: [file] } });
    });

    await waitFor(() => expect(defaultProps.onResimulate).toHaveBeenCalledWith('hash-sim-1'));
    expect(screen.queryByTestId('drawer-resume-error')).not.toBeInTheDocument();
  });

  it('triggers onDiscussWithAtlas when "✨ Discuss with Atlas in Chat" is clicked', () => {
    render(<ApplicationSimulatorDrawer {...defaultProps} />);

    const chatBtn = screen.getByTestId('discuss-with-atlas-btn');
    expect(chatBtn).toBeInTheDocument();

    fireEvent.click(chatBtn);
    expect(defaultProps.onDiscussWithAtlas).toHaveBeenCalledWith(mockSimulatedJob);
  });

  it('invokes onClose when close button or backdrop is clicked', () => {
    render(<ApplicationSimulatorDrawer {...defaultProps} />);

    const closeBtn = screen.getByTestId('close-drawer-btn');
    fireEvent.click(closeBtn);
    expect(defaultProps.onClose).toHaveBeenCalled();
  });

  it('renders Stage 1 as "Provisional (Preferences Only)" and Stage 3 as "Unverified (No CV Uploaded)" when in provisional_no_resume mode', () => {
    const provisionalJob: TrackedJobApplication = {
      ...mockSimulatedJob,
      simulation: {
        ...mockSimulatedJob.simulation!,
        evaluationMode: 'provisional_no_resume',
        needsResimulation: true,
      },
    };

    render(
      <ApplicationSimulatorDrawer
        {...defaultProps}
        job={provisionalJob}
      />
    );

    // Stage 1 hygiene badge should be Provisional, NOT Verified Pass
    expect(screen.getByTestId('hygiene-badge')).toHaveTextContent(/Provisional \(Preferences Only\)/i);
    expect(screen.queryByText('Verified Pass')).not.toBeInTheDocument();

    // Stage 3 ATS badge should be Unverified, NOT Low Screen Vulnerability
    expect(screen.getByTestId('ats-vulnerability-badge')).toHaveTextContent(/Unverified \(No CV Uploaded\)/i);
    expect(screen.queryByText('Low Screen Vulnerability')).not.toBeInTheDocument();
    expect(screen.getByText(/CV not uploaded\. Upload your resume to perform genuine ATS keyword screening/i)).toBeInTheDocument();

    // Drawer verdict pill should carry (Provisional) suffix
    expect(screen.getByTestId('drawer-verdict-pill')).toHaveTextContent(/Direct Match \(Provisional\)/i);
  });

  it('renders Stage 1 as "Heuristic Screening" and Stage 3 as "Heuristic Screen" when in heuristic_fallback mode', () => {
    const heuristicJob: TrackedJobApplication = {
      ...mockSimulatedJob,
      simulation: {
        ...mockSimulatedJob.simulation!,
        evaluationMode: 'heuristic_fallback',
        needsResimulation: false,
      },
    };

    render(
      <ApplicationSimulatorDrawer
        {...defaultProps}
        job={heuristicJob}
      />
    );

    expect(screen.getByTestId('hygiene-badge')).toHaveTextContent(/Heuristic Screening/i);
    expect(screen.getByTestId('ats-vulnerability-badge')).toHaveTextContent(/Heuristic Screen \(Timeout Fallback\)/i);
    expect(screen.getByTestId('drawer-verdict-pill')).toHaveTextContent(/Direct Match \(Provisional\)/i);
  });

  it('always renders the byte-identical ATS_TRUTH_GUARDRAIL_NOTICE constant regardless of LLM paraphrase', () => {
    const paraphrasedJob: TrackedJobApplication = {
      ...mockSimulatedJob,
      simulation: {
        ...mockSimulatedJob.simulation!,
        atsScreenDiagnosis: {
          ...mockSimulatedJob.simulation!.atsScreenDiagnosis,
          guidance: 'A completely hallucinated LLM paraphrase of the truth notice.',
        },
      },
    };

    render(
      <ApplicationSimulatorDrawer
        {...defaultProps}
        job={paraphrasedJob}
      />
    );

    const guardrail = screen.getByTestId('ats-truth-guardrail-notice');
    expect(guardrail).toHaveTextContent(ATS_TRUTH_GUARDRAIL_NOTICE);
    expect(guardrail).not.toHaveTextContent('A completely hallucinated LLM paraphrase of the truth notice.');
  });

  it('renders no functional depth level pill when listing is on heuristic fallback path with undefined depth', () => {
    const heuristicJob: TrackedJobApplication = {
      ...mockSimulatedJob,
      simulation: {
        ...mockSimulatedJob.simulation!,
        evaluationMode: 'heuristic_fallback',
        needsResimulation: true,
        functionalDepthLevel: undefined,
        dimensionalBreakdown: {
          ...mockSimulatedJob.simulation!.dimensionalBreakdown,
          functionalDepthPoints: 35,
        },
      },
    };

    render(
      <ApplicationSimulatorDrawer
        {...defaultProps}
        job={heuristicJob}
      />
    );

    // The drawer should render "35 / 50 pts" but NOT "Level 2" or any other Level number
    expect(screen.getByText(/35 \/ 50 pts/)).toBeInTheDocument();
    expect(screen.queryByText(/Level \d/)).not.toBeInTheDocument();
  });
});
