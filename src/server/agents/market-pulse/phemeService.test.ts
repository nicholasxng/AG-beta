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

import { adminDb } from '../../api/lib/firestore-admin';

describe('PhemeService Facade (T011 & T012)', () => {
  let phemeService: PhemeService;
  let mockContextSource: any;

  beforeEach(() => {
    vi.clearAllMocks();
    mockContextSource = {
      hydrate: vi.fn(),
    };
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
        takeaways: [{ insight: 'Key finding', tacticalApplication: 'Resume edit' }],
        summaryMessage: 'Distilled 1 takeaway',
      });

      phemeService.setDistillationServiceDelegate(mockDelegate);

      const res = await phemeService.distillInChatContent('user-1', {
        url: 'https://example.com/blog',
      });
      expect(mockDelegate).toHaveBeenCalledWith('user-1', {
        url: 'https://example.com/blog',
      });
      expect(res.takeaways).toHaveLength(1);
    });

    it('falls back gracefully if delegates not yet registered', async () => {
      const missionRes = await phemeService.commissionMission('user-1', 'Investigate FinOps');
      expect(missionRes.missionId).toBeDefined();
      expect(missionRes.acknowledgedMessage).toContain('queued');

      const distillRes = await phemeService.distillInChatContent('user-1', {
        url: 'https://example.com',
      });
      expect(distillRes.summaryMessage).toBeDefined();
    });
  });
});
