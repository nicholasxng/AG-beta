import { describe, it, expect, vi, beforeEach } from 'vitest';
import { PhemeService } from './phemeService';
import type { CandidateMarketContext } from './types';

// Mock firestore admin
vi.mock('../../api/lib/firestore-admin', () => {
  return {
    adminDb: {
      doc: vi.fn(),
      collection: vi.fn(),
    },
  };
});

// Mock distillationService and missionWorker to ensure deterministic unit test execution without network/LLM dependencies (M2)
vi.mock('./distillationService', () => ({
  distillContent: vi.fn().mockResolvedValue({
    takeaways: [
      {
        insight: 'Content ingestion acknowledged.',
        tacticalApplication: 'Review takeaways when distillation is processed.',
        appliesToCompanies: ['Tech General'],
        appliesToRoles: ['Engineering'],
      },
      {
        insight: 'Source tracked: https://example.com',
        tacticalApplication: 'Use link takeaways during company interview preparation.',
        appliesToCompanies: ['Tech General'],
        appliesToRoles: ['Engineering'],
      },
    ],
    summaryMessage: 'Analyzed link: https://example.com',
    confidence: 'medium',
  }),
}));

vi.mock('./missionWorker', () => ({
  createAndDispatchMission: vi.fn().mockResolvedValue({
    missionId: 'msn-mock-fallback-123',
    acknowledgedMessage: 'Research mission queued for Investigate FinOps',
  }),
}));

import { adminDb } from '../../api/lib/firestore-admin';

