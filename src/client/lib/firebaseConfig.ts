export interface FirebaseClientConfig {
  apiKey: string;
  authDomain: string;
  projectId: string;
  storageBucket: string;
  messagingSenderId: string;
  appId: string;
  measurementId?: string;
  firestoreDatabaseId: string;
}

/**
 * Resolves Firebase client configuration from Vite environment variables (VITE_FIREBASE_*).
 * Provides graceful fallbacks:
 * - In test environments (Vitest/CI): uses hermetic mock credentials so Firebase SDK initializes without crashing.
 * - In production/build: defaults to the project client identifiers if not overridden by VITE_FIREBASE_* env vars.
 */
export function getFirebaseConfig(): FirebaseClientConfig {
  const isTest =
    (typeof process !== 'undefined' && (process.env.NODE_ENV === 'test' || process.env.VITEST === 'true')) ||
    import.meta.env?.MODE === 'test';

  const defaultApiKey = isTest ? 'mock-api-key' : 'AIzaSyBdY5G6sS2oGjpyC2o-onnx9WQWGecf4pk';
  const defaultAuthDomain = isTest ? 'mock.firebaseapp.com' : 'ai-career-agency-dev-2026.firebaseapp.com';
  const defaultProjectId = isTest ? 'mock-project' : 'ai-career-agency-dev-2026';
  const defaultStorageBucket = isTest ? 'mock.firebasestorage.app' : 'ai-career-agency-dev-2026.firebasestorage.app';
  const defaultSenderId = isTest ? '123456789' : '951268186969';
  const defaultAppId = isTest ? '1:123456789:web:mockappid' : '1:951268186969:web:b620a3837e1be03106ca48';

  const getEnv = (key: string): string => {
    return (
      (import.meta.env && (import.meta.env as any)[key]) ||
      (typeof process !== 'undefined' && process.env && process.env[key]) ||
      ''
    );
  };

  const apiKey = getEnv('VITE_FIREBASE_API_KEY') || defaultApiKey;
  const authDomain = getEnv('VITE_FIREBASE_AUTH_DOMAIN') || defaultAuthDomain;
  const projectId = getEnv('VITE_FIREBASE_PROJECT_ID') || defaultProjectId;
  const storageBucket = getEnv('VITE_FIREBASE_STORAGE_BUCKET') || defaultStorageBucket;
  const messagingSenderId = getEnv('VITE_FIREBASE_MESSAGING_SENDER_ID') || defaultSenderId;
  const appId = getEnv('VITE_FIREBASE_APP_ID') || defaultAppId;
  const measurementId = getEnv('VITE_FIREBASE_MEASUREMENT_ID');
  const firestoreDatabaseId = getEnv('VITE_FIREBASE_FIRESTORE_DATABASE_ID') || '(default)';

  return {
    apiKey,
    authDomain,
    projectId,
    storageBucket,
    messagingSenderId,
    appId,
    measurementId,
    firestoreDatabaseId,
  };
}

export const firebaseConfig = getFirebaseConfig();
