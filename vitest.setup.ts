import dotenv from 'dotenv';
dotenv.config();

// Ensure test environment variables are available before any test module is imported
process.env.NODE_ENV = 'test';
process.env.GEMINI_PRIMARY_MODEL = process.env.GEMINI_PRIMARY_MODEL || 'test-primary-model';
process.env.GEMINI_FALLBACK_MODEL = process.env.GEMINI_FALLBACK_MODEL || 'test-fallback-model';
process.env.GEMINI_GROUNDING_API_KEY = process.env.GEMINI_GROUNDING_API_KEY || 'test-key';
process.env.VITE_FIREBASE_API_KEY = process.env.VITE_FIREBASE_API_KEY || 'mock-api-key';
process.env.VITE_FIREBASE_AUTH_DOMAIN = process.env.VITE_FIREBASE_AUTH_DOMAIN || 'mock.firebaseapp.com';
process.env.VITE_FIREBASE_PROJECT_ID = process.env.VITE_FIREBASE_PROJECT_ID || 'mock-project';
process.env.VITE_FIREBASE_STORAGE_BUCKET = process.env.VITE_FIREBASE_STORAGE_BUCKET || 'mock.appspot.com';
process.env.VITE_FIREBASE_MESSAGING_SENDER_ID = process.env.VITE_FIREBASE_MESSAGING_SENDER_ID || '123456';
process.env.VITE_FIREBASE_APP_ID = process.env.VITE_FIREBASE_APP_ID || 'mock-app-id';
process.env.VITE_FIREBASE_FIRESTORE_DATABASE_ID = process.env.VITE_FIREBASE_FIRESTORE_DATABASE_ID || '(default)';
// LLM provider isolation (research.md §2): a developer's local .env must never
// alter the legacy-harness unit tests or trigger MSW unhandled OpenCode requests.
// OpenCode Go unit tests opt in explicitly via vi.stubEnv.
process.env.LLM_PROVIDER = 'gemini';
process.env.OPENCODE_API_KEY = '';
// Never let the unit/integration suite spend the developer's Exa credit.
// Tests that need Exa behavior inject a custom client or stub this key.
delete process.env.EXA_API_KEY;
// Same for Mem0: tests must inject a mock rather than call the SaaS API.
delete process.env.MEM0_ATLAS_API_KEY;

import '@testing-library/jest-dom';
import { beforeAll, afterEach, afterAll, vi } from 'vitest';
import { server } from './src/client/mocks/server';
import { clearMockStore } from './src/server/api/lib/firestore-mock';

let mswFetch: typeof globalThis.fetch;

beforeAll(() => {
  // Mock localStorage for jsdom with backing store
  const store: Record<string, string> = {};
  const localStorageMock = {
    getItem: vi.fn((key: string) => store[key] || null),
    setItem: vi.fn((key: string, value: string) => {
      store[key] = value;
    }),
    removeItem: vi.fn((key: string) => {
      delete store[key];
    }),
    clear: vi.fn(() => {
      for (const k in store) delete store[k];
    }),
  };
  global.localStorage = localStorageMock as any;

  server.listen({
    onUnhandledRequest: (request: any, print: any) => {
      // Ignore supertest localhost requests
      const url = new URL(request.url);
      if (
        url.hostname === '127.0.0.1' ||
        url.hostname === 'localhost' ||
        url.hostname === '::1' ||
        url.hostname === '[::1]'
      ) {
        return;
      }
      print.error();
    },
  });

  mswFetch = globalThis.fetch;
});

afterEach(() => {
  if (mswFetch) {
    globalThis.fetch = mswFetch;
  }
  server.resetHandlers();
  clearMockStore();
});
afterAll(() => server.close());
