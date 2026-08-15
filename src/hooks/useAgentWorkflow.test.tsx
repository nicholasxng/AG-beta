/**
 * @vitest-environment jsdom
 */
import React from 'react';
import { render, screen, act, waitFor } from '@testing-library/react';
import { vi, describe, it, expect, beforeEach, afterEach } from 'vitest';
import { WorkflowStateProvider, useWorkflowState } from './useAgentWorkflow';
import { AuthContext } from './useAuth';
import { SettingsContext } from './useSettings';
import * as apiClient from '../lib/apiClient';

vi.mock('../lib/apiClient');
vi.mock('../lib/auth', () => ({ db: {} }));
vi.mock('firebase/firestore', () => ({
  collection: vi.fn(),
  query: vi.fn(),
  where: vi.fn(),
  getDocs: vi.fn().mockResolvedValue({ docs: [] }),
  setDoc: vi.fn().mockResolvedValue({}),
  doc: vi.fn(),
  serverTimestamp: vi.fn(),
}));

import { User } from 'firebase/auth';
const mockUser = { uid: 'test-user' } as unknown as User;

function TestComponent() {
  const { currentStep, jobs, refreshJobs, assessSpecificJob, assessedJobs, clearWorkflowState } = useWorkflowState();

  return (
    <div>
      <div data-testid="step">{currentStep}</div>
      <div data-testid="jobs-count">{jobs.length}</div>
      <div data-testid="assessed-count">{assessedJobs.length}</div>
      <button onClick={() => refreshJobs()} data-testid="btn-refresh">
        Refresh
      </button>
      <button onClick={() => assessSpecificJob(jobs[0])} data-testid="btn-assess">
        Assess
      </button>
      <button onClick={() => clearWorkflowState()} data-testid="btn-clear">
        Clear
      </button>
    </div>
  );
}

function renderWithProviders(ui: React.ReactElement, background: string = 'test background') {
  return render(
    <AuthContext.Provider
      value={{
        user: mockUser,
        token: 'token',
        handleLogout: vi.fn(),
        setToken: vi.fn(),
        loading: false,
        setLoading: vi.fn(),
        isAuthLoading: false,
        setIsAuthLoading: vi.fn(),
        authError: null,
        setAuthError: vi.fn(),
        handleLogin: vi.fn(),
        setUser: vi.fn(),
      }}
    >
      <SettingsContext.Provider
        value={{
          sheetId: 'sheet-1',
          docId: 'doc-1',
          isSettingsLoading: false,
          setIsSettingsLoading: vi.fn(),
          setDocId: vi.fn(),
          setSheetId: vi.fn(),
          useFallback: false,
          setUseFallback: vi.fn(),
          saveSettings: vi.fn(),
          clearSettings: vi.fn(),
        }}
      >
        <WorkflowStateProvider>
          {/* We need a way to set the background so assessSpecificJob won't fail early */}
          {ui}
        </WorkflowStateProvider>
      </SettingsContext.Provider>
    </AuthContext.Provider>,
  );
}

describe('useAgentWorkflow', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('fetches jobs successfully', async () => {
    vi.mocked(apiClient.fetchJobsApi).mockResolvedValueOnce({
      jobs: [{ company: 'A', title: 'B' }],
    });

    renderWithProviders(<TestComponent />);

    await act(async () => {
      screen.getByTestId('btn-refresh').click();
    });

    await waitFor(() => {
      expect(screen.getByTestId('jobs-count').textContent).toBe('1');
    });
    expect(apiClient.fetchJobsApi).toHaveBeenCalledWith('sheet-1', 'token');
  });

  it('handles assessment flow correctly', async () => {
    vi.mocked(apiClient.fetchJobsApi).mockResolvedValueOnce({
      jobs: [{ company: 'A', title: 'B' }],
    });

    // Create a mock implementation that immediately calls onChunk with a done status
    vi.mocked(apiClient.startWorkflowStreamingApi).mockImplementationOnce(async (payload, signal, onChunk) => {
      onChunk('test');
      return { jobs: [{ company: 'A', title: 'B' }], assessments: [] };
    });

    renderWithProviders(
      <WorkflowStateProviderHookModifier>
        <TestComponent />
      </WorkflowStateProviderHookModifier>,
    );

    // Fetch jobs first
    await act(async () => {
      screen.getByTestId('btn-refresh').click();
    });

    // Now trigger assess (assuming background is injected by the modifier component)
    await act(async () => {
      screen.getByTestId('btn-assess').click();
    });

    await waitFor(() => {
      expect(screen.getByTestId('step').textContent).toBe('assessment');
    });
    expect(screen.getByTestId('assessed-count').textContent).toBe('1');
  });

  // Tests: workflow state resetting functionality
  it('clears workflow state successfully', async () => {
    vi.mocked(apiClient.fetchJobsApi).mockResolvedValueOnce({
      jobs: [{ company: 'A', title: 'B' }],
    });

    renderWithProviders(<TestComponent />);

    await act(async () => {
      screen.getByTestId('btn-refresh').click();
    });

    await waitFor(() => {
      expect(screen.getByTestId('jobs-count').textContent).toBe('1');
    });

    await act(async () => {
      screen.getByTestId('btn-clear').click();
    });

    await waitFor(() => {
      expect(screen.getByTestId('step').textContent).toBe('setup');
      expect(screen.getByTestId('jobs-count').textContent).toBe('0');
      expect(screen.getByTestId('assessed-count').textContent).toBe('0');
    });
  });
});

// Helper component to inject background state before assessing
function WorkflowStateProviderHookModifier({ children }: { children: React.ReactNode }) {
  const { setBackground } = useWorkflowState();
  React.useEffect(() => {
    setBackground('test background');
  }, [setBackground]);
  return <>{children}</>;
}
