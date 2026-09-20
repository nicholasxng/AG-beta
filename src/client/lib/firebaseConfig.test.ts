import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { getFirebaseConfig } from './firebaseConfig';

describe('firebaseConfig', () => {
  const originalEnv = { ...import.meta.env };

  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    // Restore original import.meta.env
    Object.keys(import.meta.env).forEach((key) => {
      delete (import.meta.env as any)[key];
    });
    Object.assign(import.meta.env, originalEnv);
  });

  it('reads environment variables correctly', () => {
    (import.meta.env as any).VITE_FIREBASE_API_KEY = 'test-key';
    (import.meta.env as any).VITE_FIREBASE_AUTH_DOMAIN = 'test.firebaseapp.com';
    (import.meta.env as any).VITE_FIREBASE_PROJECT_ID = 'test-project';
    (import.meta.env as any).VITE_FIREBASE_STORAGE_BUCKET = 'test.firebasestorage.app';
    (import.meta.env as any).VITE_FIREBASE_MESSAGING_SENDER_ID = '123456';
    (import.meta.env as any).VITE_FIREBASE_APP_ID = '1:123456:web:abcdef';
    (import.meta.env as any).VITE_FIREBASE_MEASUREMENT_ID = 'G-XYZ';
    (import.meta.env as any).VITE_FIREBASE_FIRESTORE_DATABASE_ID = 'custom-db';

    const config = getFirebaseConfig();

    expect(config).toEqual({
      apiKey: 'test-key',
      authDomain: 'test.firebaseapp.com',
      projectId: 'test-project',
      storageBucket: 'test.firebasestorage.app',
      messagingSenderId: '123456',
      appId: '1:123456:web:abcdef',
      measurementId: 'G-XYZ',
      firestoreDatabaseId: 'custom-db',
    });
  });

  it('falls back to default firestoreDatabaseId and empty strings when env vars are missing', () => {
    (import.meta.env as any).VITE_FIREBASE_API_KEY = '';
    (import.meta.env as any).VITE_FIREBASE_AUTH_DOMAIN = '';
    (import.meta.env as any).VITE_FIREBASE_PROJECT_ID = '';
    (import.meta.env as any).VITE_FIREBASE_STORAGE_BUCKET = '';
    (import.meta.env as any).VITE_FIREBASE_MESSAGING_SENDER_ID = '';
    (import.meta.env as any).VITE_FIREBASE_APP_ID = '';
    (import.meta.env as any).VITE_FIREBASE_MEASUREMENT_ID = '';
    (import.meta.env as any).VITE_FIREBASE_FIRESTORE_DATABASE_ID = '';

    const config = getFirebaseConfig();

    expect(config.firestoreDatabaseId).toBe('(default)');
    expect(config.apiKey).toBe('mock-api-key');
    expect(config.projectId).toBe('mock-project');
  });
});
