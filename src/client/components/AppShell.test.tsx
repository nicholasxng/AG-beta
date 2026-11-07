import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import AppShell from './AppShell';
import { WorkflowStateContext } from '../hooks/useAgentWorkflow';
import { saveUserProfile } from '../lib/firestore';
import { syncLangGraphProfileApi } from '../lib/apiClient';
import { useAuth } from '../hooks/useAuth';
import { useOnboarding } from '../hooks/useOnboarding';
import { useProfileSync } from '../hooks/useProfileSync';
vi.mock('../hooks/useAuth', () => ({
  useAuth: vi.fn(),
}));

vi.mock('../hooks/useOnboarding', () => ({
  useOnboarding: vi.fn(),
}));

vi.mock('../hooks/useProfileSync', () => ({
  useProfileSync: vi.fn(),
}));

vi.mock('../hooks/usePanelResize', () => ({
  usePanelResize: vi.fn().mockReturnValue({ panelWidth: 400, handleDragStart: vi.fn() }),
}));

vi.mock('./OnboardingModal', () => ({
  OnboardingModal: ({ onComplete }: any) => (
    <button
      data-testid="mock-onboarding-complete"
      onClick={() =>
        onComplete?.('thread-1', {
          name: 'Nicholas Ng',
          status: 'COMPLETE',
          nextRole: 'Lead/Group Program Manager',
          intangibles: 'Calm under pressure',
          motivations: 'Ownership',
          searchBrief: { schemaVersion: 2, targetJobs: { exampleRoleTitles: [] } },
        })
      }
    >
      Complete onboarding
    </button>
  ),
}));

vi.mock('../lib/firestore', () => ({
  saveUserProfile: vi.fn().mockResolvedValue(undefined),
}));

vi.mock('../lib/apiClient', () => ({
  syncLangGraphProfileApi: vi.fn().mockResolvedValue({ success: true }),
}));

import { chatStore } from '../lib/ChatStore';

// Mock child components that might have complex rendering or hooks
vi.mock('./LoginScreen', () => ({
  LoginScreen: () => <div data-testid="login-screen">Login</div>,
}));

vi.mock('./ChatInterface', () => ({
  ChatInterface: () => <div data-testid="chat-interface">Chat</div>,
}));

