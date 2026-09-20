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
 * Falls back to sensible defaults or empty strings to prevent client bundle crash.
 */
export function getFirebaseConfig(): FirebaseClientConfig {
  const apiKey = import.meta.env?.VITE_FIREBASE_API_KEY || '';
  const authDomain = import.meta.env?.VITE_FIREBASE_AUTH_DOMAIN || '';
  const projectId = import.meta.env?.VITE_FIREBASE_PROJECT_ID || '';
  const storageBucket = import.meta.env?.VITE_FIREBASE_STORAGE_BUCKET || '';
  const messagingSenderId = import.meta.env?.VITE_FIREBASE_MESSAGING_SENDER_ID || '';
  const appId = import.meta.env?.VITE_FIREBASE_APP_ID || '';
  const measurementId = import.meta.env?.VITE_FIREBASE_MEASUREMENT_ID || '';
  const firestoreDatabaseId = import.meta.env?.VITE_FIREBASE_FIRESTORE_DATABASE_ID || '(default)';

  if (!apiKey && import.meta.env?.MODE !== 'test') {
    console.warn('[Firebase] VITE_FIREBASE_API_KEY is not defined. Ensure client environment variables are configured.');
  }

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
