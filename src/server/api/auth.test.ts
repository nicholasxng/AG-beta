import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { isMockEnv } from '../config/env';
import { verifyThreadOwnership, requireAuth } from './auth';
import { adminAuth } from './lib/firestore-admin';

vi.mock('./lib/firestore-admin', () => ({
  adminAuth: {
    verifyIdToken: vi.fn(),
  },
}));

describe('Auth Helpers', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  describe('isMockEnv', () => {
    it('returns true when NODE_ENV is test', () => {
      expect(isMockEnv()).toBe(true);
    });

    it('returns false when NODE_ENV is production and E2E_MOCK_FIRESTORE is unset', () => {
      vi.stubEnv('NODE_ENV', 'production');
      vi.stubEnv('E2E_MOCK_FIRESTORE', '');
      expect(isMockEnv()).toBe(false);
    });
  });

  describe('verifyThreadOwnership', () => {
    it('returns mock thread id in mock environment', async () => {
      const req = {
        headers: {},
        query: {},
      } as any;

      const result = await verifyThreadOwnership(req, 'custom-thread-id');
      expect(result).toBe('custom-thread-id');
    });

    it('generates a thread id in mock environment when not provided', async () => {
      const req = {
        headers: {},
        query: {},
      } as any;

      const result = await verifyThreadOwnership(req);
      expect(result).toMatch(/^thread-\d+/);
    });

    it('verifies token via adminAuth in non-mock environment', async () => {
      vi.stubEnv('NODE_ENV', 'production');
      vi.stubEnv('E2E_MOCK_FIRESTORE', '');
      vi.mocked(adminAuth.verifyIdToken).mockResolvedValueOnce({ uid: 'real-user-123' } as any);

      const req = {
        headers: { authorization: 'Bearer valid-id-token' },
        query: {},
      } as any;

      const uid = await verifyThreadOwnership(req, 'real-user-123');
      expect(uid).toBe('real-user-123');
      expect(adminAuth.verifyIdToken).toHaveBeenCalledWith('valid-id-token');
    });

    it('rejects with UNAUTHORIZED if token is missing in non-mock environment', async () => {
      vi.stubEnv('NODE_ENV', 'production');
      vi.stubEnv('E2E_MOCK_FIRESTORE', '');

      const req = {
        headers: {},
        query: {},
      } as any;

      await expect(verifyThreadOwnership(req)).rejects.toThrow('UNAUTHORIZED');
    });

    it('rejects with FORBIDDEN if token uid does not match expectedThreadId in non-mock environment', async () => {
      vi.stubEnv('NODE_ENV', 'production');
      vi.stubEnv('E2E_MOCK_FIRESTORE', '');
      vi.mocked(adminAuth.verifyIdToken).mockResolvedValueOnce({ uid: 'user-abc' } as any);

      const req = {
        headers: { authorization: 'Bearer user-abc-token' },
        query: {},
      } as any;

      await expect(verifyThreadOwnership(req, 'user-xyz')).rejects.toThrow('FORBIDDEN');
    });

    it('accepts exact valid-mock-token in development environment without calling verifyIdToken (M1)', async () => {
      vi.stubEnv('NODE_ENV', 'development');
      vi.stubEnv('E2E_MOCK_FIRESTORE', '');

      const req = {
        headers: { authorization: 'Bearer valid-mock-token' },
        query: {},
      } as any;

      const uid = await verifyThreadOwnership(req);
      expect(uid).toBe('valid-mock-token');
      expect(adminAuth.verifyIdToken).not.toHaveBeenCalled();
    });

    it('does NOT bypass arbitrary tokens in development when not equal to valid-mock-token (M1)', async () => {
      vi.stubEnv('NODE_ENV', 'development');
      vi.stubEnv('E2E_MOCK_FIRESTORE', '');
      vi.mocked(adminAuth.verifyIdToken).mockResolvedValueOnce({ uid: 'verified-dev-user' } as any);

      const req = {
        headers: { authorization: 'Bearer some-other-token' },
        query: {},
      } as any;

      const uid = await verifyThreadOwnership(req);
      expect(uid).toBe('verified-dev-user');
      expect(adminAuth.verifyIdToken).toHaveBeenCalledWith('some-other-token');
    });

    it('does NOT bypass valid-mock-token in production environment (M1)', async () => {
      vi.stubEnv('NODE_ENV', 'production');
      vi.stubEnv('E2E_MOCK_FIRESTORE', '');
      vi.mocked(adminAuth.verifyIdToken).mockRejectedValueOnce(new Error('Invalid token'));

      const req = {
        headers: { authorization: 'Bearer valid-mock-token' },
        query: {},
      } as any;

      await expect(verifyThreadOwnership(req)).rejects.toThrow('UNAUTHORIZED');
      expect(adminAuth.verifyIdToken).toHaveBeenCalledWith('valid-mock-token');
    });
  });

  describe('requireAuth Middleware', () => {
    it('calls next() in mock environment', async () => {
      const req = { headers: {}, query: {} } as any;
      const res = { status: vi.fn().mockReturnThis(), json: vi.fn() } as any;
      const next = vi.fn();

      await requireAuth(req, res, next);
      expect(next).toHaveBeenCalled();
      expect(req.user).toBeDefined();
    });

    it('returns 401 Unauthorized when auth fails in non-mock environment', async () => {
      vi.stubEnv('NODE_ENV', 'production');
      vi.stubEnv('E2E_MOCK_FIRESTORE', '');

      const req = { headers: {}, query: {} } as any;
      const res = { status: vi.fn().mockReturnThis(), json: vi.fn() } as any;
      const next = vi.fn();

      await requireAuth(req, res, next);
      expect(next).not.toHaveBeenCalled();
      expect(res.status).toHaveBeenCalledWith(401);
      expect(res.json).toHaveBeenCalledWith({ error: 'Unauthorized' });
    });
  });
});
