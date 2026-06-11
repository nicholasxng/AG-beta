import { describe, it, expect, vi, beforeEach } from 'vitest';
import { googleSignIn, logout, initAuth } from './auth';
import { signInWithPopup, getAuth } from 'firebase/auth';

vi.mock('../../firebase-applet-config.json', () => ({
  default: {
    apiKey: "mock_api_key",
    authDomain: "mock.firebaseapp.com",
    projectId: "mock_project_id",
    storageBucket: "mock.appspot.com",
    messagingSenderId: "mock_sender",
    appId: "mock_add_id",
    firestoreDatabaseId: "mock_db"
  }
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
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('should authenticate user and return token', async () => {
    vi.mocked(signInWithPopup).mockResolvedValueOnce({
      user: { uid: '123' },
      token: 'mock-access-token'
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
