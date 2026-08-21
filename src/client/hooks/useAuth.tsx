import React, { useState, useEffect } from 'react';
import { initAuth, googleSignIn, logout } from '../lib/auth';
import type { User } from 'firebase/auth';
import { MOCK_USER_ID } from '../mockData';

export interface AuthContextType {
  user: User | null;
  setUser: React.Dispatch<React.SetStateAction<User | null>>;
  token: string | null;
  setToken: React.Dispatch<React.SetStateAction<string | null>>;
  loading: boolean;
  setLoading: React.Dispatch<React.SetStateAction<boolean>>;
  isAuthLoading: boolean;
  setIsAuthLoading: React.Dispatch<React.SetStateAction<boolean>>;
  authError: string | null;
  setAuthError: React.Dispatch<React.SetStateAction<string | null>>;
  handleLogin: () => void;
  handleLogout: () => Promise<void>;
}

export const AuthContext = React.createContext<AuthContextType | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [isAuthLoading, setIsAuthLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  useEffect(() => {
    if (typeof localStorage !== 'undefined' && localStorage.getItem('E2E_MOCK_USER')) {
      setUser({ uid: MOCK_USER_ID, email: 'test@example.com' } as User);
      setLoading(false);
      return;
    }
    const unsubscribe = initAuth(
      (u, t) => {
        setUser(u);
        setToken(t);
        setLoading(false);
        setIsAuthLoading(false);
      },
      () => {
        setUser(null);
        setToken(null);
        setLoading(false);
        setIsAuthLoading(false);
      },
    );
    return () => unsubscribe();
  }, []);

  const handleLogin = () => {
    if (isAuthLoading) return;

    // Start login synchronously to maintain browser trusted event (popup) gesture
    const signInPromise = googleSignIn();

    setAuthError(null);
    setIsAuthLoading(true);

    signInPromise
      .then((result) => {
        if (result) {
          setUser(result.user);
          setToken(result.accessToken);
        }
        setIsAuthLoading(false);
      })
      .catch((err: any) => {
        console.error(err);
        setAuthError('Failed to sign in. ' + (err.message || 'Please try again.'));
        setIsAuthLoading(false);
      });
  };

  const handleLogout = async () => {
    await logout();
    setUser(null);
    setToken(null);
  };

  const value = {
    user,
    setUser,
    token,
    setToken,
    loading,
    setLoading,
    isAuthLoading,
    setIsAuthLoading,
    authError,
    setAuthError,
    handleLogin,
    handleLogout,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = React.useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
