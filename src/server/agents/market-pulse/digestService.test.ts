import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { adminDb } from '../../api/lib/firestore-admin';
import { acquireLeaseLock, releaseLeaseLock } from '../_agent-kit/leaseLock';
import {
  clampLocalDateToUtcWindow,
  getOrCreateDailyDigest,
  refreshDailyDigestForCandidate,
  resetDigestCircuitBreakerForTests,
  DigestUpstreamUnavailableError,
} from './digestService';
import type { DailyDigestEdition } from './types';

const {
  mockSearchWithExa,
  mockInterpretDigestBrief,
  mockCurateDigestArticles,
  mockHydrateProfile,
} = vi.hoisted(() => ({
  mockSearchWithExa: vi.fn(),
  mockInterpretDigestBrief: vi.fn(),
  mockCurateDigestArticles: vi.fn(),
  mockHydrateProfile: vi.fn(),
}));

vi.mock('../../lib/search', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../lib/search')>();
  return {
    ...actual,
    searchWithExa: mockSearchWithExa,
  };
});

vi.mock('./contextSource', () => ({
  PhemeContextSource: class {
    hydrate = mockHydrateProfile;
  },
}));

vi.mock('./digestBrief', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./digestBrief')>();
  return {
    ...actual,
    interpretDigestBrief: mockInterpretDigestBrief,
    curateDigestArticles: mockCurateDigestArticles,
  };
});

const sampleBrief = {
  focusSummary: 'Tracking Senior Infrastructure TPM roles in AI labs and adjacent GPU FinOps.',
  profession: 'Senior Infrastructure TPM',
  industry: 'AI Platform Infrastructure',
  company: ['Anthropic', 'Databricks'],
  geography: 'San Francisco',
  directAngle: 'AI lab infrastructure program management',
  adjacentAngle: 'GPU cluster FinOps governance',
  scope: 'macro' as const,
  alternateReadings: [],
};

async function clearCandidateDigests(candidateId: string) {
  const digestsCol = adminDb.collection(`user_profiles/${candidateId}/daily_digests`);
  const snap = await digestsCol.get();
  for (const doc of snap.docs) {
    await doc.ref.delete();
  }
  await adminDb.doc(`user_profiles/${candidateId}/runs/lock_daily_digest`).delete();
  await adminDb.doc(`user_profiles/${candidateId}/runs/lock`).delete();
}

