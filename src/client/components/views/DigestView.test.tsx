import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';
import { DigestView } from './DigestView';
import { chatStore } from '../../lib/ChatStore';
import type { DigestFeedResponse } from '../../types';

const { mockFetchDailyDigestApi } = vi.hoisted(() => ({
  mockFetchDailyDigestApi: vi.fn(),
}));

vi.mock('../../lib/apiClient', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../lib/apiClient')>();
  return {
    ...actual,
    fetchDailyDigestApi: mockFetchDailyDigestApi,
  };
});

const readyFixture: DigestFeedResponse = {
  status: 'ready',
  focusSummary: 'Tracking Senior Infrastructure TPM roles in AI labs and adjacent GPU FinOps.',
  latestGeneratedAt: '2026-11-01T16:00:00.000Z',
  articles: [
    {
      id: 'art-1101-11111111',
      editionId: 'dig-2026-11-01-aaaa',
      headline: 'How Series C AI Labs Are Restructuring Infrastructure Program Management',
      url: 'https://arstechnica.com/ai/infra-tpm-2026',
      canonicalUrl: 'https://arstechnica.com/ai/infra-tpm-2026',
      source: 'arstechnica.com',
      publishedDate: '2026-10-30T12:00:00.000Z',
      excerpt: 'Fast-growing AI labs are consolidating cluster capacity planning under staff TPMs.',
      whyPicked: 'Matches your target Senior Infrastructure TPM focus.',
      surfacedAt: '2026-11-01T16:00:00.000Z',
    },
  ],
  hasMore: true,
  nextCursor: 'art-1101-11111111',
  refreshWarning: null,
};

describe('DigestView Component (T019, T026, SC-002)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    chatStore.reset();
  });

  it('renders loading skeleton initially and then renders unified article stream with zero category badges or numeric scores (SC-002)', async () => {
    let resolveFetch!: (val: DigestFeedResponse) => void;
    mockFetchDailyDigestApi.mockReturnValueOnce(
      new Promise<DigestFeedResponse>((resolve) => {
        resolveFetch = resolve;
      })
    );

    render(<DigestView />);
    expect(screen.getByTestId('digest-loading-skeleton')).toBeInTheDocument();

    await act(async () => {
      resolveFetch(readyFixture);
    });

    expect(await screen.findByTestId('digest-focus-summary')).toHaveTextContent(
      readyFixture.focusSummary!
    );
    const cards = screen.getAllByTestId('digest-article-card');
    expect(cards).toHaveLength(1);
    expect(screen.getByTestId('digest-article-headline-link')).toHaveAttribute(
      'href',
      'https://arstechnica.com/ai/infra-tpm-2026'
    );
    expect(screen.getByTestId('digest-article-why-picked')).toHaveTextContent(
      'Matches your target Senior Infrastructure TPM focus.'
    );

    // ADR 009 & SC-002: Verify zero category badges or numeric scores
    const viewText = screen.getByTestId('digest-view').textContent || '';
    expect(viewText).not.toMatch(/\b(Direct Match|Adjacent Match|Relevance Score|\d+% match)\b/i);
  });

  it('displays refreshWarning banner when upstream fallback warning is returned (FR-012)', async () => {
    mockFetchDailyDigestApi.mockResolvedValueOnce({
      ...readyFixture,
      refreshWarning:
        "Today's digest update could not be completed right now. Showing your most recent picks.",
    });

    render(<DigestView />);

    const warningBanner = await screen.findByTestId('digest-refresh-warning');
    expect(warningBanner).toHaveTextContent('Showing your most recent picks');
  });

  it('paginates and appends overflow/archive articles when clicking See more (FR-010)', async () => {
    mockFetchDailyDigestApi
      .mockResolvedValueOnce(readyFixture)
      .mockResolvedValueOnce({
        status: 'ready',
        focusSummary: readyFixture.focusSummary,
        latestGeneratedAt: readyFixture.latestGeneratedAt,
        articles: [
          {
            id: 'art-1101-22222222',
            editionId: 'dig-2026-11-01-aaaa',
            headline: 'Cloud FinOps Telemetry for Multi-Cluster AI Workloads',
            url: 'https://theinformation.com/articles/finops-ai',
            canonicalUrl: 'https://theinformation.com/articles/finops-ai',
            source: 'theinformation.com',
            publishedDate: '2026-10-29T10:00:00.000Z',
            excerpt: 'Unit-cost telemetry is helping engineering leaders govern GPU spend.',
            whyPicked: 'Adjacent FinOps governance perspective for your TPM target.',
            surfacedAt: '2026-11-01T16:00:00.000Z',
          },
        ],
        hasMore: false,
        nextCursor: null,
        refreshWarning: null,
      });

    render(<DigestView />);

    const seeMoreBtn = await screen.findByTestId('digest-see-more-btn');
    fireEvent.click(seeMoreBtn);

    await waitFor(() => {
      expect(screen.getAllByTestId('digest-article-card')).toHaveLength(2);
    });
    expect(screen.queryByTestId('digest-see-more-btn')).not.toBeInTheDocument();
  });

  it('silently revalidates and prepends new articles without skeleton flash when chatStore.notifyDigestUpdated() fires (T026)', async () => {
    mockFetchDailyDigestApi
      .mockResolvedValueOnce(readyFixture)
      .mockResolvedValueOnce({
        ...readyFixture,
        focusSummary: 'Updated focus: Sovereign AI Cloud & Senior Infrastructure TPM.',
        articles: [
          {
            id: 'art-1101-newprepend',
            editionId: 'dig-2026-11-01-bbbb',
            headline: 'Sovereign AI Cloud Buildouts Create New TPM Leadership Roles',
            url: 'https://wired.com/story/sovereign-ai-tpm',
            canonicalUrl: 'https://wired.com/story/sovereign-ai-tpm',
            source: 'wired.com',
            publishedDate: '2026-11-01T17:00:00.000Z',
            excerpt: 'National AI cloud initiatives are recruiting senior technical program managers.',
            whyPicked: 'Prepended after our chat on sovereign cloud infrastructure.',
            surfacedAt: '2026-11-01T17:00:00.000Z',
          },
          ...readyFixture.articles,
        ],
      });

    render(<DigestView />);
    await screen.findByTestId('digest-article-card');

    await act(async () => {
      chatStore.notifyDigestUpdated();
    });

    await waitFor(() => {
      const cards = screen.getAllByTestId('digest-article-card');
      expect(cards).toHaveLength(2);
      expect(cards[0]).toHaveAttribute('data-article-id', 'art-1101-newprepend');
      expect(cards[1]).toHaveAttribute('data-article-id', 'art-1101-11111111');
    });
    expect(screen.getByTestId('digest-focus-summary')).toHaveTextContent(
      'Updated focus: Sovereign AI Cloud & Senior Infrastructure TPM.'
    );
  });
});
