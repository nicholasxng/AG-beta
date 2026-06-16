import '@testing-library/jest-dom';
import { beforeAll, afterEach, afterAll, vi } from 'vitest';
import { server } from './src/mocks/server';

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
