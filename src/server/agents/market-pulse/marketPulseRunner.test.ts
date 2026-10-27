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
    withLlmSession: (_id: string, fn: () => Promise<any>) => fn(),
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

vi.mock('../../lib/search', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../lib/search')>();
  return {
    ...actual,
    searchWithExa: vi.fn(),
    searchWithGoogleGrounding: vi.fn(),
    assertNoPII: vi.fn().mockReturnValue({ passed: true, violations: [] }),
  };
});

import { adminDb } from '../../api/lib/firestore-admin';
import { acquireLeaseLock, releaseLeaseLock } from '../_agent-kit/leaseLock';
import { recordExecutionAttempt } from '../_agent-kit/executionRecordWriter';
import { PhemeContextSource } from './contextSource';
import { searchWithExa, searchWithGoogleGrounding, assertNoPII, ProviderCircuitBreaker } from '../../lib/search';
import { callLLMWithResponse } from '../../lib/llm';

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

describe('MarketPulseRunner (T013 & T015 / T016)', () => {
  let mockContextSourceInstance: any;
  let mockSignalsDocSet: any;
  let mockTelemetryDocSet: any;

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
    (searchWithExa as any).mockReset();
    (searchWithExa as any).mockResolvedValue([]);
    (searchWithGoogleGrounding as any).mockReset();
    (searchWithGoogleGrounding as any).mockResolvedValue({ chunks: [], text: '' });

    mockSignalsDocSet = vi.fn().mockResolvedValue(undefined);
    mockTelemetryDocSet = vi.fn().mockResolvedValue(undefined);

    // Mock firestore collections
    const mockSignalsCollection = {
      where: vi.fn().mockReturnThis(),
      get: vi.fn().mockResolvedValue({ empty: true, docs: [] }),
      doc: vi.fn().mockReturnValue({
        set: mockSignalsDocSet,
      }),
    };

    const mockTelemetryDoc = {
      set: mockTelemetryDocSet,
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

  it('discards signal and does not persist to Firestore when relevance gate fails (TRA-HIGH-2 / T024D)', async () => {
    (searchWithExa as any).mockResolvedValueOnce([
      {
        id: 'res-noise-1',
        title: 'Random irrelevant headline',
        url: 'https://example.com/noise',
        text: 'Some random marketing press release completely unrelated to engineering.',
        publishedDate: new Date().toISOString(),
      },
    ]);

    (callLLMWithResponse as any).mockResolvedValueOnce({
      text: JSON.stringify({
        passed: false,
        reason: 'Irrelevant to candidate infrastructure background.',
      }),
    });

    const result = await runMarketPulseSweep('user-cand-1', { cadence: 'weekly' });

    expect(result.status).toBe('SUCCESS');
    expect(result.evaluatedCount).toBeGreaterThanOrEqual(1);
    expect(result.passedGateCount).toBe(0);
    expect(result.persistedCount).toBe(0);
    expect(result.signals).toHaveLength(0);
    expect(mockSignalsDocSet).not.toHaveBeenCalled();
  });

  it('fails over to Google Grounding and records failure when Exa search fails (TRA-HIGH-4 / T024D)', async () => {
    (searchWithExa as any).mockRejectedValueOnce(new Error('Exa 500 error'));
    (searchWithGoogleGrounding as any).mockResolvedValueOnce({
      text: 'Stripe expands globally',
      chunks: [
        {
          web: {
            title: 'Stripe Global Infrastructure Scaling',
            uri: 'https://stripe.com/news/infra-2026',
          },
        },
      ],
    });

    const result = await runMarketPulseSweep('user-cand-1', { cadence: 'weekly' });

    expect(searchWithExa).toHaveBeenCalled();
    expect(searchWithGoogleGrounding).toHaveBeenCalled();
    expect(result.status).toBe('SUCCESS');
  });

  it('clamps signal confidence to unverified for community tier sources (FR-003 / T024D)', async () => {
    (searchWithExa as any).mockResolvedValueOnce([
      {
        id: 'res-comm-1',
        title: 'Discussion on Stripe Infra',
        url: 'https://news.ycombinator.com/item?id=999999',
        text: 'Engineers discussing Stripe internal stack migration to Karpenter.',
        publishedDate: new Date().toISOString(),
      },
    ]);

    (callLLMWithResponse as any).mockResolvedValueOnce({
      text: JSON.stringify({
        passed: true,
        statement: 'Stripe engineers migrate stack to Karpenter.',
        strategicImplication: 'Highlight Karpenter experience.',
        sourceTier: 'community',
        confidence: 'high',
      }),
    });

    const result = await runMarketPulseSweep('user-cand-1', { cadence: 'weekly' });

    expect(result.status).toBe('SUCCESS');
    expect(result.signals.length).toBeGreaterThan(0);
    expect(result.signals[0].confidence).toBe('unverified');
    expect(result.signals[0].sourceTier).toBe('community');
  });

  it('halts cleanly without querying when monthly sweep has empty curated topics (FR-001 / T024D)', async () => {
    mockContextSourceInstance.hydrate.mockResolvedValueOnce({
      candidateId: 'user-cand-no-topics',
      targetCompanies: ['Stripe'],
      curatedTopics: [],
      primaryRole: 'Staff Engineer',
      seniorityLevel: 'Staff',
      currentEmployer: null,
      isSparse: false,
      sparseReason: null,
    } as CandidateMarketContext);

    const result = await runMarketPulseSweep('user-cand-no-topics', { cadence: 'monthly' });

    expect(result.status).toBe('HALTED_SPARSE');
    expect(result.reason).toContain('curated topics');
    expect(searchWithExa).not.toHaveBeenCalled();
  });

  it('restricts queries strictly to curated topics during monthly cadence (FR-001 / T024D)', async () => {
    (searchWithExa as any).mockResolvedValue([
      {
        id: 'res-topic-1',
        title: 'FinOps in 2026',
        url: 'https://finops.org/trends-2026',
        text: 'FinOps practices becoming standard across cloud engineering.',
        publishedDate: new Date().toISOString(),
      },
    ]);

    const result = await runMarketPulseSweep('user-cand-1', { cadence: 'monthly' });

    expect(result.status).toBe('SUCCESS');
    expect(searchWithExa).toHaveBeenCalled();
    const calledQueries = (searchWithExa as any).mock.calls.map((c: any) => c[0]);
    expect(calledQueries.some((q: string) => q.includes('FinOps') || q.includes('Kubernetes'))).toBe(true);
    expect(calledQueries.every((q: string) => !q.includes('Stripe') && !q.includes('Netflix'))).toBe(true);
  });

  it('persists evaluatedCount, passedGateCount, and lastSweepDate to market_telemetry/curation write path (T024B / CR-HIGH-3)', async () => {
    (searchWithExa as any).mockResolvedValueOnce([
      {
        id: 'res-1',
        title: 'Stripe Engineering Blog',
        url: 'https://stripe.com/blog/multi-region',
        text: 'Stripe infrastructure update.',
        publishedDate: new Date().toISOString(),
      },
    ]);

    const result = await runMarketPulseSweep('user-cand-1', { cadence: 'weekly' });

    expect(result.status).toBe('SUCCESS');
    expect(mockTelemetryDocSet).toHaveBeenCalledWith(
      expect.objectContaining({
        candidateId: 'user-cand-1',
        evaluatedCount: expect.any(Number),
        passedGateCount: expect.any(Number),
        lastSweepDate: expect.any(String),
        rollingWindowStartDate: expect.any(String),
        updatedAt: expect.any(String),
      }),
      { merge: true },
    );
  });

  it('persists zero new signals when candidate briefing card already has MAX_ACTIVE_SIGNALS (5) (T024D / CR-MED-4)', async () => {
    const activeExisting = Array.from({ length: 5 }, (_, i) =>
      makeSignal({
        id: `sig-active-${i + 1}`,
        targetEntity: 'Stripe',
        statement: `Active signal ${i + 1}`,
        sourceUrl: `https://stripe.com/blog/old-${i + 1}`,
      }),
    );

    (adminDb.collection as any).mockImplementation((path: string) => {
      if (path.includes('market_signals')) {
        return {
          where: vi.fn().mockReturnThis(),
          get: vi.fn().mockResolvedValue({
            empty: false,
            docs: activeExisting.map((s) => ({ id: s.id, data: () => s })),
          }),
          doc: vi.fn().mockReturnValue({ set: mockSignalsDocSet }),
        };
      }
      return {
        doc: vi.fn().mockReturnValue({ set: mockTelemetryDocSet, get: vi.fn().mockResolvedValue({ exists: false }) }),
        get: vi.fn().mockResolvedValue({ empty: true, docs: [] }),
      };
    });

    (searchWithExa as any).mockResolvedValueOnce([
      {
        id: 'res-new-extra',
        title: 'Stripe New Platform Post',
        url: 'https://stripe.com/blog/brand-new-platform',
        text: 'Relevant post.',
        publishedDate: new Date().toISOString(),
      },
    ]);

    const result = await runMarketPulseSweep('user-cand-1', { cadence: 'weekly' });

    expect(result.status).toBe('SUCCESS');
    expect(result.persistedCount).toBe(0);
    expect(result.signals).toHaveLength(0);
    expect(mockSignalsDocSet).not.toHaveBeenCalled();
  });

  it('skips Exa and routes directly to Google Grounding when circuit breaker is already tripped/open (T024E)', async () => {
    const breaker = new ProviderCircuitBreaker(1);
    breaker.recordFailure('exa', 429); // trip breaker instantly on 429

    (searchWithGoogleGrounding as any).mockResolvedValueOnce({
      text: 'Stripe expands globally',
      chunks: [
        {
          web: {
            title: 'Stripe Global Infrastructure Scaling',
            uri: 'https://stripe.com/news/infra-2026',
          },
        },
      ],
    });

    const result = await runMarketPulseSweep('user-cand-1', { cadence: 'weekly', circuitBreaker: breaker });

    expect(searchWithExa).not.toHaveBeenCalled();
    expect(searchWithGoogleGrounding).toHaveBeenCalled();
    expect(result.status).toBe('SUCCESS');
  });

  it('overrides LLM misclassification and clamps community tier sources to unverified (MEDIUM-1 / FR-003)', async () => {
    mockContextSourceInstance.hydrate.mockResolvedValueOnce({
      candidateId: 'user-cand-1',
      targetCompanies: ['Uber'],
      curatedTopics: [],
      primaryRole: 'Staff Infrastructure Engineer',
      seniorityLevel: 'Staff',
      currentEmployer: null,
      isSparse: false,
      sparseReason: null,
    } as CandidateMarketContext);

    (searchWithExa as any).mockResolvedValueOnce([
      {
        id: 'res-misclassified-1',
        title: 'LinkedIn post on Uber infra',
        url: 'https://www.linkedin.com/posts/uber-infra-scaling-12345',
        text: 'Discussion on Uber architecture.',
        publishedDate: new Date().toISOString(),
      },
    ]);

    (callLLMWithResponse as any).mockResolvedValueOnce({
      text: JSON.stringify({
        passed: true,
        statement: 'Uber infra scaling discussion.',
        strategicImplication: 'Highlight scale.',
        sourceTier: 'primary', // LLM mistakenly returns primary!
        confidence: 'high',     // LLM mistakenly returns high!
      }),
    });

    const result = await runMarketPulseSweep('user-cand-1', { cadence: 'weekly' });

    expect(result.status).toBe('SUCCESS');
    expect(result.signals).toHaveLength(1);
    expect(result.signals[0].sourceTier).toBe('community');
    expect(result.signals[0].confidence).toBe('unverified');
  });

  it('clamps searchWithExa numResults to 2 per target entity (T024H)', async () => {
    (searchWithExa as any).mockResolvedValueOnce([
      {
        id: 'res-clamp-1',
        title: 'Stripe Post 1',
        url: 'https://stripe.com/blog/p1',
        text: 'Infra update',
      },
    ]);

    await runMarketPulseSweep('user-cand-1', { cadence: 'weekly' });

    expect(searchWithExa).toHaveBeenCalledWith(
      expect.any(String),
      expect.objectContaining({
        numResults: 2,
        daysBack: 30,
      }),
    );
  });

  it('skips LLM relevance gate evaluation for URLs already in existingSignals (pre-gate dedupe / T024H)', async () => {
    const existingDismissed = makeSignal({
      id: 'sig-dismissed-1',
      targetEntity: 'Stripe',
      statement: 'Old dismissed statement',
      sourceUrl: 'https://stripe.com/blog/already-dismissed',
      status: 'dismissed',
    });

    (adminDb.collection as any).mockImplementation((path: string) => {
      if (path.includes('market_signals')) {
        return {
          get: vi.fn().mockResolvedValue({
            empty: false,
            docs: [{ id: existingDismissed.id, data: () => existingDismissed }],
          }),
          doc: vi.fn().mockReturnValue({ set: mockSignalsDocSet }),
        };
      }
      return {
        get: vi.fn().mockResolvedValue({ empty: true, docs: [] }),
      };
    });

    (searchWithExa as any).mockResolvedValueOnce([
      {
        id: 'res-already-seen',
        title: 'Already seen URL',
        url: 'https://stripe.com/blog/already-dismissed',
        text: 'This should never be evaluated by the LLM',
      },
    ]);

    const result = await runMarketPulseSweep('user-cand-1', { cadence: 'weekly' });

    expect(result.status).toBe('SUCCESS');
    expect(result.evaluatedCount).toBe(0);
    expect(callLLMWithResponse).not.toHaveBeenCalled();
  });

  it('breaks sweep loop early when MAX_ACTIVE_SIGNALS (5) are collected (T024H)', async () => {
    // Return 6 fresh results across searches
    (searchWithExa as any)
      .mockResolvedValueOnce([
        { id: 'r1', title: 'P1', url: 'https://comp.com/1', text: 'T1' },
        { id: 'r2', title: 'P2', url: 'https://comp.com/2', text: 'T2' },
      ])
      .mockResolvedValueOnce([
        { id: 'r3', title: 'P3', url: 'https://comp.com/3', text: 'T3' },
        { id: 'r4', title: 'P4', url: 'https://comp.com/4', text: 'T4' },
      ])
      .mockResolvedValueOnce([
        { id: 'r5', title: 'P5', url: 'https://comp.com/5', text: 'T5' },
        { id: 'r6', title: 'P6', url: 'https://comp.com/6', text: 'T6' },
      ]);

    const result = await runMarketPulseSweep('user-cand-1', { cadence: 'weekly' });

    expect(result.status).toBe('SUCCESS');
    expect(result.passedGateCount).toBeLessThanOrEqual(5);
    expect(result.signals.length).toBeLessThanOrEqual(5);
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

    it('permanently deduplicates dismissed or saved signals even beyond 60 days (TRA-HIGH-1 / T024D)', () => {
      const ninetyDaysAgo = new Date(Date.now() - 90 * 24 * 3600 * 1000).toISOString();
      const existingSignals: MarketSignal[] = [
        makeSignal({
          id: 'sig-dismissed-old',
          targetEntity: 'Stripe',
          statement: 'Old dismissed signal',
          strategicImplication: 'None',
          sourceUrl: 'https://stripe.com/blog/archived-post',
          sourceTitle: 'Archived Post',
          sourceTier: 'primary',
          confidence: 'high',
          retrievedAt: ninetyDaysAgo,
          status: 'dismissed',
        }),
        makeSignal({
          id: 'sig-saved-old',
          targetEntity: 'Netflix',
          statement: 'Old saved signal',
          strategicImplication: 'None',
          sourceUrl: 'https://netflix.com/blog/saved-post',
          sourceTitle: 'Saved Post',
          sourceTier: 'primary',
          confidence: 'high',
          retrievedAt: ninetyDaysAgo,
          status: 'saved_to_prep',
        }),
        makeSignal({
          id: 'sig-active-old',
          targetEntity: 'Uber',
          statement: 'Old active signal beyond 60 days',
          strategicImplication: 'None',
          sourceUrl: 'https://uber.com/blog/expired-post',
          sourceTitle: 'Expired Post',
          sourceTier: 'primary',
          confidence: 'high',
          retrievedAt: ninetyDaysAgo,
          status: 'active',
        }),
      ];

      const newCandidates: MarketSignal[] = [
        makeSignal({
          id: 'sig-new-dup-dismissed',
          targetEntity: 'Stripe',
          statement: 'Matches old dismissed',
          strategicImplication: 'None',
          sourceUrl: 'https://stripe.com/blog/archived-post',
          sourceTitle: 'Archived Post',
          sourceTier: 'primary',
          confidence: 'high',
          status: 'active',
        }),
        makeSignal({
          id: 'sig-new-dup-saved',
          targetEntity: 'Netflix',
          statement: 'Matches old saved',
          strategicImplication: 'None',
          sourceUrl: 'https://netflix.com/blog/saved-post',
          sourceTitle: 'Saved Post',
          sourceTier: 'primary',
          confidence: 'high',
          status: 'active',
        }),
        makeSignal({
          id: 'sig-new-from-expired-active',
          targetEntity: 'Uber',
          statement: 'Matches expired active url',
          strategicImplication: 'None',
          sourceUrl: 'https://uber.com/blog/expired-post',
          sourceTitle: 'Expired Post',
          sourceTier: 'primary',
          confidence: 'high',
          status: 'active',
        }),
      ];

      const deduplicated = deduplicateSignals(newCandidates, existingSignals);
      // Dismissed and saved are permanently deduplicated, but expired active is not
      expect(deduplicated).toHaveLength(1);
      expect(deduplicated[0].id).toBe('sig-new-from-expired-active');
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
