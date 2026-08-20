import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useAuth, AuthProvider } from './useAuth';
import * as authLib from '../lib/auth';
import { MOCK_USER_ID } from '../mockData';

// Mock the auth library
vi.mock('../lib/auth', () => ({
  initAuth: vi.fn(),
  googleSignIn: vi.fn(),
  logout: vi.fn(),
}));

// Tests: Context-based Authentication Management
// Validates initialization, successful/failed logins, mock user bypass, and logouts
describe('useAuth hook', () => {
  beforeEach(() => {
    vi.clearAllMocks();

    // Default localStorage mock using stubGlobal for reliable cleanup
    vi.stubGlobal('localStorage', {
      getItem: vi.fn(),
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('throws an error if used outside AuthProvider', () => {
    // Tests error boundary handling when hook is used without provider
    const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    try {
      expect(() => renderHook(() => useAuth())).toThrow('useAuth must be used within an AuthProvider');
    } finally {
      consoleSpy.mockRestore();
    }
  });

  it('initializes with mock user if E2E_MOCK_USER is set', () => {
    // Tests bypass logic for E2E testing environments
    vi.mocked(localStorage.getItem).mockImplementation((key) => (key === 'E2E_MOCK_USER' ? 'true' : null));

    const { result } = renderHook(() => useAuth(), { wrapper: AuthProvider });

    expect(result.current.user).toEqual({ uid: MOCK_USER_ID, email: 'test@example.com' });
    expect(result.current.loading).toBe(false);
    expect(authLib.initAuth).not.toHaveBeenCalled();
  });

  it('initializes with initAuth success callback', async () => {
    // Tests successful initial session recovery via firebase
    const mockUser = { uid: '123' };
    const mockToken = 'abc';

    let successCallback: any;
    vi.mocked(authLib.initAuth).mockImplementation((success, fail) => {
      successCallback = success;
      return vi.fn(); // unsubscribe function
    });

    const { result } = renderHook(() => useAuth(), { wrapper: AuthProvider });

    expect(result.current.loading).toBe(true);

    act(() => {
      successCallback(mockUser, mockToken);
    });

    expect(result.current.user).toEqual(mockUser);
    expect(result.current.token).toBe(mockToken);
    expect(result.current.loading).toBe(false);
  });

  it('initializes with initAuth failure callback', async () => {
    // Tests handling of initial session recovery failure
    let failureCallback: any;
    vi.mocked(authLib.initAuth).mockImplementation((success, fail) => {
      failureCallback = fail;
      return vi.fn();
    });

    const { result } = renderHook(() => useAuth(), { wrapper: AuthProvider });

    act(() => {
      failureCallback();
    });

    expect(result.current.user).toBeNull();
    expect(result.current.token).toBeNull();
    expect(result.current.loading).toBe(false);
  });

  it('handles successful login', async () => {
    // Tests standard popup-based login success path
    const mockUser = { uid: '456' };
    const mockToken = 'def';

    vi.mocked(authLib.initAuth).mockImplementation(() => vi.fn());

    let resolveLogin: any;
    const loginPromise = new Promise((resolve) => {
      resolveLogin = resolve;
    });
    vi.mocked(authLib.googleSignIn).mockReturnValue(loginPromise as any);

    const { result } = renderHook(() => useAuth(), { wrapper: AuthProvider });

    act(() => {
      result.current.handleLogin();
    });

    expect(result.current.isAuthLoading).toBe(true);
    expect(result.current.authError).toBeNull();

    await act(async () => {
      resolveLogin({ user: mockUser, accessToken: mockToken });
    });

    expect(result.current.user).toEqual(mockUser);
    expect(result.current.token).toBe(mockToken);
    expect(result.current.isAuthLoading).toBe(false);
  });

  it('handles successful login with null result', async () => {
    // Tests edge case where login resolves with null (e.g., cancelled popup)
    vi.mocked(authLib.initAuth).mockImplementation(() => vi.fn());

    let resolveLogin: any;
    const loginPromise = new Promise((resolve) => {
      resolveLogin = resolve;
    });
    vi.mocked(authLib.googleSignIn).mockReturnValue(loginPromise as any);

    const { result } = renderHook(() => useAuth(), { wrapper: AuthProvider });

    act(() => {
      result.current.handleLogin();
    });

    await act(async () => {
      resolveLogin(null);
    });

    expect(result.current.user).toBeNull();
    expect(result.current.token).toBeNull();
    expect(result.current.isAuthLoading).toBe(false);
  });

  it('handles login failure without message', async () => {
    // Tests fallback error message when error object lacks a message property
    const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.mocked(authLib.initAuth).mockImplementation(() => vi.fn());

    let rejectLogin: any;
    const loginPromise = new Promise((_, reject) => {
      rejectLogin = reject;
    });
    vi.mocked(authLib.googleSignIn).mockReturnValue(loginPromise as any);

    const { result } = renderHook(() => useAuth(), { wrapper: AuthProvider });

    act(() => {
      result.current.handleLogin();
    });

    await act(async () => {
      rejectLogin({});
    });

    expect(result.current.authError).toBe('Failed to sign in. Please try again.');
    expect(result.current.isAuthLoading).toBe(false);
    expect(result.current.user).toBeNull();
  });

  it('handles login failure', async () => {
    // Tests extraction of error message from rejected login promise
    const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.mocked(authLib.initAuth).mockImplementation(() => vi.fn());

    let rejectLogin: any;
    const loginPromise = new Promise((_, reject) => {
      rejectLogin = reject;
    });
    vi.mocked(authLib.googleSignIn).mockReturnValue(loginPromise as any);

    const { result } = renderHook(() => useAuth(), { wrapper: AuthProvider });

    act(() => {
      result.current.handleLogin();
    });

    await act(async () => {
      rejectLogin(new Error('Popup blocked'));
    });

    expect(result.current.authError).toBe('Failed to sign in. Popup blocked');
    expect(result.current.isAuthLoading).toBe(false);
    expect(result.current.user).toBeNull();
  });

  it('prevents multiple simultaneous login attempts', async () => {
    // Tests concurrency protection on login function
    vi.mocked(authLib.initAuth).mockImplementation(() => vi.fn());

    const loginPromise = new Promise(() => {}); // never resolves
    vi.mocked(authLib.googleSignIn).mockReturnValue(loginPromise as any);

    const { result } = renderHook(() => useAuth(), { wrapper: AuthProvider });

    act(() => {
      result.current.handleLogin();
    });

    expect(authLib.googleSignIn).toHaveBeenCalledTimes(1);

    act(() => {
      result.current.handleLogin();
    });

    // Should not call again because isAuthLoading is true
    expect(authLib.googleSignIn).toHaveBeenCalledTimes(1);
  });

  it('handles logout', async () => {
    // Tests clearing of state after successful logout
    vi.mocked(authLib.initAuth).mockImplementation(() => vi.fn());
    vi.mocked(authLib.logout).mockResolvedValue(undefined);

    const { result } = renderHook(() => useAuth(), { wrapper: AuthProvider });

    // Set some state first
    act(() => {
      result.current.setUser({ uid: 'test' } as any);
      result.current.setToken('test-token');
    });

    await act(async () => {
      await result.current.handleLogout();
    });

    expect(authLib.logout).toHaveBeenCalled();
    expect(result.current.user).toBeNull();
    expect(result.current.token).toBeNull();
  });

  it('calls unsubscribe on unmount', () => {
    // Tests cleanup of authentication listener
    const unsubscribeMock = vi.fn();
    vi.mocked(authLib.initAuth).mockReturnValue(unsubscribeMock);

    const { unmount } = renderHook(() => useAuth(), { wrapper: AuthProvider });

    unmount();

    expect(unsubscribeMock).toHaveBeenCalled();
  });
});
