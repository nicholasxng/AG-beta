import dotenv from 'dotenv';
dotenv.config();

import '@testing-library/jest-dom';
import { beforeAll, afterEach, afterAll, vi } from 'vitest';
import { server } from './src/client/mocks/server';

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

  process.env.GEMINI_API_KEY = 'test-key';
  process.env.GOOGLE_API_KEY = 'test-key';
  process.env.GEMINI_PRIMARY_MODEL = 'test-primary-model';
  process.env.GEMINI_FALLBACK_MODEL = 'test-fallback-model';

  server.listen({
    onUnhandledRequest: (request: any, print: any) => {
      // Ignore supertest localhost requests
      const url = new URL(request.url);
      if (url.hostname === '127.0.0.1' || url.hostname === 'localhost') {
        return;
      }
      print.error();
    },
  });
});
afterEach(() => server.resetHandlers());
afterAll(() => server.close());
