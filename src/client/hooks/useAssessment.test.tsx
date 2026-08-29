/**
 * @vitest-environment jsdom
 */
import React from 'react';
import { render, screen, act, waitFor } from '@testing-library/react';
import { vi, describe, it, expect, beforeEach } from 'vitest';
import { useAssessment } from './useAssessment';
import * as apiClient from '../lib/apiClient';

vi.mock('../lib/apiClient');
vi.mock('../lib/auth', () => ({ db: {}, auth: null }));
vi.mock('../lib/firestoreErrors', () => ({
  handleFirestoreError: vi.fn((err) => {
    throw err;
  }),
  OperationType: { WRITE: 'write' },
}));
vi.mock('firebase/firestore', () => ({
  setDoc: vi.fn().mockResolvedValue({}),
  doc: vi.fn(),
  serverTimestamp: vi.fn(),
}));

import type { User } from 'firebase/auth';
const mockUser = { uid: 'test-user' } as unknown as User;

const mockAssessmentConfig = {
  model: 'model-1',
  fallbackModel: 'fallback-1',
  temperature: 0.5,
  thinkingLevel: 'HIGH' as const,
};

function TestHarness({ background = 'My background' }: { background?: string }) {
  const setCurrentStep = vi.fn();
  const setError = vi.fn();
  const setWorkflowThreadId = vi.fn();

  const { assessedJobs, assessments, assessSpecificJob } = useAssessment({
    user: mockUser,
    workflowThreadId: null,
    setWorkflowThreadId,
    background,
    setCurrentStep,
    setError,
  });

  return (
    <div>
      <div data-testid="assessed-count">{assessedJobs.length}</div>
      <div data-testid="assessment-count">{assessments.length}</div>
      <button data-testid="btn-assess" onClick={() => assessSpecificJob({ company: 'Acme', title: 'Engineer' } as any)}>
        Assess
      </button>
    </div>
  );
}

// Stateful harness to observe step and error transitions
function StatefulHarness({ background = 'My background' }: { background?: string }) {
  const [step, setStep] = React.useState('setup');
  const [error, setError] = React.useState<string | null>(null);
  const setWorkflowThreadId = vi.fn();

  const { assessedJobs, assessSpecificJob } = useAssessment({
    user: mockUser,
    workflowThreadId: null,
    setWorkflowThreadId,
    background,
    setCurrentStep: (s) => setStep(s as string),
    setError,
  });

  return (
    <div>
      <div data-testid="step">{step}</div>
      <div data-testid="error">{error || ''}</div>
      <div data-testid="assessed-count">{assessedJobs.length}</div>
      <button data-testid="btn-assess" onClick={() => assessSpecificJob({ company: 'Acme', title: 'Engineer' } as any)}>
        Assess
      </button>
    </div>
  );
}

