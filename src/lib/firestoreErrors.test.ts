import { describe, it, expect, vi, beforeEach, afterEach, type MockInstance } from 'vitest';
import { handleFirestoreError, OperationType } from './firestoreErrors';

// Tests: Error handling utility for Firestore
vi.mock('../lib/auth', () => ({
  auth: {
    currentUser: {
      uid: 'test-user-123',
      email: 'test@example.com',
      emailVerified: true,
      isAnonymous: false,
    }
  }
}));

describe('handleFirestoreError', () => {
  let consoleErrorSpy: MockInstance;

  beforeEach(() => {
    consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  it('formats an Error object correctly and throws a JSON stringified error', () => {
    const error = new Error('Permission denied');
    const path = 'users/123';

    expect(() => handleFirestoreError(error, OperationType.GET, path)).toThrowError(
      /Permission denied/
    );

    expect(consoleErrorSpy).toHaveBeenCalledOnce();
    const loggedString = consoleErrorSpy.mock.calls[0][1];
    const loggedError = JSON.parse(loggedString);

    expect(loggedError).toStrictEqual({
      error: 'Permission denied',
      operationType: 'get',
      path: 'users/123',
      authInfo: {
        userId: 'test-user-123',
        email: 'test@example.com',
        emailVerified: true,
        isAnonymous: false,
      }
    });
  });

  it('formats a non-Error object correctly', () => {
    const error = 'Some string error';
    const path = null;

    expect(() => handleFirestoreError(error, OperationType.LIST, path)).toThrowError(
      /Some string error/
    );

    expect(consoleErrorSpy).toHaveBeenCalledOnce();
    const loggedString = consoleErrorSpy.mock.calls[0][1];
    const loggedError = JSON.parse(loggedString);

    expect(loggedError).toStrictEqual({
      error: 'Some string error',
      operationType: 'list',
      path: null,
      authInfo: {
        userId: 'test-user-123',
        email: 'test@example.com',
        emailVerified: true,
        isAnonymous: false,
      }
    });
  });
});
