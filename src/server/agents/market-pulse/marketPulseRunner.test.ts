import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  runMarketPulseSweep,
  AGENT_ID,
  AGENT_VERSION,
  deduplicateSignals,
  detectContradictoryClaims,
} from './marketPulseRunner';
import type { CandidateMarketContext, MarketSignal } from './types';

// Mock dependencies
vi.mock('../../api/lib/firestore-admin', () => {
  return {
    adminDb: {
      doc: vi.fn(),
      collection: vi.fn(),
      runTransaction: vi.fn(),
    },
  };
});

vi.mock('../_agent-kit/leaseLock', () => {
  return {
    acquireLeaseLock: vi.fn(),
    releaseLeaseLock: vi.fn(),
  };
});

vi.mock('../_agent-kit/executionRecordWriter', () => {
  return {
    recordExecutionAttempt: vi.fn().mockResolvedValue({}),
    getTodayDateStringUTC: vi.fn().mockReturnValue('2026-09-04'),
  };
});

vi.mock('./contextSource', () => {
  return {
    PhemeContextSource: vi.fn(),
  };
});

vi.mock('../../lib/llm', () => {
  return {
    callLLMWithResponse: vi.fn().mockResolvedValue({
      text: JSON.stringify({
        passed: true,
        statement: 'Stripe growing platform engineering.',
        strategicImplication: 'Highlight distributed scale.',
        sourceTier: 'primary',
        confidence: 'high',
      }),
    }),
  };
});

vi.mock('../../lib/search', () => {
  return {
    searchWithExa: vi.fn(),
    searchWithGoogleGrounding: vi.fn(),
    assertNoPII: vi.fn(),
    ProviderCircuitBreaker: vi.fn().mockImplementation(() => ({
      recordSuccess: vi.fn(),
      recordFailure: vi.fn(),
      isOpen: vi.fn().mockReturnValue(false),
    })),
  };
});

import { adminDb } from '../../api/lib/firestore-admin';
import { acquireLeaseLock, releaseLeaseLock } from '../_agent-kit/leaseLock';
import { recordExecutionAttempt } from '../_agent-kit/executionRecordWriter';
import { PhemeContextSource } from './contextSource';
import { searchWithExa, assertNoPII } from '../../lib/search';

