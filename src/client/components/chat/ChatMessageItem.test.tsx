import React from 'react';
import { render, screen, within } from '@testing-library/react';
import { describe, it, expect } from 'vitest';
import { ChatMessageItem } from './ChatMessageItem';
import { Message } from '../../types';

describe('ChatMessageItem', () => {
  // Tests: ChatMessageItem rendering and behaviors
  it('renders a user message correctly', () => {
    const msg: Message = { id: '1', text: 'Hello coach', sender: 'user', timestamp: '2025-01-01T00:00:00.000Z' };
    const { container } = render(<ChatMessageItem msg={msg} showLoading={false} />);

    expect(screen.getByText('Hello coach')).toBeInTheDocument();
    // Verify user styling (e.g. justify-end)
    expect(container.firstChild).toHaveClass('justify-end');
  });

  it('renders a coach message correctly', () => {
    const msg: Message = { id: '2', text: 'Hello user', sender: 'coach', timestamp: '2025-01-01T00:00:00.000Z' };
    const { container } = render(<ChatMessageItem msg={msg} showLoading={false} />);

    expect(screen.getByText('Hello user')).toBeInTheDocument();
    // Verify coach styling (e.g. justify-start)
    expect(container.firstChild).toHaveClass('justify-start');

    // Check for avatar
    expect(screen.getByText('A')).toBeInTheDocument();
  });

  it('renders markdown correctly', () => {
    const msg: Message = { id: '3', text: '**Bold text**', sender: 'coach', timestamp: '2025-01-01T00:00:00.000Z' };
    render(<ChatMessageItem msg={msg} showLoading={false} />);

    const boldElement = screen.getByText('Bold text');
    expect(boldElement.tagName).toBe('STRONG');
  });

  it('handles showLoading state properly when text is empty for coach', () => {
    const msg: Message = { id: '4', text: '', sender: 'coach', timestamp: '2025-01-01T00:00:00.000Z' };
    const { container } = render(<ChatMessageItem msg={msg} showLoading={true} />);

    // LoadingAnimation component has a specific structure or test ID we could check,
    // but looking for the avatar and the specific class for loading is a good proxy.
    expect(screen.getByText('A')).toBeInTheDocument();
    expect(container.firstChild).toHaveClass('items-center'); // isOnlyLoading true condition
  });

  it('does not show loading animation when text is not empty', () => {
    const msg: Message = { id: '5', text: 'Here is some text', sender: 'coach', timestamp: '2025-01-01T00:00:00.000Z' };
    const { container } = render(<ChatMessageItem msg={msg} showLoading={true} />);

    expect(screen.getByText('Here is some text')).toBeInTheDocument();
    expect(container.firstChild).toHaveClass('items-start'); // isOnlyLoading false condition
  });

  it('renders Context Handoff Card when jobContext is attached to user message (US3 / T019)', () => {
    const msg: Message = {
      id: '6',
      text: "Let's discuss the Temporal role!",
      sender: 'user',
      timestamp: '2025-01-01T00:00:00.000Z',
      jobContext: {
        identityHash: 'temporal-101',
        title: 'Principal Distributed Systems Engineer',
        company: 'Temporal',
        location: 'Seattle, WA (Remote)',
        salaryBand: '$250k - $300k',
        compositeScore: 94,
        backgroundFit: {
          strengths: ['10+ years Go & Raft consensus experience'],
          gaps: [],
        },
      },
    };

    render(<ChatMessageItem msg={msg} showLoading={false} />);

    const card = screen.getByTestId('context-handoff-card');
    expect(card).toBeInTheDocument();
    expect(within(card).getByText('Active Job Consultation')).toBeInTheDocument();
    expect(within(card).getByText('94% Match')).toBeInTheDocument();
    expect(within(card).getByText('Principal Distributed Systems Engineer')).toBeInTheDocument();
    expect(within(card).getByText(/Temporal/)).toBeInTheDocument();
    expect(within(card).getByText(/Seattle, WA \(Remote\)/)).toBeInTheDocument();
    expect(within(card).getByText(/10\+ years Go & Raft consensus experience/)).toBeInTheDocument();
    expect(screen.getByText("Let's discuss the Temporal role!")).toBeInTheDocument();
  });

  it('renders simulation verdict pill and boardPlacementReason when simulation is attached to jobContext (US5 / T037)', () => {
    const msg: Message = {
      id: '8',
      text: "Let's review the CloudScale AI role simulation!",
      sender: 'user',
      timestamp: '2025-01-01T00:00:00.000Z',
      jobContext: {
        identityHash: 'cloudscale-101',
        title: 'Staff Distributed Systems Engineer',
        company: 'CloudScale AI',
        location: 'San Francisco, CA (Remote)',
        compositeScore: 88,
        simulation: {
          jobId: 'job-sim-1',
          verdict: 'direct_match',
          substantiveScore: 88,
          boardPlacementReason: 'Strong overlap in distributed streaming and consensus protocols.',
          verdictRationale: 'Strong direct match in distributed systems.',
          functionalDepthLevel: 3,
          dimensionalBreakdown: {
            roleAlignmentPoints: 50,
            functionalDepthPoints: 38,
            locationStatus: 'pass',
            compensationStatus: 'pass',
          },
          atsScreenDiagnosis: {
            isVulnerable: false,
            missingKeywords: ['Flink'],
            analogousBridges: [],
            guidance: 'Each is on the CV only if it is true of your work; where it is, name it on the line that shows it, because a screen searches the exact word.',
          },
          tailoringPunchlist: [],
          evaluationMode: 'full_jev',
          simulatedAt: '2026-03-30T12:00:00.000Z',
          simulationVersion: '1.0.0',
          cvVersionHash: 'cv-hash-1',
          needsResimulation: false,
        },
      },
    };

    render(<ChatMessageItem msg={msg} showLoading={false} />);

    const card = screen.getByTestId('context-handoff-card');
    expect(card).toBeInTheDocument();
    const verdictPill = screen.getByTestId('chat-verdict-pill');
    expect(verdictPill).toHaveTextContent('Direct Match');
    const reason = screen.getByTestId('chat-board-placement-reason');
    expect(reason).toHaveTextContent('Strong overlap in distributed streaming and consensus protocols.');
  });
});

