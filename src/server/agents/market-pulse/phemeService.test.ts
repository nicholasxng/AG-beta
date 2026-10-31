import { describe, it, expect, vi, beforeEach } from 'vitest';
import { PhemeService } from './phemeService';

// Mock firestore admin
vi.mock('../../api/lib/firestore-admin', () => {
  return {
    adminDb: {
      doc: vi.fn(),
      collection: vi.fn(),
    },
  };
});

// Mock missionWorker to keep unit tests deterministic without network/LLM dependencies (M2)
vi.mock('./missionWorker', () => ({
  createAndDispatchMission: vi.fn().mockResolvedValue({
    missionId: 'msn-mock-fallback-123',
    acknowledgedMessage: 'Research mission queued for Investigate FinOps',
  }),
}));

import { adminDb } from '../../api/lib/firestore-admin';

describe('PhemeService Facade (T011 & T012)', () => {
  let phemeService: PhemeService;

  beforeEach(() => {
    vi.clearAllMocks();
    (adminDb.doc as any).mockReturnValue({
      set: vi.fn().mockResolvedValue(undefined),
      update: vi.fn().mockResolvedValue(undefined),
      get: vi.fn().mockResolvedValue({ exists: false }),
    });
    phemeService = new PhemeService();
  });

  describe('getDossierForTopicOrEntity (FR-012 / HIGH-2)', () => {
    it('returns null when intelligence_dossiers collection is empty', async () => {
      (adminDb.collection as any).mockReturnValue({
        get: vi.fn().mockResolvedValue({ empty: true, docs: [] }),
      });

      const dossier = await phemeService.getDossierForTopicOrEntity('user-1', 'Stripe');
      expect(dossier).toBeNull();
    });

    it('returns null when no dossier matches the requested query', async () => {
      const existingDossier = {
        topicOrEntity: 'Databricks',
        executiveSummary: 'Lakehouse overview',
        isStale: false,
      };

      (adminDb.collection as any).mockReturnValue({
        get: vi.fn().mockResolvedValue({
          empty: false,
          docs: [{ data: () => existingDossier, id: 'dos-1' }],
        }),
      });

      const dossier = await phemeService.getDossierForTopicOrEntity('user-1', 'Stripe');
      expect(dossier).toBeNull();
    });

    it('returns matching fresh dossier with isStale=false', async () => {
      const freshDossier = {
        topicOrEntity: 'Stripe',
        executiveSummary: 'Fintech platform infrastructure trends',
        expiresAt: new Date(Date.now() + 10 * 24 * 3600 * 1000).toISOString(),
        isStale: false,
      };

      (adminDb.collection as any).mockReturnValue({
        get: vi.fn().mockResolvedValue({
          empty: false,
          docs: [{ data: () => freshDossier, id: 'dos-1' }],
        }),
      });

      const dossier = await phemeService.getDossierForTopicOrEntity('user-1', 'stripe');
      expect(dossier).not.toBeNull();
      expect(dossier?.topicOrEntity).toBe('Stripe');
      expect(dossier?.isStale).toBe(false);
    });

    it('marks matching dossier as isStale=true when expiresAt has elapsed', async () => {
      const expiredDossier = {
        topicOrEntity: 'FinOps Tooling',
        executiveSummary: 'Cloud cost intelligence',
        expiresAt: new Date(Date.now() - 2 * 24 * 3600 * 1000).toISOString(), // expired 2 days ago
        isStale: false,
      };

      (adminDb.collection as any).mockReturnValue({
        get: vi.fn().mockResolvedValue({
          empty: false,
          docs: [{ data: () => expiredDossier, id: 'dos-2' }],
        }),
      });

      const dossier = await phemeService.getDossierForTopicOrEntity('user-1', 'FinOps');
      expect(dossier).not.toBeNull();
      expect(dossier?.topicOrEntity).toBe('FinOps Tooling');
      expect(dossier?.isStale).toBe(true);
    });
  });

  describe('Pluggable mission delegate', () => {
    it('dispatches commissionMission to registered delegate', async () => {
      const mockDelegate = vi.fn().mockResolvedValue({
        missionId: 'msn-123',
        acknowledgedMessage: 'Investigating FinOps tooling...',
      });

      phemeService.setMissionWorkerDelegate(mockDelegate);

      const res = await phemeService.commissionMission('user-1', 'Investigate FinOps');
      expect(mockDelegate).toHaveBeenCalledWith('user-1', 'Investigate FinOps');
      expect(res.missionId).toBe('msn-123');
    });

    it('falls back to the mission worker when no delegate is registered (M2)', async () => {
      const missionRes = await phemeService.commissionMission('user-1', 'Investigate FinOps');
      expect(missionRes.missionId).toBeDefined();
      expect(missionRes.acknowledgedMessage).toContain('queued');
    });
  });
});