describe('MarketPulseRunner (T013 & T015 / T016)', () => {
  let mockContextSourceInstance: any;

  beforeEach(() => {
    vi.clearAllMocks();

    mockContextSourceInstance = {
      hydrate: vi.fn().mockResolvedValue({
        candidateId: 'user-cand-1',
        targetCompanies: ['Stripe', 'Netflix'],
        curatedTopics: ['FinOps', 'Kubernetes'],
        primaryRole: 'Staff Infrastructure Engineer',
        seniorityLevel: 'Staff',
        currentEmployer: 'Uber',
        isSparse: false,
        sparseReason: null,
      } as CandidateMarketContext),
    };

    (PhemeContextSource as any).mockImplementation(function (this: any) {
      return mockContextSourceInstance;
    });
    (acquireLeaseLock as any).mockResolvedValue({ acquired: true, lockId: 'lock-123' });
    (releaseLeaseLock as any).mockResolvedValue(true);
    (assertNoPII as any).mockReturnValue({ passed: true, violations: [] });

    // Mock firestore collections
    const mockSignalsCollection = {
      where: vi.fn().mockReturnThis(),
      get: vi.fn().mockResolvedValue({ empty: true, docs: [] }),
      doc: vi.fn().mockReturnValue({
        set: vi.fn().mockResolvedValue(undefined),
      }),
    };

    const mockTelemetryDoc = {
      set: vi.fn().mockResolvedValue(undefined),
      get: vi.fn().mockResolvedValue({ exists: false }),
    };

    (adminDb.collection as any).mockImplementation((path: string) => {
      if (path.includes('market_signals')) {
        return mockSignalsCollection;
      }
      return {
        doc: vi.fn().mockReturnValue(mockTelemetryDoc),
        get: vi.fn().mockResolvedValue({ empty: true, docs: [] }),
      };
    });

    (adminDb.doc as any).mockImplementation((path: string) => {
      if (path.includes('market_telemetry')) {
        return mockTelemetryDoc;
      }
      return {
        set: vi.fn().mockResolvedValue(undefined),
        get: vi.fn().mockResolvedValue({ exists: false }),
      };
    });
  });

  it('exports agent constants AGENT_ID and AGENT_VERSION', () => {
    expect(AGENT_ID).toBe('market-pulse');
    expect(AGENT_VERSION).toBe('1.0.0');
  });

  it('halts immediately without querying when candidate profile is sparse (FR-015)', async () => {
    mockContextSourceInstance.hydrate.mockResolvedValueOnce({
      candidateId: 'user-sparse',
      targetCompanies: [],
      curatedTopics: [],
      primaryRole: '',
      seniorityLevel: 'Mid-Senior',
      currentEmployer: null,
      isSparse: true,
      sparseReason: 'No target companies configured in search brief.',
    } as CandidateMarketContext);

    const result = await runMarketPulseSweep('user-sparse', { cadence: 'weekly' });

    expect(result.status).toBe('HALTED_SPARSE');
    expect(result.reason).toContain('target companies');
    expect(result.evaluatedCount).toBe(0);
    expect(result.passedGateCount).toBe(0);
    expect(searchWithExa).not.toHaveBeenCalled();
    expect(acquireLeaseLock).not.toHaveBeenCalled();
  });

  it('halts when lease lock cannot be acquired', async () => {
    (acquireLeaseLock as any).mockResolvedValueOnce({ acquired: false, reason: 'ACTIVE_LOCK_HELD' });

    const result = await runMarketPulseSweep('user-cand-1', { cadence: 'weekly' });

    expect(result.status).toBe('LOCKED');
    expect(searchWithExa).not.toHaveBeenCalled();
  });

  it('executes search queries with PII exclusion checks and releases lease lock', async () => {
    (searchWithExa as any).mockResolvedValueOnce([
      {
        id: 'res-1',
        title: 'Stripe Engineering: Multi-region Platform Scaling',
        url: 'https://stripe.com/blog/multi-region-scaling',
        text: 'Stripe is actively growing its infrastructure platform team with focus on multi-region reliability and Karpenter consolidation.',
        publishedDate: new Date().toISOString(),
      },
    ]);

    const result = await runMarketPulseSweep('user-cand-1', { cadence: 'weekly' });

    expect(acquireLeaseLock).toHaveBeenCalledWith('user-cand-1', AGENT_ID);
    expect(assertNoPII).toHaveBeenCalled();
    expect(releaseLeaseLock).toHaveBeenCalledWith('user-cand-1', 'lock-123');
    expect(recordExecutionAttempt).toHaveBeenCalled();
    expect(result.status).toBe('SUCCESS');
    expect(result.evaluatedCount).toBeGreaterThanOrEqual(1);
  });

  const makeSignal = (
    partial: Partial<MarketSignal> & { id: string; targetEntity: string; statement: string; sourceUrl: string },
  ): MarketSignal => ({
    candidateId: 'test-cand-123',
    entityType: 'company',
    strategicImplication: 'Strategic impact',
    sourceTitle: 'Source Title',
    sourceTier: 'primary',
    confidence: 'high',
    retrievedAt: new Date().toISOString(),
    provenance: { evaluatedCount: 1, passedGateCount: 1 },
    status: 'active',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    ...partial,
  });

  describe('deduplicateSignals (T016)', () => {
    it('filters out signals with URLs seen in previous active, dismissed, or saved signals', () => {
      const existingSignals: MarketSignal[] = [
        makeSignal({
          id: 'sig-old-1',
          targetEntity: 'Stripe',
          statement: 'Old statement',
          strategicImplication: 'Highlight experience',
          sourceUrl: 'https://stripe.com/blog/existing-article',
          sourceTitle: 'Existing Blog',
          sourceTier: 'primary',
          confidence: 'high',
          retrievedAt: new Date(Date.now() - 5 * 24 * 3600 * 1000).toISOString(),
          status: 'active',
        }),
      ];

      const newCandidates: MarketSignal[] = [
        makeSignal({
          id: 'sig-new-dup',
          targetEntity: 'Stripe',
          statement: 'New statement but duplicate URL',
          strategicImplication: 'Highlight experience',
          sourceUrl: 'https://stripe.com/blog/existing-article',
          sourceTitle: 'Existing Blog',
          sourceTier: 'primary',
          confidence: 'high',
          status: 'active',
        }),
        makeSignal({
          id: 'sig-new-unique',
          targetEntity: 'Stripe',
          statement: 'Brand new development',
          strategicImplication: 'New strategy',
          sourceUrl: 'https://stripe.com/blog/new-article',
          sourceTitle: 'New Blog',
          sourceTier: 'primary',
          confidence: 'high',
          status: 'active',
        }),
      ];

      const deduplicated = deduplicateSignals(newCandidates, existingSignals);
      expect(deduplicated).toHaveLength(1);
      expect(deduplicated[0].id).toBe('sig-new-unique');
    });

    it('filters out signals with identical normalized statements', () => {
      const existingSignals: MarketSignal[] = [
        makeSignal({
          id: 'sig-old-stmt',
          targetEntity: 'Netflix',
          statement: 'Netflix consolidating data infrastructure on Iceberg.',
          strategicImplication: 'Highlight Iceberg experience.',
          sourceUrl: 'https://netflixtechblog.com/iceberg-1',
          sourceTitle: 'Netflix Blog',
          sourceTier: 'primary',
          confidence: 'high',
          status: 'dismissed',
        }),
      ];

      const newCandidates: MarketSignal[] = [
        makeSignal({
          id: 'sig-new-stmt-dup',
          targetEntity: 'Netflix',
          statement: 'netflix consolidating data infrastructure on iceberg',
          strategicImplication: 'Prep talking points',
          sourceUrl: 'https://news.ycombinator.com/item?id=123',
          sourceTitle: 'Hacker News',
          sourceTier: 'community',
          confidence: 'unverified',
          status: 'active',
        }),
      ];

      const deduplicated = deduplicateSignals(newCandidates, existingSignals);
      expect(deduplicated).toHaveLength(0);
    });
  });

  describe('detectContradictoryClaims (T016)', () => {
    it('caps confidence to medium or unverified when conflicting claims are detected', () => {
      const signals: MarketSignal[] = [
        makeSignal({
          id: 'sig-1',
          targetEntity: 'Stripe',
          statement: 'Stripe announces massive 15% team expansion in Seattle.',
          strategicImplication: 'Target new open headcount.',
          sourceUrl: 'https://source1.com',
          sourceTitle: 'Tech Source 1',
          sourceTier: 'industry_press',
          confidence: 'high',
          status: 'active',
        }),
        makeSignal({
          id: 'sig-2',
          targetEntity: 'Stripe',
          statement: 'Stripe initiates restructuring with layoffs affecting engineering staff.',
          strategicImplication: 'Expect slower hiring velocity in impacted teams.',
          sourceUrl: 'https://source2.com',
          sourceTitle: 'Tech Source 2',
          sourceTier: 'industry_press',
          confidence: 'high',
          status: 'active',
        }),
      ];

      const adjusted = detectContradictoryClaims(signals);
      expect(adjusted[0].confidence).toBe('medium');
      expect(adjusted[1].confidence).toBe('medium');
      expect(adjusted[0].statement).toContain('Tension/Contradiction');
    });
  });
});
