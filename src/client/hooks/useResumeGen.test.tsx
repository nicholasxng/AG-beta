/**
 * @vitest-environment jsdom
 */
import React from 'react';
import { render, screen, act, waitFor } from '@testing-library/react';
import { vi, describe, it, expect, beforeEach } from 'vitest';
import { useResumeGen } from './useResumeGen';
import * as apiClient from '../lib/apiClient';

vi.mock('../lib/apiClient');

const mockJobs = [{ company: 'Acme', title: 'Engineer' } as any];

// Stateful harness to observe step and error transitions
function StatefulHarness() {
  const [step, setStep] = React.useState('setup');
  const [error, setError] = React.useState<string | null>(null);

  const { generatedResume, selectedJobIndex, generateResume } = useResumeGen({
    workflowThreadId: 'thread-123',
    assessedJobs: mockJobs,
    setCurrentStep: (s) => setStep(s as string),
    setError,
  });

  return (
    <div>
      <div data-testid="step">{step}</div>
      <div data-testid="error">{error || ''}</div>
      <div data-testid="generated-resume">{generatedResume}</div>
      <div data-testid="selected-index">{selectedJobIndex === null ? 'null' : selectedJobIndex}</div>
      <button data-testid="btn-generate" onClick={() => generateResume(0)}>
        Generate
      </button>
    </div>
  );
}

describe('useResumeGen', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('transitions to resume step on success', async () => {
    vi.mocked(apiClient.resumeWorkflowStreamingApi).mockImplementationOnce(async (_payload, onChunk) => {
      onChunk('resume chunk');
      return { generatedResume: 'Full Resume Text' };
    });

    render(<StatefulHarness />);

    await act(async () => {
      screen.getByTestId('btn-generate').click();
    });

    await waitFor(() => {
      expect(screen.getByTestId('step').textContent).toBe('resume');
      expect(screen.getByTestId('generated-resume').textContent).toBe('Full Resume Text');
      expect(screen.getByTestId('selected-index').textContent).toBe('0');
    });
  });

  it('sets error when API throws', async () => {
    vi.mocked(apiClient.resumeWorkflowStreamingApi).mockRejectedValueOnce(new Error('Generation Failed'));

    render(<StatefulHarness />);

    await act(async () => {
      screen.getByTestId('btn-generate').click();
    });

    await waitFor(() => {
      expect(screen.getByTestId('error').textContent).toBe('Generation Failed');
    });
    // Step should remain 'setup'
    expect(screen.getByTestId('step').textContent).toBe('setup');
    expect(screen.getByTestId('generated-resume').textContent).toBe('');
  });

  it('SSE chunks are accumulated with STREAM: prefix pattern', async () => {
    const capturedLogs: string[] = [];

    // Mock progressStore to capture setState calls
    const { progressStore } = await import('../lib/ProgressStore');
    const originalSetState = progressStore.setState.bind(progressStore);
    vi.spyOn(progressStore, 'setState').mockImplementation((updater: any) => {
      if (typeof updater === 'function') {
        const prev = { logs: capturedLogs, progress: 0, status: '' };
        const next = updater(prev as any);
        if (next?.logs) capturedLogs.push(...next.logs.filter((l: string) => l.startsWith('STREAM:')));
      }
    });

    vi.mocked(apiClient.resumeWorkflowStreamingApi).mockImplementationOnce(async (_payload, onChunk) => {
      onChunk('Hello');
      onChunk(' World');
      return { generatedResume: 'Hello World' };
    });

    render(<StatefulHarness />);

    await act(async () => {
      screen.getByTestId('btn-generate').click();
    });

    await waitFor(() => {
      expect(screen.getByTestId('step').textContent).toBe('resume');
    });

    // At least one STREAM: prefixed log was captured
    expect(capturedLogs.some((l) => l.startsWith('STREAM:'))).toBe(true);

    vi.mocked(progressStore.setState).mockRestore?.();
  });

  // Tests: Handles missing result object
  it('sets error when result is null (connection closed)', async () => {
    vi.mocked(apiClient.resumeWorkflowStreamingApi).mockResolvedValueOnce(null as any);

    render(<StatefulHarness />);

    await act(async () => {
      screen.getByTestId('btn-generate').click();
    });

    await waitFor(() => {
      expect(screen.getByTestId('error').textContent).toBe('Connection closed abruptly.');
    });
  });

  // Tests: Handles explicit error from API result
  it('sets error when result contains an error property', async () => {
    vi.mocked(apiClient.resumeWorkflowStreamingApi).mockResolvedValueOnce({ error: 'Custom API Error' } as any);

    render(<StatefulHarness />);

    await act(async () => {
      screen.getByTestId('btn-generate').click();
    });

    await waitFor(() => {
      expect(screen.getByTestId('error').textContent).toBe('Custom API Error');
    });
  });
});