describe('PhemeService Facade (T011 & T012)', () => {
  let phemeService: PhemeService;
  let mockContextSource: any;

  beforeEach(() => {
    vi.clearAllMocks();
    mockContextSource = {
      hydrate: vi.fn(),
    };
    (adminDb.doc as any).mockReturnValue({
      set: vi.fn().mockResolvedValue(undefined),
      update: vi.fn().mockResolvedValue(undefined),
      get: vi.fn().mockResolvedValue({ exists: false }),
    });
    phemeService = new PhemeService(mockContextSource);
  });

  describe('detectChatIntelligenceIntent', () => {
    it('detects URL drop intent', () => {
      const intent = phemeService.detectChatIntelligenceIntent(
        'Check out this article https://techcrunch.com/2026/09/finops-ai for our prep'
      );
      expect(intent.type).toBe('DISTILL_URL');
      if (intent.type === 'DISTILL_URL') {
        expect(intent.url).toBe('https://techcrunch.com/2026/09/finops-ai');
      }
    });

    it('detects research mission commission intent', () => {
      const intent = phemeService.detectChatIntelligenceIntent(
        'Please research FinOps tooling trends for Infrastructure TPM roles'
      );
      expect(intent.type).toBe('COMMISSION_MISSION');
      if (intent.type === 'COMMISSION_MISSION') {
        expect(intent.prompt).toContain('FinOps tooling trends');
      }

      const intent2 = phemeService.detectChatIntelligenceIntent(
        'Investigate Stripe platform team reorganizations'
      );
      expect(intent2.type).toBe('COMMISSION_MISSION');
    });

    it('detects dossier drilldown intent', () => {
      const intent = phemeService.detectChatIntelligenceIntent(
        'Show me the dossier on Kubernetes FinOps'
      );
      expect(intent.type).toBe('DOSSIER_DRILLDOWN');
    });

    it('returns NONE for ordinary conversation', () => {
      const intent = phemeService.detectChatIntelligenceIntent(
        'Good morning, can you review my resume introduction?'
      );
      expect(intent.type).toBe('NONE');
    });
  });

  describe('getAtlasBriefingContext', () => {
    it('returns null when candidate profile is sparse', async () => {
      mockContextSource.hydrate.mockResolvedValue({
        candidateId: 'user-sparse',
        isSparse: true,
        sparseReason: 'No target companies configured.',
        targetCompanies: [],
        curatedTopics: [],
        primaryRole: '',
        seniorityLevel: 'Mid-Senior',
        currentEmployer: null,
      } as CandidateMarketContext);

      const result = await phemeService.getAtlasBriefingContext('user-sparse');
      expect(result).toBeNull();
    });

    it('returns null when no active market signals exist', async () => {
      mockContextSource.hydrate.mockResolvedValue({
        candidateId: 'user-rich',
        isSparse: false,
        targetCompanies: ['Stripe'],
        curatedTopics: ['FinOps'],
        primaryRole: 'TPM',
      } as CandidateMarketContext);

      const mockQuery = {
        where: vi.fn().mockReturnThis(),
        orderBy: vi.fn().mockReturnThis(),
        limit: vi.fn().mockReturnThis(),
        get: vi.fn().mockResolvedValue({
          empty: true,
          docs: [],
        }),
      };

      (adminDb.collection as any).mockReturnValue(mockQuery);

      const result = await phemeService.getAtlasBriefingContext('user-rich');
      expect(result).toBeNull();
    });

    it('returns compiled AtlasMarketContext when active signals exist', async () => {
      mockContextSource.hydrate.mockResolvedValue({
        candidateId: 'user-rich',
        isSparse: false,
        targetCompanies: ['Stripe'],
        curatedTopics: ['FinOps'],
        primaryRole: 'TPM',
      } as CandidateMarketContext);

      const recentDate = new Date(Date.now() - 2 * 24 * 3600 * 1000).toISOString(); // 2 days ago
      const mockSignals = [
        {
          id: 'sig-1',
          statement: 'Stripe expanding platform engineering team in Austin.',
          strategicImplication: 'Highlight multi-region routing experience.',
          targetEntity: 'Stripe',
          retrievedAt: recentDate,
        },
      ];

      const mockQuery = {
        where: vi.fn().mockReturnThis(),
        orderBy: vi.fn().mockReturnThis(),
        limit: vi.fn().mockReturnThis(),
        get: vi.fn().mockResolvedValue({
          empty: false,
          docs: mockSignals.map((s) => ({ data: () => s, id: s.id })),
        }),
      };

      (adminDb.collection as any).mockReturnValue(mockQuery);

      const result = await phemeService.getAtlasBriefingContext('user-rich');
      expect(result).not.toBeNull();
      expect(result?.briefingSummary).toContain('Stripe');
      expect(result?.isStale).toBe(false);
      expect(result?.reportAgeDays).toBeLessThanOrEqual(3);
    });

    it('flags isStale=true when signals are older than 7 days', async () => {
      mockContextSource.hydrate.mockResolvedValue({
        candidateId: 'user-rich',
        isSparse: false,
        targetCompanies: ['Stripe'],
        curatedTopics: ['FinOps'],
        primaryRole: 'TPM',
      } as CandidateMarketContext);

      const oldDate = new Date(Date.now() - 10 * 24 * 3600 * 1000).toISOString(); // 10 days ago
      const mockSignals = [
        {
          id: 'sig-1',
          statement: 'Stripe expanding platform engineering.',
          strategicImplication: 'Highlight experience.',
          targetEntity: 'Stripe',
          retrievedAt: oldDate,
        },
      ];

      const mockQuery = {
        where: vi.fn().mockReturnThis(),
        orderBy: vi.fn().mockReturnThis(),
        limit: vi.fn().mockReturnThis(),
        get: vi.fn().mockResolvedValue({
          empty: false,
          docs: mockSignals.map((s) => ({ data: () => s, id: s.id })),
        }),
      };

      (adminDb.collection as any).mockReturnValue(mockQuery);

      const result = await phemeService.getAtlasBriefingContext('user-rich');
      expect(result?.isStale).toBe(true);
      expect(result?.reportAgeDays).toBeGreaterThanOrEqual(7);
    });

    it('populates activeDossierSnippet when non-stale dossier exists (HIGH-3)', async () => {
      mockContextSource.hydrate.mockResolvedValue({
        candidateId: 'user-rich',
        isSparse: false,
        targetCompanies: ['Stripe'],
        curatedTopics: ['FinOps'],
        primaryRole: 'TPM',
      } as CandidateMarketContext);

      const mockSignals = [
        {
          id: 'sig-1',
          statement: 'Stripe expanding.',
          strategicImplication: 'Highlight scale.',
          targetEntity: 'Stripe',
          retrievedAt: new Date().toISOString(),
        },
      ];

      const mockDossier = {
        topicOrEntity: 'Stripe',
        executiveSummary: 'Major architecture migration towards cell-based services.',
        sections: {
          positioningPlaybook: {
            summary: 'Emphasize cell-based reliability experience in architecture interviews.',
          },
        },
        isStale: false,
        expiresAt: new Date(Date.now() + 14 * 24 * 3600 * 1000).toISOString(),
      };

      (adminDb.collection as any).mockImplementation((path: string) => {
        if (path.includes('market_signals')) {
          return {
            where: vi.fn().mockReturnThis(),
            orderBy: vi.fn().mockReturnThis(),
            limit: vi.fn().mockReturnThis(),
            get: vi.fn().mockResolvedValue({
              empty: false,
              docs: mockSignals.map((s) => ({ data: () => s, id: s.id })),
            }),
          };
        }
        if (path.includes('intelligence_dossiers')) {
          return {
            orderBy: vi.fn().mockReturnThis(),
            limit: vi.fn().mockReturnThis(),
            get: vi.fn().mockResolvedValue({
              empty: false,
              docs: [{ data: () => mockDossier, id: 'dos-1' }],
            }),
          };
        }
        return { get: vi.fn().mockResolvedValue({ empty: true, docs: [] }) };
      });

      const result = await phemeService.getAtlasBriefingContext('user-rich');
      expect(result).not.toBeNull();
      expect(result?.activeDossierSnippet).toBeDefined();
      expect(result?.activeDossierSnippet?.topicOrEntity).toBe('Stripe');
      expect(result?.activeDossierSnippet?.summary).toContain('cell-based');
      expect(result?.activeDossierSnippet?.positioningTip).toContain('architecture interviews');
    });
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

  describe('Lazy / Pluggable Delegates', () => {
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

    it('dispatches distillInChatContent to registered delegate', async () => {
      const mockDelegate = vi.fn().mockResolvedValue({
        takeaways: [
          { insight: 'Key finding', tacticalApplication: 'Resume edit' },
          { insight: 'Second finding', tacticalApplication: 'Interview prep' },
        ],
        summaryMessage: 'Distilled 2 takeaways',
      });

      phemeService.setDistillationServiceDelegate(mockDelegate);

      const res = await phemeService.distillInChatContent('user-1', {
        url: 'https://example.com/blog',
      });
      expect(mockDelegate).toHaveBeenCalledWith('user-1', {
        url: 'https://example.com/blog',
      });
      expect(res.takeaways).toHaveLength(2);
    });

    it('falls back gracefully if delegates not yet registered and satisfies min(2) schema (M2)', async () => {
      const missionRes = await phemeService.commissionMission('user-1', 'Investigate FinOps');
      expect(missionRes.missionId).toBeDefined();
      expect(missionRes.acknowledgedMessage).toContain('queued');

      const distillRes = await phemeService.distillInChatContent('user-1', {
        url: 'https://example.com',
      });
      expect(distillRes.summaryMessage).toBeDefined();
      expect(distillRes.takeaways.length).toBeGreaterThanOrEqual(2);
    }, 15000);
  });

  describe('calculateCurationTelemetry (T043 / SC-007)', () => {
    it('aggregates rolling 4-week signals, computes precision ratio, and saves to Firestore', async () => {
      const now = new Date('2026-09-04T12:00:00.000Z');
      const mockSignals = [
        {
          id: 'sig-1',
          status: 'active',
          retrievedAt: new Date('2026-09-01T10:00:00.000Z').toISOString(),
          provenance: { evaluatedCount: 10, passedGateCount: 2 },
        },
        {
          id: 'sig-2',
          status: 'saved_to_prep',
          retrievedAt: new Date('2026-08-25T10:00:00.000Z').toISOString(),
          provenance: { evaluatedCount: 8, passedGateCount: 1 },
        },
        {
          id: 'sig-3',
          status: 'dismissed',
          dismissalReason: 'irrelevant',
          retrievedAt: new Date('2026-08-20T10:00:00.000Z').toISOString(),
          provenance: { evaluatedCount: 6, passedGateCount: 1 },
        },
        {
          id: 'sig-4-outside-window',
          status: 'dismissed',
          dismissalReason: 'outdated',
          retrievedAt: new Date('2026-07-01T10:00:00.000Z').toISOString(),
          provenance: { evaluatedCount: 5, passedGateCount: 1 },
        },
      ];

      (adminDb.collection as any).mockReturnValue({
        get: vi.fn().mockResolvedValue({
          docs: mockSignals.map((s) => ({
            data: () => s,
          })),
        }),
      });

      const mockSet = vi.fn().mockResolvedValue(undefined);
      (adminDb.doc as any).mockReturnValue({
        set: mockSet,
      });

      const telemetry = await phemeService.calculateCurationTelemetry('user-1', now);

      expect(telemetry.candidateId).toBe('user-1');
      expect(telemetry.totalSurfaced).toBe(3); // 3 within 28 days, 1 outside
      expect(telemetry.totalRetained).toBe(1);
      expect(telemetry.totalSavedToPrep).toBe(1);
      expect(telemetry.totalDismissed).toBe(1);
      expect(telemetry.dismissalReasons).toEqual({ irrelevant: 1 });
      expect(telemetry.precisionRatio).toBe(0.6667);
      expect(mockSet).toHaveBeenCalledWith(telemetry);
    });
  });
});