describe('useAssessment', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('transitions to assessment step on success', async () => {
    vi.mocked(apiClient.startWorkflowStreamingApi).mockImplementationOnce(async (_payload, _signal, onChunk) => {
      onChunk('test chunk');
      return {
        jobs: [{ company: 'Acme', title: 'Engineer' }],
        assessments: [{ score: 80 }],
      };
    });

    render(<StatefulHarness />);

    await act(async () => {
      screen.getByTestId('btn-assess').click();
    });

    await waitFor(() => {
      expect(screen.getByTestId('step').textContent).toBe('assessment');
      expect(screen.getByTestId('assessed-count').textContent).toBe('1');
    });
  });

  it('sets error when background is empty', async () => {
    render(<StatefulHarness background="" />);

    await act(async () => {
      screen.getByTestId('btn-assess').click();
    });

    await waitFor(() => {
      expect(screen.getByTestId('error').textContent).toBe('Please provide your background first.');
    });
    expect(apiClient.startWorkflowStreamingApi).not.toHaveBeenCalled();
  });

  it('sets error when API throws', async () => {
    vi.mocked(apiClient.startWorkflowStreamingApi).mockRejectedValueOnce(new Error('Server error'));

    render(<StatefulHarness />);

    await act(async () => {
      screen.getByTestId('btn-assess').click();
    });

    await waitFor(() => {
      expect(screen.getByTestId('error').textContent).toBe('Server error');
    });
    // Step should remain 'setup'
    expect(screen.getByTestId('step').textContent).toBe('setup');
  });

  it('falls back to localStorage when Firestore setDoc times out', async () => {
    const { setDoc } = await import('firebase/firestore');
    vi.mocked(setDoc).mockImplementationOnce(
      () => new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), 10)),
    );

    // handleFirestoreError must throw so the outer catch writes to localStorage
    const { handleFirestoreError } = await import('../lib/firestoreErrors');
    vi.mocked(handleFirestoreError).mockImplementationOnce((err) => {
      throw err;
    });

    vi.mocked(apiClient.startWorkflowStreamingApi).mockImplementationOnce(async (_payload, _signal, onChunk) => {
      onChunk('chunk');
      return {
        jobs: [{ company: 'Acme', title: 'Engineer' }],
        assessments: [],
      };
    });

    vi.mocked(global.localStorage.getItem).mockReturnValue('[]');

    render(<StatefulHarness />);

    await act(async () => {
      screen.getByTestId('btn-assess').click();
    });

    await waitFor(() => {
      expect(screen.getByTestId('step').textContent).toBe('assessment');
    });

    // localStorage.setItem should have been called to persist the seen job
    expect(global.localStorage.setItem).toHaveBeenCalled();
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

    vi.mocked(apiClient.startWorkflowStreamingApi).mockImplementationOnce(async (_payload, _signal, onChunk) => {
      onChunk('Hello');
      onChunk(' World');
      return { jobs: [{ company: 'A', title: 'B' }], assessments: [] };
    });

    render(<StatefulHarness />);

    await act(async () => {
      screen.getByTestId('btn-assess').click();
    });

    await waitFor(() => {
      expect(screen.getByTestId('step').textContent).toBe('assessment');
    });

    // At least one STREAM: prefixed log was captured
    expect(capturedLogs.some((l) => l.startsWith('STREAM:'))).toBe(true);

    vi.mocked(progressStore.setState).mockRestore?.();
  });

  // Tests: useAssessment hook error paths and fallback parsing (lines 98-130)
  it('throws error when connection is closed abruptly (result is null)', async () => {
    vi.mocked(apiClient.startWorkflowStreamingApi).mockImplementationOnce(async () => {
      return null as any;
    });

    render(<StatefulHarness />);

    await act(async () => {
      screen.getByTestId('btn-assess').click();
    });

    await waitFor(() => {
      expect(screen.getByTestId('error').textContent).toBe('Connection closed abruptly.');
    });
  });

  // Tests: useAssessment hook error paths (lines 98-130)
  it('throws error when result contains error string', async () => {
    vi.mocked(apiClient.startWorkflowStreamingApi).mockImplementationOnce(async () => {
      return { error: 'Custom API error' } as any;
    });

    render(<StatefulHarness />);

    await act(async () => {
      screen.getByTestId('btn-assess').click();
    });

    await waitFor(() => {
      expect(screen.getByTestId('error').textContent).toBe('Custom API error');
    });
  });

  // Tests: useAssessment hook localStorage JSON parse error (lines 98-130)
  it('ignores errors if JSON.parse fails in localStorage fallback', async () => {
    const { setDoc } = await import('firebase/firestore');
    vi.mocked(setDoc).mockImplementationOnce(
      () => new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), 10)),
    );

    const { handleFirestoreError } = await import('../lib/firestoreErrors');
    vi.mocked(handleFirestoreError).mockImplementationOnce((err) => {
      throw err;
    });

    vi.mocked(apiClient.startWorkflowStreamingApi).mockImplementationOnce(async (_payload, _signal, onChunk) => {
      onChunk('chunk');
      return {
        jobs: [{ company: 'Acme', title: 'Engineer' }],
        assessments: [],
      };
    });

    vi.mocked(global.localStorage.getItem).mockReturnValue('{invalid-json]');

    render(<StatefulHarness />);

    await act(async () => {
      screen.getByTestId('btn-assess').click();
    });

    await waitFor(() => {
      expect(screen.getByTestId('step').textContent).toBe('assessment');
    });

    // Should not throw, and localStorage.setItem should not be called because parse fails
    expect(global.localStorage.setItem).not.toHaveBeenCalled();
  });

});
