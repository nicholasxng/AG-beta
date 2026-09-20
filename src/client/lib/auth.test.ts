import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { googleSignIn, logout, initAuth } from './auth';
import { signInWithPopup, getAuth, onAuthStateChanged, GoogleAuthProvider } from 'firebase/auth';

vi.mock('./firebaseConfig', () => ({
  firebaseConfig: {
    apiKey: 'mock_api_key',
    authDomain: 'mock.firebaseapp.com',
    projectId: 'mock_project_id',
    storageBucket: 'mock.appspot.com',
    messagingSenderId: 'mock_sender',
    appId: 'mock_add_id',
    firestoreDatabaseId: 'mock_db',
  },
  getFirebaseConfig: () => ({
    apiKey: 'mock_api_key',
    authDomain: 'mock.firebaseapp.com',
    projectId: 'mock_project_id',
    storageBucket: 'mock.appspot.com',
    messagingSenderId: 'mock_sender',
    appId: 'mock_add_id',
    firestoreDatabaseId: 'mock_db',
  }),
}));

vi.mock('firebase/app', () => ({
  initializeApp: vi.fn(),
}));

vi.mock('firebase/firestore', () => ({
  getFirestore: vi.fn(),
}));

vi.mock('firebase/auth', () => {
  const mockSignOut = vi.fn();
  return {
    getAuth: vi.fn().mockImplementation(() => ({
      signOut: mockSignOut,
    })),
    GoogleAuthProvider: class {
      setCustomParameters = vi.fn();
      addScope = vi.fn();
      static credentialFromResult = (result: any) => ({ accessToken: result.token });
    },
    signInWithPopup: vi.fn(),
    onAuthStateChanged: vi.fn(),
  };
});

