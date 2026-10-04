/**
 * @vitest-environment jsdom
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, waitFor, act } from '@testing-library/react';
import { useProfileSync } from './useProfileSync';
import { INITIAL_PROFILE } from '../mockData';
import type { Profile } from '../types';

vi.mock('../lib/apiClient', () => ({
  syncLangGraphProfileApi: vi.fn().mockResolvedValue({ success: true }),
  fetchChatHistoryApi: vi.fn().mockResolvedValue({ messages: [] }),
}));

vi.mock('../lib/firestore', () => ({
  getChatHistory: vi.fn().mockResolvedValue([]),
}));

vi.mock('../lib/ChatStore', () => ({
  chatStore: {
    setState: vi.fn(),
  },
}));

import { syncLangGraphProfileApi } from '../lib/apiClient';

describe('useProfileSync', () => {
  const mockUser = { uid: 'u1' };
  const mockProfile: Profile = {
    ...INITIAL_PROFILE,
    name: 'Alice',
    skills: ['React'],
  };

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('syncs profile and sets workflowThreadId for a returning user on mount', async () => {
    const setProfile = vi.fn();
    const setWorkflowThreadId = vi.fn();

    renderHook(() =>
      useProfileSync({
        user: mockUser,
        fetchedProfile: mockProfile,
        profile: INITIAL_PROFILE,
        setProfile,
        workflowThreadId: null,
        setWorkflowThreadId,
      }),
    );

    expect(setProfile).toHaveBeenCalledWith(mockProfile);
    expect(syncLangGraphProfileApi).toHaveBeenCalledWith(
      'u1',
      expect.objectContaining({ name: 'Alice' }),
    );

    await waitFor(() => {
      expect(setWorkflowThreadId).toHaveBeenCalledWith('u1');
    });
  });

  it('does not re-sync when profile reverts to INITIAL_PROFILE for the same user (prevents zombie sync)', async () => {
    const setProfile = vi.fn();
    const setWorkflowThreadId = vi.fn();

    const { rerender } = renderHook(
      ({ profile, workflowThreadId }) =>
        useProfileSync({
          user: mockUser,
          fetchedProfile: mockProfile,
          profile,
          setProfile,
          workflowThreadId,
          setWorkflowThreadId,
        }),
      {
        initialProps: {
          profile: INITIAL_PROFILE,
          workflowThreadId: null as string | null,
        },
      },
    );

    expect(syncLangGraphProfileApi).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(setWorkflowThreadId).toHaveBeenCalledWith('u1'));

    // Simulate returning user state: profile is Alice, workflowThreadId is 'u1'
    act(() => {
      rerender({ profile: mockProfile, workflowThreadId: 'u1' });
    });
    expect(syncLangGraphProfileApi).toHaveBeenCalledTimes(1);

    // Simulate reset occurring: profile reset to INITIAL_PROFILE and workflowThreadId cleared
    act(() => {
      rerender({ profile: INITIAL_PROFILE, workflowThreadId: null });
    });

    // Must NOT sync again because it already synced for u1
    expect(syncLangGraphProfileApi).toHaveBeenCalledTimes(1);
  });

  it('does not sync when isResetting is true', () => {
    const setProfile = vi.fn();
    const setWorkflowThreadId = vi.fn();

    renderHook(() =>
      useProfileSync({
        user: mockUser,
        fetchedProfile: mockProfile,
        profile: INITIAL_PROFILE,
        setProfile,
        workflowThreadId: null,
        setWorkflowThreadId,
        isResetting: true,
      }),
    );

    expect(setProfile).not.toHaveBeenCalled();
    expect(syncLangGraphProfileApi).not.toHaveBeenCalled();
    expect(setWorkflowThreadId).not.toHaveBeenCalled();
  });

  it('does not sync when fetchedProfile is null', () => {
    const setProfile = vi.fn();
    const setWorkflowThreadId = vi.fn();

    renderHook(() =>
      useProfileSync({
        user: mockUser,
        fetchedProfile: null,
        profile: INITIAL_PROFILE,
        setProfile,
        workflowThreadId: null,
        setWorkflowThreadId,
      }),
    );

    expect(setProfile).not.toHaveBeenCalled();
    expect(syncLangGraphProfileApi).not.toHaveBeenCalled();
  });
});
