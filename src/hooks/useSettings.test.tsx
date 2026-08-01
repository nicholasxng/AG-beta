/**
 * @vitest-environment jsdom
 */
import React from 'react';
import { render, screen, act, waitFor } from '@testing-library/react';
import { vi, describe, it, expect, beforeEach, afterEach } from 'vitest';
import { SettingsProvider, useSettings } from './useSettings';
import { AuthContext } from './useAuth';
import * as firestore from 'firebase/firestore';

// Mock Firebase Auth and Firestore
vi.mock('firebase/firestore', async () => {
  const actual = await vi.importActual('firebase/firestore');
  return {
    ...actual,
    getDocFromServer: vi.fn(),
    getDoc: vi.fn(),
    setDoc: vi.fn(),
    doc: vi.fn((db, collection, id) => ({ collection, id })),
    serverTimestamp: vi.fn(() => 'mock-timestamp'),
  };
});
vi.mock('../lib/auth', () => ({
  db: {},
}));

const mockUser = { uid: 'test-user-123' };

function TestComponent() {
  const { sheetId, docId, isSettingsLoading, saveSettings, setSheetId } = useSettings();

  return (
    <div>
      <div data-testid="loading">{isSettingsLoading ? 'loading' : 'ready'}</div>
      <div data-testid="sheet">{sheetId}</div>
      <div data-testid="doc">{docId}</div>
      <button onClick={() => setSheetId('new-sheet')} data-testid="btn-change">
        Change Sheet
      </button>
      <button onClick={() => saveSettings('s1', 'd1')} data-testid="btn-save">
        Save
      </button>
    </div>
  );
}

function renderWithProvider(ui: React.ReactElement, user: any = mockUser) {
  return render(
    <AuthContext.Provider
      value={{
        user,
        handleLogout: vi.fn(),
        token: null,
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
      <SettingsProvider>{ui}</SettingsProvider>
    </AuthContext.Provider>,
  );
}

describe('useSettings hook', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.resetAllMocks();
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('loads default config when no local storage or firestore exists', async () => {
    // Mock firestore throwing or returning empty
    (firestore.getDocFromServer as any).mockImplementation(() => Promise.reject(new Error('not found')));
    (firestore.getDoc as any).mockImplementation(() => Promise.resolve({ exists: () => false }));

    renderWithProvider(<TestComponent />);

    // initially loading
    expect(screen.getByTestId('loading').textContent).toBe('loading');

    // flush promises
    await act(async () => {
      await vi.runAllTimersAsync();
    });

    expect(screen.getByTestId('loading').textContent).toBe('ready');
    expect(screen.getByTestId('sheet').textContent).toBe('');
    expect(screen.getByTestId('doc').textContent).toBe('');
  });

  it('loads cached sheetId and docId from localStorage', async () => {
    localStorage.setItem(`recruiter_sheetId_${mockUser.uid}`, 'sheet-123');
    localStorage.setItem(`recruiter_docId_${mockUser.uid}`, 'doc-456');

    (firestore.getDocFromServer as any).mockImplementation(() => Promise.resolve({ exists: () => true }));
    (firestore.getDoc as any).mockImplementation(() => Promise.resolve({ exists: () => false }));

    renderWithProvider(<TestComponent />);

    await act(async () => {
      await vi.runAllTimersAsync();
    });

    expect(screen.getByTestId('sheet').textContent).toBe('sheet-123');
    expect(screen.getByTestId('doc').textContent).toBe('doc-456');
  });

  it('debounces auto-save on change', async () => {
    (firestore.getDocFromServer as any).mockImplementation(() => Promise.resolve({ exists: () => true }));
    (firestore.getDoc as any).mockImplementation(() => Promise.resolve({ exists: () => false }));

    renderWithProvider(<TestComponent />);

    await act(async () => {
      await vi.runAllTimersAsync();
    });

    // Trigger change
    act(() => {
      screen.getByTestId('btn-change').click();
    });

    expect(screen.getByTestId('sheet').textContent).toBe('new-sheet');

    // Fast forward 1 second, should not have called setDoc yet
    await act(async () => {
      vi.advanceTimersByTime(1000);
    });
    expect(firestore.setDoc).not.toHaveBeenCalled();

    // Fast forward another 1.5 seconds, should trigger save
    await act(async () => {
      vi.advanceTimersByTime(1500);
    });

    expect(firestore.setDoc).toHaveBeenCalledTimes(1);
  });
});