describe('Auth Service', () => {
  let consoleWarnSpy: ReturnType<typeof vi.spyOn>;
  let consoleErrorSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(async () => {
    vi.clearAllMocks();
    consoleWarnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    await logout(); // Reset module-level cachedAccessToken
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  // Tests: Authentication edge cases
  describe('googleSignIn', () => {
    it('should prevent duplicate sign-in requests', async () => {
      vi.mocked(signInWithPopup).mockImplementationOnce(
        () =>
          new Promise((resolve) =>
            setTimeout(
              () =>
                resolve({
                  user: { uid: '123' },
                  token: 'mock-access-token',
                } as any),
              100,
            ),
          ),
      );

      // Fire off two requests concurrently
      const promise1 = googleSignIn();
      const promise2 = googleSignIn();

      const [result1, result2] = await Promise.all([promise1, promise2]);

      expect(result1).toBeDefined();
      expect(result2).toBeNull();
      expect(consoleWarnSpy).toHaveBeenCalledWith('Sign-in already in progress. Ignoring duplicate request.');
    });

    it('should throw an error if no access token is available in credential', async () => {
      vi.mocked(signInWithPopup).mockResolvedValueOnce({
        user: { uid: '123' },
      } as any);

      // Override the credential getter to return no token
      vi.spyOn(GoogleAuthProvider, 'credentialFromResult').mockReturnValueOnce({ accessToken: undefined } as any);

      await expect(googleSignIn()).rejects.toThrow('Failed to get access token from Firebase Auth');
      expect(consoleErrorSpy).toHaveBeenCalled();
    });

    it('should rethrow non-cancellation errors', async () => {
      const genericError = new Error('Generic error');
      vi.mocked(signInWithPopup).mockRejectedValueOnce(genericError);

      await expect(googleSignIn()).rejects.toThrow('Generic error');
      expect(consoleErrorSpy).toHaveBeenCalledWith('Sign in error:', genericError);
    });
  });

  // Tests: Auth Initialization states
  describe('initAuth', () => {
    it('should call onAuthSuccess with null token if no token is cached and not signing in', async () => {
      // Clear out any cached state by logging out first
      await logout();

      const mockSuccess = vi.fn();
      const mockFailure = vi.fn();
      initAuth(mockSuccess, mockFailure);

      // Trigger the mock callback
      const authCallback = vi.mocked(onAuthStateChanged).mock.calls[0][1] as Function;
      authCallback({ uid: '123' });

      expect(mockSuccess).toHaveBeenCalledWith({ uid: '123' }, null);
      expect(mockFailure).not.toHaveBeenCalled();
    });

    it('should call onAuthFailure when no user is present', () => {
      const mockSuccess = vi.fn();
      const mockFailure = vi.fn();
      initAuth(mockSuccess, mockFailure);

      const authCallback = vi.mocked(onAuthStateChanged).mock.calls[0][1] as Function;
      authCallback(null);

      expect(mockFailure).toHaveBeenCalled();
      expect(mockSuccess).not.toHaveBeenCalled();
    });

    it('should call onAuthSuccess with cached token if one exists', async () => {
      // First sign in to set the cached token
      vi.mocked(signInWithPopup).mockResolvedValueOnce({
        user: { uid: '123' },
        token: 'cached-token-123',
      } as any);
      await googleSignIn();

      const mockSuccess = vi.fn();
      initAuth(mockSuccess);

      const authCallback = vi.mocked(onAuthStateChanged).mock.calls[0][1] as Function;
      authCallback({ uid: '123' });

      expect(mockSuccess).toHaveBeenCalledWith({ uid: '123' }, 'cached-token-123');
    });

    it('should safely do nothing if user is present but onAuthSuccess is omitted', async () => {
      // First sign in to set the cached token
      vi.mocked(signInWithPopup).mockResolvedValueOnce({
        user: { uid: '123' },
        token: 'cached-token-123',
      } as any);
      await googleSignIn();

      initAuth();
      const authCallback = vi.mocked(onAuthStateChanged).mock.calls[0][1] as Function;

      expect(() => authCallback({ uid: '123' })).not.toThrow();
    });

    it('should safely do nothing if user is null but onAuthFailure is omitted', () => {
      initAuth();
      const authCallback = vi.mocked(onAuthStateChanged).mock.calls[0][1] as Function;

      expect(() => authCallback(null)).not.toThrow();
    });

    it('should not call onAuthSuccess if user is present but isSigningIn is true and no token is cached', async () => {
      await logout(); // Ensure no token cached

      // Delay sign in to keep isSigningIn = true
      let resolveSignIn: any;
      const signInPromise = new Promise((resolve) => {
        resolveSignIn = resolve;
      });
      vi.mocked(signInWithPopup).mockImplementationOnce(() => signInPromise as any);

      const signin = googleSignIn(); // Sets isSigningIn to true

      const mockSuccess = vi.fn();
      initAuth(mockSuccess);
      const authCallback = vi.mocked(onAuthStateChanged).mock.calls[0][1] as Function;

      // Trigger callback while isSigningIn is true
      authCallback({ uid: '123' });

      expect(mockSuccess).not.toHaveBeenCalled();

      // Clean up
      resolveSignIn({ user: { uid: '123' }, token: 'mock' });
      await signin;
    });
  });

  it('should authenticate user and return token', async () => {
    vi.mocked(signInWithPopup).mockResolvedValueOnce({
      user: { uid: '123' },
      token: 'mock-access-token',
    } as any);

    const result = await googleSignIn();
    expect(result).toBeDefined();
    expect(result?.user.uid).toBe('123');
    expect(result?.accessToken).toBe('mock-access-token');
  });

  it('should handle cancellation error gracefully', async () => {
    const cancelError = new Error('Cancelled');
    (cancelError as any).code = 'auth/popup-closed-by-user';
    vi.mocked(signInWithPopup).mockRejectedValueOnce(cancelError);

    const result = await googleSignIn();
    expect(result).toBeNull();
  });

  it('should log out successfully', async () => {
    await logout();
    expect(vi.mocked(getAuth)().signOut).toHaveBeenCalled();
  });
});
