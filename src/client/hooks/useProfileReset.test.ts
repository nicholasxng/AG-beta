/**
 * @vitest-environment jsdom
 */
import { describe, it, expect, vi, beforeEach, afterEach, type Mock } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { User } from 'firebase/auth';
import { useProfileReset } from './useProfileReset';
import { chatStore } from '../lib/ChatStore';
import { INITIAL_PROFILE, MOCK_USER_ID } from '../mockData';
import type { Profile } from '../types';

const mockRealUser = { uid: 'u1', getIdToken: vi.fn().mockResolvedValue('tok') } as unknown as User;
const mockDefaultUser = { uid: MOCK_USER_ID } as unknown as User;

describe('useProfileReset', () => {
  let setProfile: Mock<(profile: Profile) => void>;
  let handleLogout: Mock<() => Promise<void>>;
  let clearWorkflowState: Mock<() => void>;
  let clearFetchedProfile: Mock<() => void>;
  let setIsResetting: Mock<(val: boolean) => void>;
  let alertSpy: ReturnType<typeof vi.spyOn>;
  let confirmSpy: ReturnType<typeof vi.spyOn>;
  let consoleErrorSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    setProfile = vi.fn<(profile: Profile) => void>();
    handleLogout = vi.fn<() => Promise<void>>().mockResolvedValue(undefined);
    clearWorkflowState = vi.fn<() => void>();
    clearFetchedProfile = vi.fn<() => void>();
    setIsResetting = vi.fn<(val: boolean) => void>();
    alertSpy = vi.spyOn(window, 'alert').mockImplementation(() => {});
    confirmSpy = vi.spyOn(window, 'confirm').mockReturnValue(true);
    consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    Object.defineProperty(window, 'location', {
      writable: true,
      value: { reload: vi.fn() },
    });
    global.fetch = vi.fn();
    chatStore.setState({ messages: [{ id: 'm1', sender: 'coach' as const, text: 'hello', timestamp: 'now' }] });
    vi.clearAllMocks();
  });

  afterEach(() => {
    alertSpy.mockRestore();
    confirmSpy.mockRestore();
    consoleErrorSpy.mockRestore();
    vi.restoreAllMocks();
    chatStore.reset();
  });

  it('alerts and skips reload when backend reset responds with !ok', async () => {
    (global.fetch as ReturnType<typeof vi.fn>).mockResolvedValue({ ok: false });

    const { result } = renderHook(() =>
      useProfileReset({
        user: mockRealUser,
        setProfile,
        workflowState: { clearWorkflowState },
        clearFetchedProfile,
        setIsResetting,
      }),
    );

    await act(async () => {
      await result.current.handleResetProfile();
    });

    expect(global.fetch).toHaveBeenCalledWith('/api/onboarding/reset', expect.objectContaining({
      method: 'POST',
      body: JSON.stringify({ threadId: 'u1' }),
    }));
    expect(setIsResetting).toHaveBeenCalledWith(true);
    expect(setIsResetting).toHaveBeenCalledWith(false);
    expect(clearFetchedProfile).not.toHaveBeenCalled();
    expect(alertSpy).toHaveBeenCalledWith('Failed to reset profile. Please try again.');
    expect(setProfile).not.toHaveBeenCalled();
    expect(window.location.reload).not.toHaveBeenCalled();
  });

  it('logs the error when backend reset rejects', async () => {
    (global.fetch as ReturnType<typeof vi.fn>).mockRejectedValue(new Error('network down'));

    const { result } = renderHook(() =>
      useProfileReset({
        user: mockRealUser,
        setProfile,
        workflowState: { clearWorkflowState },
        clearFetchedProfile,
        setIsResetting,
      }),
    );

    await act(async () => {
      await result.current.handleResetProfile();
    });

    expect(consoleErrorSpy).toHaveBeenCalled();
    expect(setIsResetting).toHaveBeenCalledWith(true);
    expect(setIsResetting).toHaveBeenCalledWith(false);
    expect(clearFetchedProfile).not.toHaveBeenCalled();
    expect(alertSpy).toHaveBeenCalledWith('Failed to reset profile. Please try again.');
    expect(window.location.reload).not.toHaveBeenCalled();
  });

  it('clears workflow state, fetched profile, and in-memory stores when a real user reset succeeds', async () => {
    let resolveFetch: (val: any) => void;
    const fetchPromise = new Promise((resolve) => {
      resolveFetch = resolve;
    });
    (global.fetch as ReturnType<typeof vi.fn>).mockReturnValue(fetchPromise);

    const { result } = renderHook(() =>
      useProfileReset({
        user: mockRealUser,
        setProfile,
        workflowState: { clearWorkflowState },
        clearFetchedProfile,
        setIsResetting,
      }),
    );

    let action: Promise<void>;
    act(() => {
      action = result.current.handleResetProfile();
    });

    expect(setIsResetting).toHaveBeenCalledWith(true);

    resolveFetch!({ ok: true });
    await act(async () => {
      await action!;
    });

    expect(clearFetchedProfile).toHaveBeenCalled();
    expect(window.location.reload).toHaveBeenCalled();
    expect(setProfile).toHaveBeenCalledWith(INITIAL_PROFILE);
    expect(clearWorkflowState).toHaveBeenCalled();
    expect(chatStore.getState().messages).toEqual([]);
  });

  it('falls back to logout flow for the mock user without calling the backend', async () => {
    const { result } = renderHook(() =>
      useProfileReset({
        user: mockDefaultUser,
        handleLogout,
        setProfile,
        workflowState: { clearWorkflowState },
        clearFetchedProfile,
        setIsResetting,
      }),
    );

    await act(async () => {
      await result.current.handleResetProfile();
    });

    expect(global.fetch).not.toHaveBeenCalled();
    expect(confirmSpy).not.toHaveBeenCalled();
    expect(setIsResetting).toHaveBeenCalledWith(true);
    expect(setIsResetting).toHaveBeenCalledWith(false);
    expect(clearFetchedProfile).toHaveBeenCalled();
    expect(handleLogout).toHaveBeenCalled();
    expect(setProfile).toHaveBeenCalledWith(INITIAL_PROFILE);
    expect(clearWorkflowState).toHaveBeenCalled();
    expect(chatStore.getState().messages).toEqual([]);
  });

  it('does nothing in the mock-user fallback when no handleLogout is provided', async () => {
    const { result } = renderHook(() => useProfileReset({ user: mockDefaultUser, setProfile }));

    await act(async () => {
      await result.current.handleResetProfile();
    });

    expect(global.fetch).not.toHaveBeenCalled();
    expect(handleLogout).not.toHaveBeenCalled();
    expect(setProfile).not.toHaveBeenCalled();
  });
});