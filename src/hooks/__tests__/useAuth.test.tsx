import { renderHook, act } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { useAuth, AuthProvider } from '../useAuth';
import * as authLib from '../../lib/auth';
import React from 'react';

// Mock the auth library
vi.mock('../../lib/auth', () => ({
  initAuth: vi.fn(),
  googleSignIn: vi.fn(),
  logout: vi.fn(),
}));

// Tests: README "CareerAgent - Infrastructure Architecture"
describe('useAuth hook', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    // Reset localStorage
    Object.defineProperty(window, 'localStorage', {
      value: {
        getItem: vi.fn(() => null),
      },
      writable: true
    });
  });

  const wrapper = ({ children }: { children: React.ReactNode }) => (
    <AuthProvider>{children}</AuthProvider>
  );

  it('throws an error if used outside AuthProvider', () => {
    // Suppress console.error for this expected error
    const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    expect(() => renderHook(() => useAuth())).toThrow('useAuth must be used within an AuthProvider');
    consoleSpy.mockRestore();
  });

  it('initializes with loading state and calls initAuth', () => {
    const mockUnsubscribe = vi.fn();
    vi.mocked(authLib.initAuth).mockReturnValue(mockUnsubscribe);

    const { result } = renderHook(() => useAuth(), { wrapper });

    expect(result.current.loading).toBe(true);
    expect(authLib.initAuth).toHaveBeenCalledTimes(1);
  });

  it('handles E2E_MOCK_USER from localStorage', () => {
    Object.defineProperty(window, 'localStorage', {
      value: {
        getItem: vi.fn((key) => key === 'E2E_MOCK_USER' ? 'true' : null),
      },
      writable: true
    });

    const { result } = renderHook(() => useAuth(), { wrapper });

    expect(result.current.user).toEqual({ uid: 'mock-user-123', email: 'test@example.com' });
    expect(result.current.loading).toBe(false);
    expect(authLib.initAuth).not.toHaveBeenCalled();
  });

  it('handles successful login via initAuth callback', () => {
    let successCallback: any;
    vi.mocked(authLib.initAuth).mockImplementation((onSuccess, _) => {
      successCallback = onSuccess;
      return vi.fn();
    });

    const { result } = renderHook(() => useAuth(), { wrapper });

    act(() => {
      successCallback({ uid: '123' }, 'test-token');
    });

    expect(result.current.user).toEqual({ uid: '123' });
    expect(result.current.token).toBe('test-token');
    expect(result.current.loading).toBe(false);
  });

  it('handles failed login/logout via initAuth failure callback', () => {
    let failureCallback: any;
    vi.mocked(authLib.initAuth).mockImplementation((_, onFailure) => {
      failureCallback = onFailure;
      return vi.fn();
    });

    const { result } = renderHook(() => useAuth(), { wrapper });

    act(() => {
      failureCallback();
    });

    expect(result.current.user).toBeNull();
    expect(result.current.token).toBeNull();
    expect(result.current.loading).toBe(false);
  });

  it('calls handleLogin and updates state on success', async () => {
    vi.mocked(authLib.initAuth).mockReturnValue(vi.fn());
    const mockUser = { uid: '123', email: 'test@test.com' } as any;
    vi.mocked(authLib.googleSignIn).mockResolvedValue({ user: mockUser, accessToken: 'token' } as any);

    const { result } = renderHook(() => useAuth(), { wrapper });

    await act(async () => {
      result.current.handleLogin();
    });

    expect(authLib.googleSignIn).toHaveBeenCalled();
    expect(result.current.user).toEqual(mockUser);
    expect(result.current.token).toBe('token');
    expect(result.current.isAuthLoading).toBe(false);
  });

  it('calls handleLogin and handles error', async () => {
    vi.mocked(authLib.initAuth).mockReturnValue(vi.fn());
    const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.mocked(authLib.googleSignIn).mockRejectedValue(new Error('Sign in failed'));

    const { result } = renderHook(() => useAuth(), { wrapper });

    await act(async () => {
      result.current.handleLogin();
    });

    expect(authLib.googleSignIn).toHaveBeenCalled();
    expect(result.current.authError).toContain('Failed to sign in.');
    expect(result.current.isAuthLoading).toBe(false);

    consoleSpy.mockRestore();
  });

  it('does not call googleSignIn if already loading', async () => {
    vi.mocked(authLib.initAuth).mockReturnValue(vi.fn());

    const { result } = renderHook(() => useAuth(), { wrapper });

    act(() => {
      result.current.setIsAuthLoading(true);
    });

    act(() => {
      result.current.handleLogin();
    });

    expect(authLib.googleSignIn).not.toHaveBeenCalled();
  });

  it('handles logout successfully', async () => {
    vi.mocked(authLib.initAuth).mockReturnValue(vi.fn());
    vi.mocked(authLib.logout).mockResolvedValue();

    const { result } = renderHook(() => useAuth(), { wrapper });

    // Setup some initial state
    act(() => {
      result.current.setUser({ uid: '123' } as any);
      result.current.setToken('token');
    });

    await act(async () => {
      await result.current.handleLogout();
    });

    expect(authLib.logout).toHaveBeenCalled();
    expect(result.current.user).toBeNull();
    expect(result.current.token).toBeNull();
  });

  it('handles falsy result from googleSignIn', async () => {
    vi.mocked(authLib.initAuth).mockReturnValue(vi.fn());
    vi.mocked(authLib.googleSignIn).mockResolvedValue(null as any);

    const { result } = renderHook(() => useAuth(), { wrapper });

    await act(async () => {
      result.current.handleLogin();
    });

    expect(authLib.googleSignIn).toHaveBeenCalled();
    expect(result.current.user).toBeNull();
    expect(result.current.token).toBeNull();
    expect(result.current.isAuthLoading).toBe(false);
  });

  it('handles googleSignIn error without error message', async () => {
    vi.mocked(authLib.initAuth).mockReturnValue(vi.fn());
    const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.mocked(authLib.googleSignIn).mockRejectedValue(new Error());

    const { result } = renderHook(() => useAuth(), { wrapper });

    await act(async () => {
      result.current.handleLogin();
    });

    expect(result.current.authError).toContain('Failed to sign in. Please try again.');
    expect(result.current.isAuthLoading).toBe(false);

    consoleSpy.mockRestore();
  });
});