describe('digestService — US1 & US2 Integration & Concurrency (T010, T021)', () => {
  const candidateId = 'cand-digest-svc-1';

  beforeEach(async () => {
    vi.clearAllMocks();
    resetDigestCircuitBreakerForTests();
    await clearCandidateDigests(candidateId);

    mockHydrateProfile.mockResolvedValue({
      candidateId,
      candidateName: 'Jordan Lee',
      primaryRole: 'Senior Infrastructure TPM',
      seniorityLevel: 'Senior',
      targetCompanies: ['Anthropic'],
      curatedTopics: ['AI Infrastructure'],
      currentEmployer: 'LegacyCorp',
      isSparse: false,
      sparseReason: null,
    });

    mockInterpretDigestBrief.mockResolvedValue({
      kind: 'brief',
      brief: sampleBrief,
    });

    mockSearchWithExa.mockImplementation(async (query: string) => [
      {
        id: `exa-1-${query.slice(0, 6)}`,
        url: 'https://arstechnica.com/ai/cluster-tpm-2026',
        title: 'AI Labs Expand Infrastructure TPM Teams in 2026',
        text: 'Fast-growing AI labs are hiring senior infrastructure technical program managers to coordinate massive GPU buildouts.',
        publishedDate: new Date().toISOString(),
      },
      {
        id: `exa-2-${query.slice(0, 6)}`,
        url: 'https://theinformation.com/articles/gpu-finops-2026',
        title: 'GPU FinOps Governance Becomes Boardroom Priority',
        text: 'Cloud infrastructure leaders are adopting unit-cost telemetry to govern multi-cloud AI training and inference spend.',
        publishedDate: new Date().toISOString(),
      },
    ]);

    mockCurateDigestArticles.mockImplementation(async ({ editionId, surfacedAt, sources }) => {
      const allItems = sources.map((src: any, idx: number) => ({
        id: `art-${editionId.slice(-6)}-0000000${idx + 1}`,
        editionId,
        headline: src.title,
        url: src.url,
        canonicalUrl: src.canonicalUrl,
        source: src.source,
        publishedDate: src.publishedDate,
        excerpt: src.excerpt,
        whyPicked: `Picked for your Senior Infrastructure TPM focus (${idx + 1}).`,
        surfacedAt,
      }));
      return {
        articles: allItems.slice(0, 1),
        overflowArticles: allItems.slice(1, 2),
      };
    });
  });

  afterEach(async () => {
    await clearCandidateDigests(candidateId);
  });

  it('clamps localDate to within ±1 day of server UTC date (T010)', () => {
    const serverNow = new Date('2026-11-01T14:00:00.000Z');
    expect(clampLocalDateToUtcWindow('2026-11-01', serverNow)).toBe('2026-11-01');
    expect(clampLocalDateToUtcWindow('2026-11-02', serverNow)).toBe('2026-11-02');
    expect(clampLocalDateToUtcWindow('2026-10-31', serverNow)).toBe('2026-10-31');
    // Out of bounds (> ±1 day) clamps back to server UTC date
    expect(clampLocalDateToUtcWindow('2026-11-05', serverNow)).toBe('2026-11-01');
    expect(clampLocalDateToUtcWindow('2026-10-20', serverNow)).toBe('2026-11-01');
    expect(clampLocalDateToUtcWindow('invalid-date', serverNow)).toBe('2026-11-01');
    expect(clampLocalDateToUtcWindow('2026-02-31', serverNow)).toBe('2026-11-01');
    expect(clampLocalDateToUtcWindow(undefined, serverNow)).toBe('2026-11-01');
  });

  it('generates daily_initial on first visit, caches it for the same calendarDate, and persists zero transient/category/score keys (T010, SC-002)', async () => {
    const todayUtc = new Date().toISOString().slice(0, 10);

    const firstFeed = await getOrCreateDailyDigest({
      candidateId,
      localDate: todayUtc,
    });

    expect(firstFeed.status).toBe('ready');
    expect(firstFeed.focusSummary).toBe(sampleBrief.focusSummary);
    expect(firstFeed.articles).toHaveLength(1);
    expect(firstFeed.hasMore).toBe(true); // 1 overflow article exists in Tier 2
    expect(mockSearchWithExa).toHaveBeenCalledTimes(3);

    // Inspect raw Firestore document for zero transient/category/score keys (SC-002)
    const snap = await adminDb.collection(`user_profiles/${candidateId}/daily_digests`).get();
    expect(snap.docs).toHaveLength(1);
    const rawEdition = snap.docs[0].data() as DailyDigestEdition;
    const forbiddenKeys = [
      'matchType',
      'evidenceRef',
      'chatTurnIndex',
      'category',
      'signalType',
      'score',
      'relevanceScore',
    ];
    for (const k of forbiddenKeys) {
      expect(Object.keys(rawEdition)).not.toContain(k);
      for (const art of [...rawEdition.articles, ...(rawEdition.overflowArticles || [])]) {
        expect(Object.keys(art)).not.toContain(k);
      }
    }

    // Second call for same calendarDate returns cached stream without calling Exa again
    mockSearchWithExa.mockClear();
    const secondFeed = await getOrCreateDailyDigest({
      candidateId,
      localDate: todayUtc,
    });
    expect(secondFeed.articles).toHaveLength(1);
    expect(mockSearchWithExa).not.toHaveBeenCalled();

    // Paginate with nextCursor to fetch the overflow article from Tier 2
    const page2 = await getOrCreateDailyDigest({
      candidateId,
      localDate: todayUtc,
      cursor: firstFeed.nextCursor ?? undefined,
    });
    expect(page2.articles).toHaveLength(1);
    expect(page2.articles[0].canonicalUrl).toBe('https://theinformation.com/articles/gpu-finops-2026');
    expect(page2.hasMore).toBe(false);
  });

  it('enforces pure 72h initial window for Tier 1 and surfaces >72h editions + overflowArticles via See more cursor (T010)', async () => {
    const todayUtc = new Date().toISOString().slice(0, 10);
    const fourDaysAgoIso = new Date(Date.now() - 4 * 24 * 60 * 60 * 1000).toISOString();

    // Seed an older edition from 4 days ago (>72h)
    const oldEdition: DailyDigestEdition = {
      id: 'dig-old-edition',
      candidateId,
      calendarDate: '2026-10-25',
      generatedAt: fourDaysAgoIso,
      trigger: 'daily_initial',
      focusSummary: 'Older edition summary',
      articles: [
        {
          id: 'art-old-primary',
          editionId: 'dig-old-edition',
          headline: 'Four Days Ago Primary Article',
          url: 'https://semafor.com/article/four-days-ago',
          canonicalUrl: 'https://semafor.com/article/four-days-ago',
          source: 'semafor.com',
          publishedDate: fourDaysAgoIso,
          excerpt: 'Older article excerpt from four days ago.',
          whyPicked: 'Picked four days ago.',
          surfacedAt: fourDaysAgoIso,
        },
      ],
      overflowArticles: [],
    };
    await adminDb
      .doc(`user_profiles/${candidateId}/daily_digests/${oldEdition.id}`)
      .set(oldEdition);

    const initialFeed = await getOrCreateDailyDigest({
      candidateId,
      localDate: todayUtc,
    });

    // Initial feed only includes Tier 1 articles within 72h (today's primary pick)
    expect(initialFeed.articles.map((a) => a.id)).not.toContain('art-old-primary');
    expect(initialFeed.hasMore).toBe(true);

    // Clicking "See more" surfaces the >72h Tier 1 article and Tier 2 overflow article
    const nextBatch = await getOrCreateDailyDigest({
      candidateId,
      localDate: todayUtc,
      cursor: initialFeed.nextCursor ?? undefined,
      limit: 6,
    });
    const nextIds = nextBatch.articles.map((a) => a.id);
    expect(nextIds).toContain('art-old-primary');
  });

  it('deduplicates against 7-day rolling window across BOTH articles and overflowArticles (T010, SC-005)', async () => {
    const twoDaysAgoIso = new Date(Date.now() - 2 * 24 * 60 * 60 * 1000).toISOString();
    const priorEdition: DailyDigestEdition = {
      id: 'dig-2days-ago',
      candidateId,
      calendarDate: '2026-10-28',
      generatedAt: twoDaysAgoIso,
      trigger: 'daily_initial',
      focusSummary: 'Prior summary',
      articles: [
        {
          id: 'art-prior-primary',
          editionId: 'dig-2days-ago',
          headline: 'Already Seen in Primary',
          url: 'https://arstechnica.com/ai/cluster-tpm-2026',
          canonicalUrl: 'https://arstechnica.com/ai/cluster-tpm-2026',
          source: 'arstechnica.com',
          publishedDate: twoDaysAgoIso,
          excerpt: 'Already seen primary article.',
          whyPicked: 'Picked two days ago.',
          surfacedAt: twoDaysAgoIso,
        },
      ],
      overflowArticles: [
        {
          id: 'art-prior-overflow',
          editionId: 'dig-2days-ago',
          headline: 'Already Seen in Overflow',
          url: 'https://theinformation.com/articles/gpu-finops-2026',
          canonicalUrl: 'https://theinformation.com/articles/gpu-finops-2026',
          source: 'theinformation.com',
          publishedDate: twoDaysAgoIso,
          excerpt: 'Already seen overflow article.',
          whyPicked: 'Picked in overflow two days ago.',
          surfacedAt: twoDaysAgoIso,
        },
      ],
    };
    await adminDb
      .doc(`user_profiles/${candidateId}/daily_digests/${priorEdition.id}`)
      .set(priorEdition);

    // Add one brand-new article to Exa results
    mockSearchWithExa.mockResolvedValue([
      {
        id: 'dup-1',
        url: 'https://arstechnica.com/ai/cluster-tpm-2026',
        title: 'AI Labs Expand Infrastructure TPM Teams in 2026',
        text: 'Fast-growing AI labs are hiring senior infrastructure technical program managers to coordinate massive GPU buildouts.',
      },
      {
        id: 'dup-2',
        url: 'https://theinformation.com/articles/gpu-finops-2026',
        title: 'GPU FinOps Governance Becomes Boardroom Priority',
        text: 'Cloud infrastructure leaders are adopting unit-cost telemetry to govern multi-cloud AI training and inference spend.',
      },
      {
        id: 'fresh-3',
        url: 'https://wired.com/story/new-sovereign-ai-cloud-2026',
        title: 'Sovereign AI Cloud Buildouts Accelerate Globally',
        text: 'National cloud initiatives are creating new demand for technical program managers experienced in large-scale cluster deployment.',
      },
    ]);

    const todayUtc = new Date().toISOString().slice(0, 10);
    await getOrCreateDailyDigest({ candidateId, localDate: todayUtc });

    expect(mockCurateDigestArticles).toHaveBeenCalledTimes(1);
    const passedSources = mockCurateDigestArticles.mock.calls[0][0].sources;
    expect(passedSources).toHaveLength(1);
    expect(passedSources[0].canonicalUrl).toBe('https://wired.com/story/new-sovereign-ai-cloud-2026');
  });

  it('polls when runs/lock_daily_digest is held and returns the in-flight edition once written (T010)', async () => {
    const todayUtc = new Date().toISOString().slice(0, 10);
    const held = await acquireLeaseLock(candidateId, 'concurrent-worker', 60_000, 'lock_daily_digest');
    expect(held.acquired).toBe(true);

    // Simulate the concurrent worker writing today's edition after 150ms and releasing the lock
    setTimeout(async () => {
      const nowIso = new Date().toISOString();
      const concurrentEdition: DailyDigestEdition = {
        id: 'dig-concurrent-1',
        candidateId,
        calendarDate: todayUtc,
        generatedAt: nowIso,
        trigger: 'daily_initial',
        focusSummary: 'Concurrent worker edition focus',
        articles: [
          {
            id: 'art-concurrent-1',
            editionId: 'dig-concurrent-1',
            headline: 'Concurrent Edition Headline',
            url: 'https://arstechnica.com/concurrent-story',
            canonicalUrl: 'https://arstechnica.com/concurrent-story',
            source: 'arstechnica.com',
            publishedDate: nowIso,
            excerpt: 'Written by concurrent worker while lock was held.',
            whyPicked: 'Picked by concurrent worker.',
            surfacedAt: nowIso,
          },
        ],
        overflowArticles: [],
      };
      await adminDb
        .doc(`user_profiles/${candidateId}/daily_digests/${concurrentEdition.id}`)
        .set(concurrentEdition);
      await releaseLeaseLock(candidateId, held.lockId!, 'lock_daily_digest');
    }, 150);

    const feed = await getOrCreateDailyDigest({
      candidateId,
      localDate: todayUtc,
      pollIntervalMs: 80,
      maxWaitMs: 2000,
    });

    expect(feed.status).toBe('ready');
    expect(feed.focusSummary).toBe('Concurrent worker edition focus');
    expect(feed.articles[0].id).toBe('art-concurrent-1');
    expect(mockSearchWithExa).not.toHaveBeenCalled();
  });

  it('falls back to prior editions with refreshWarning when Exa fails or circuit breaker is open, and throws 503 error when zero prior editions exist (T010, FR-012)', async () => {
    const todayUtc = new Date().toISOString().slice(0, 10);
    mockSearchWithExa.mockRejectedValue(new Error('Exa 503 outage'));

    // With zero prior editions, throws DigestUpstreamUnavailableError
    await expect(
      getOrCreateDailyDigest({ candidateId, localDate: todayUtc })
    ).rejects.toThrow(DigestUpstreamUnavailableError);

    // Seed a prior edition from yesterday
    const yesterdayIso = new Date(Date.now() - 20 * 60 * 60 * 1000).toISOString();
    const priorEdition: DailyDigestEdition = {
      id: 'dig-yesterday',
      candidateId,
      calendarDate: '2026-10-30',
      generatedAt: yesterdayIso,
      trigger: 'daily_initial',
      focusSummary: 'Yesterday focus summary',
      articles: [
        {
          id: 'art-yesterday-1',
          editionId: 'dig-yesterday',
          headline: 'Yesterday Headline',
          url: 'https://arstechnica.com/yesterday',
          canonicalUrl: 'https://arstechnica.com/yesterday',
          source: 'arstechnica.com',
          publishedDate: yesterdayIso,
          excerpt: 'Yesterday article excerpt that remains readable.',
          whyPicked: 'Yesterday pick note.',
          surfacedAt: yesterdayIso,
        },
      ],
      overflowArticles: [],
    };
    await adminDb
      .doc(`user_profiles/${candidateId}/daily_digests/${priorEdition.id}`)
      .set(priorEdition);

    const fallbackFeed = await getOrCreateDailyDigest({
      candidateId,
      localDate: todayUtc,
    });

    expect(fallbackFeed.status).toBe('ready');
    expect(fallbackFeed.articles).toHaveLength(1);
    expect(fallbackFeed.articles[0].id).toBe('art-yesterday-1');
    expect(fallbackFeed.refreshWarning).toBeTruthy();
  });

  it('refreshes daily digest via chat_refresh, inherits calendarDate (<16h), prepends new picks, and enforces 5/day cap (T021)', async () => {
    // Seed a morning edition with a specific calendarDate generated 2 hours ago (<16h)
    const twoHoursAgoIso = new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString();
    const inheritedDate = '2026-11-01';
    const morningEdition: DailyDigestEdition = {
      id: 'dig-morning',
      candidateId,
      calendarDate: inheritedDate,
      generatedAt: twoHoursAgoIso,
      trigger: 'daily_initial',
      focusSummary: 'Morning focus',
      articles: [
        {
          id: 'art-morning-1',
          editionId: 'dig-morning',
          headline: 'Morning Headline',
          url: 'https://semafor.com/morning-story',
          canonicalUrl: 'https://semafor.com/morning-story',
          source: 'semafor.com',
          publishedDate: twoHoursAgoIso,
          excerpt: 'Morning article excerpt.',
          whyPicked: 'Morning pick note.',
          surfacedAt: twoHoursAgoIso,
        },
      ],
      overflowArticles: [],
    };
    await adminDb
      .doc(`user_profiles/${candidateId}/daily_digests/${morningEdition.id}`)
      .set(morningEdition);

    const refreshResult = await refreshDailyDigestForCandidate({
      candidateId,
      focusHint: 'Shift focus to GPU FinOps benchmarks',
    });

    expect(refreshResult.status).toBe('refreshed');
    if (refreshResult.status === 'refreshed') {
      expect(refreshResult.addedCount).toBeGreaterThan(0);
    }

    // Verify new chat_refresh edition inherited calendarDate = '2026-11-01'
    const snapAfterFirst = await adminDb
      .collection(`user_profiles/${candidateId}/daily_digests`)
      .get();
    const chatEditions = snapAfterFirst.docs
      .map((d: any) => d.data() as DailyDigestEdition)
      .filter((e: DailyDigestEdition) => e.trigger === 'chat_refresh');
    expect(chatEditions).toHaveLength(1);
    expect(chatEditions[0].calendarDate).toBe(inheritedDate);

    // Seed 4 more chat_refresh editions for the same calendarDate to reach the 5/day cap
    for (let i = 2; i <= 5; i++) {
      await adminDb.doc(`user_profiles/${candidateId}/daily_digests/dig-chat-${i}`).set({
        ...chatEditions[0],
        id: `dig-chat-${i}`,
        generatedAt: new Date(Date.now() + i * 1000).toISOString(),
      });
    }

    // 6th refresh attempt on the same calendarDate must return rate_limited
    const sixthAttempt = await refreshDailyDigestForCandidate({
      candidateId,
      focusHint: 'One more refresh',
    });
    expect(sixthAttempt.status).toBe('rate_limited');
  });
});