vi.mock('./views/InboxView', () => ({ InboxView: () => <div data-testid="inbox-view">Inbox</div> }));
vi.mock('./views/ProfileView', () => ({ ProfileView: () => <div data-testid="profile-view">Profile</div> }));
vi.mock('./views/JobsView', () => ({
  JobsView: ({ onDiscussWithAtlas }: any) => (
    <div data-testid="jobs-view">
      <button
        data-testid="mock-discuss-btn"
        onClick={() =>
          onDiscussWithAtlas?.({
            identityHash: 'job-123',
            title: 'Founding Engineer',
            company: 'Vercel',
            compositeScore: 95,
          })
        }
      >
        Discuss
      </button>
      <button
        data-testid="mock-discuss-real-job-btn"
        onClick={() =>
          onDiscussWithAtlas?.({
            identityHash: 'real-stripe-456',
            title: 'Staff Backend Engineer',
            company: 'Stripe',
            location: {
              city: 'Seattle',
              state: 'WA',
              country: 'USA',
              isRemote: true,
            },
            publishedSalary: {
              raw: '$220,000 - $260,000',
            },
            descriptionText: 'Build the core payment infrastructure that powers internet commerce globally...',
            keyRationales: ['Deep distributed systems background'],
          })
        }
      >
        Discuss Real Job
      </button>
    </div>
  ),
}));
vi.mock('./views/DocumentsView', () => ({ DocumentsView: () => <div data-testid="documents-view">Documents</div> }));
vi.mock('./views/PartnerView', () => ({ PartnerView: () => <div data-testid="partner-view">Partner</div> }));
describe('AppShell', () => {
  beforeEach(() => {
    vi.clearAllMocks();

    // Set up default hook returns
    vi.mocked(useAuth).mockReturnValue({
      user: { uid: 'test-user', getIdToken: vi.fn().mockResolvedValue('fake-token') },
      isAuthLoading: false,
      handleLogin: vi.fn(),
      handleLogout: vi.fn(),
    } as any);

    vi.mocked(useOnboarding).mockReturnValue({
      showOnboarding: false,
      setShowOnboarding: vi.fn(),
      isChecking: false,
      fetchedProfile: null,
    } as any);

    vi.mocked(useProfileSync).mockReturnValue({
      isHistoryLoading: false,
    } as any);

    // Mock window methods
    vi.spyOn(window, 'confirm');

    // Mock window.location.reload
    Object.defineProperty(window, 'location', {
      writable: true,
      value: { reload: vi.fn() },
    });

    // Mock localStorage
    Object.defineProperty(window, 'localStorage', {
      value: {
        removeItem: vi.fn(),
      },
      writable: true,
    });
  });

  it('calls POST /api/onboarding/reset, clears localStorage, and reloads on successful reset', async () => {
    vi.mocked(window.confirm).mockReturnValue(true);
    global.fetch = vi.fn().mockResolvedValue({ ok: true });

    render(<AppShell />);

    const resetButton = screen.getByText('Reset Profile');
    fireEvent.click(resetButton);

    expect(window.confirm).toHaveBeenCalledWith('Are you sure you want to reset your profile? All data will be lost.');

    await waitFor(() => {
      expect(global.fetch).toHaveBeenCalledWith(
        '/api/onboarding/reset',
        expect.objectContaining({
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: 'Bearer fake-token',
          },
          body: JSON.stringify({ threadId: 'test-user' }),
        }),
      );
    });

    expect(window.localStorage.removeItem).toHaveBeenCalledWith('recruiter_seen_jobs_test-user');
    expect(window.location.reload).toHaveBeenCalled();
  });

  it('does nothing if user cancels confirmation', async () => {
    vi.mocked(window.confirm).mockReturnValue(false);
    global.fetch = vi.fn();

    render(<AppShell />);

    const resetButton = screen.getByText('Reset Profile');
    fireEvent.click(resetButton);

    expect(window.confirm).toHaveBeenCalled();
    expect(global.fetch).not.toHaveBeenCalled();
    expect(window.location.reload).not.toHaveBeenCalled();
  });

  it('wires onDiscussWithAtlas to un-maximize jobs view and prime chatStore with jobContext (US3 / T019)', () => {
    chatStore.reset();
    render(<AppShell />);

    // Click Jobs navigation tab to render JobsView
    const jobsTab = screen.getByText('Jobs');
    fireEvent.click(jobsTab);

    // Trigger onDiscussWithAtlas from JobsView
    const discussBtn = screen.getByTestId('mock-discuss-btn');
    fireEvent.click(discussBtn);

    const state = chatStore.getState();
    expect(state.pendingHandoff).toBeDefined();
    expect(state.pendingHandoff?.jobContext?.identityHash).toBe('job-123');
    expect(state.pendingHandoff?.jobContext?.title).toBe('Founding Engineer');
    expect(state.pendingHandoff?.jobContext?.company).toBe('Vercel');
    expect(state.pendingHandoff?.jobContext?.compositeScore).toBe(95);

    const lastMsg = state.messages[state.messages.length - 1];
    expect(lastMsg.sender).toBe('user');
    expect(lastMsg.jobContext?.identityHash).toBe('job-123');
    expect(lastMsg.text).toContain('Founding Engineer');
    expect(lastMsg.text).toContain('Vercel');
    expect(lastMsg.text).toContain('95% Artemis match');
    expect(state.isStreaming).toBe(true);
  });

  it('correctly formats object location to string and resolves publishedSalary & descriptionText (B1 & M1)', () => {
    chatStore.reset();
    render(<AppShell />);

    // Click Jobs navigation tab
    const jobsTab = screen.getByText('Jobs');
    fireEvent.click(jobsTab);

    // Trigger handleDiscussWithAtlas via mock button with realJob
    const discussBtn = screen.getByTestId('mock-discuss-real-job-btn');
    fireEvent.click(discussBtn);

    const state = chatStore.getState();
    expect(state.pendingHandoff).toBeDefined();
    expect(state.pendingHandoff?.jobContext?.identityHash).toBe('real-stripe-456');
    expect(state.pendingHandoff?.jobContext?.title).toBe('Staff Backend Engineer');
    expect(state.pendingHandoff?.jobContext?.company).toBe('Stripe');
    expect(state.pendingHandoff?.jobContext?.location).toBe('Seattle, WA, USA (Remote)');
    expect(state.pendingHandoff?.jobContext?.salaryBand).toBe('$220,000 - $260,000');
    expect(state.pendingHandoff?.jobContext?.descriptionSnippet).toContain('Build the core payment infrastructure');
    expect(state.pendingHandoff?.jobContext?.keyRationales).toContain('Deep distributed systems background');
    expect(state.pendingHandoff?.jobContext?.compositeScore).toBeUndefined();

    const lastMsg = state.messages[state.messages.length - 1];
    expect(lastMsg.text).toContain('Staff Backend Engineer');
    expect(lastMsg.text).not.toContain('Artemis match');
    expect(state.isStreaming).toBe(true);
  });

  it('forwards the completed status and role fields from onboarding to both persistence paths', async () => {
    vi.mocked(useOnboarding).mockReturnValue({
      showOnboarding: true,
      setShowOnboarding: vi.fn(),
      isChecking: false,
      fetchedProfile: null,
    } as any);

    render(
      <WorkflowStateContext.Provider
        value={{
          workflowThreadId: 'thread-1',
          setWorkflowThreadId: vi.fn(),
          clearWorkflowState: vi.fn(),
        }}
      >
        <AppShell />
      </WorkflowStateContext.Provider>,
    );

    fireEvent.click(screen.getByTestId('mock-onboarding-complete'));

    await waitFor(() => {
      expect(saveUserProfile).toHaveBeenCalledWith(
        'test-user',
        expect.objectContaining({
          status: 'COMPLETE',
          nextRole: 'Lead/Group Program Manager',
          intangibles: 'Calm under pressure',
          motivations: 'Ownership',
        }),
      );
      expect(syncLangGraphProfileApi).toHaveBeenCalledWith(
        'thread-1',
        expect.objectContaining({
          status: 'COMPLETE',
          nextRole: 'Lead/Group Program Manager',
          intangibles: 'Calm under pressure',
          motivations: 'Ownership',
        }),
      );
    });
  });

  it('toggles sidebar between expanded and collapsed modes (AGY-183)', () => {
    render(<AppShell />);

    // Default expanded: Atlas title and full labels visible
    expect(screen.getByText('Atlas')).toBeInTheDocument();
    expect(screen.getByText('Inbox')).toBeInTheDocument();

    const toggleBtn = screen.getByRole('button', { name: /Collapse sidebar/i });
    expect(toggleBtn).toBeInTheDocument();

    // Collapse sidebar
    fireEvent.click(toggleBtn);

    // Collapsed: Atlas title hidden, floating tooltips rendered for navigation items
    expect(screen.queryByText('Atlas')).not.toBeInTheDocument();
    expect(screen.getAllByRole('tooltip')).toHaveLength(6);
    expect(screen.getByRole('button', { name: /Expand sidebar/i })).toBeInTheDocument();

    // Expand sidebar back
    fireEvent.click(screen.getByRole('button', { name: /Expand sidebar/i }));
    expect(screen.getByText('Atlas')).toBeInTheDocument();
    expect(screen.getByText('Inbox')).toBeInTheDocument();
  });

});
