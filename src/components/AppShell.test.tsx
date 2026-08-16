import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import AppShell from './AppShell';
import { useAuth } from '../hooks/useAuth';
import { useOnboarding } from '../hooks/useOnboarding';
import { useProfileSync } from '../hooks/useProfileSync';
import { usePanelResize } from '../hooks/usePanelResize';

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

// Mock child components that might have complex rendering or hooks
vi.mock('./LoginScreen', () => ({
  LoginScreen: () => <div data-testid="login-screen">Login</div>,
}));

vi.mock('./ChatInterface', () => ({
  ChatInterface: () => <div data-testid="chat-interface">Chat</div>,
}));

vi.mock('./views/InboxView', () => ({ InboxView: () => <div data-testid="inbox-view">Inbox</div> }));
vi.mock('./views/ProfileView', () => ({ ProfileView: () => <div data-testid="profile-view">Profile</div> }));
vi.mock('./views/JobsView', () => ({ JobsView: () => <div data-testid="jobs-view">Jobs</div> }));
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
      writable: true
    });
  });

  it('calls POST /api/onboarding/reset, clears localStorage, and reloads on successful reset', async () => {
    vi.mocked(window.confirm).mockReturnValue(true);
    global.fetch = vi.fn().mockResolvedValue({ ok: true });

    render(<AppShell />);
    
    const resetButton = screen.getByText('Reset Profile');
    fireEvent.click(resetButton);

    expect(window.confirm).toHaveBeenCalledWith("Are you sure you want to reset your profile? All data will be lost.");
    
    await waitFor(() => {
      expect(global.fetch).toHaveBeenCalledWith('/api/onboarding/reset', expect.objectContaining({
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Bearer fake-token',
        },
        body: JSON.stringify({ threadId: 'test-user' }),
      }));
    });

    expect(window.localStorage.removeItem).toHaveBeenCalledWith('recruiter_seen_jobs_test-user');
    expect(window.localStorage.removeItem).toHaveBeenCalledWith('recruiter_sheetId_test-user');
    expect(window.localStorage.removeItem).toHaveBeenCalledWith('recruiter_docId_test-user');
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
});
