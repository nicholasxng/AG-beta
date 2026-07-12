import '@testing-library/jest-dom';
import { beforeAll, afterEach, afterAll, vi } from 'vitest';
import { server } from './src/mocks/server';

process.env.GEMINI_API_KEY = process.env.GEMINI_API_KEY || 'dummy_api_key';
process.env.GOOGLE_API_KEY = process.env.GOOGLE_API_KEY || 'dummy_api_key';
process.env.GEMINI_PRIMARY_MODEL = process.env.GEMINI_PRIMARY_MODEL || 'dummy_primary_model';
process.env.GEMINI_FALLBACK_MODEL = process.env.GEMINI_FALLBACK_MODEL || 'dummy_fallback_model';

beforeAll(() => {
  // Mock localStorage for jsdom
  const localStorageMock = {
    getItem: vi.fn(),
    setItem: vi.fn(),
    removeItem: vi.fn(),
    clear: vi.fn(),
  };
  global.localStorage = localStorageMock as any;

  server.listen({
    onUnhandledRequest: (request, print) => {
      // Ignore supertest localhost requests
      const url = new URL(request.url);
      if (url.hostname === '127.0.0.1' || url.hostname === 'localhost') {
        return;
      }
      print.error();
    }
  });
});
afterEach(() => server.resetHandlers());
afterAll(() => server.close());
