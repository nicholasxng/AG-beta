import { test, expect } from '@playwright/test';

const PRIMARY_DIGEST_ARTICLES = [
  {
    id: 'art-1101-primary1',
    editionId: 'dig-2026-11-01-e2e1',
    headline: 'How Series C AI Labs Are Restructuring Infrastructure Program Management',
    url: 'https://arstechnica.com/ai/infra-tpm-2026',
    canonicalUrl: 'https://arstechnica.com/ai/infra-tpm-2026',
    source: 'arstechnica.com',
    publishedDate: '2026-10-30T12:00:00.000Z',
    excerpt:
      'Fast-growing AI labs are increasingly consolidating cluster capacity planning and cross-team release governance under staff-level technical program managers.',
    whyPicked:
      'Matches your target Senior Infrastructure TPM focus and our recent chat about how Series B–C AI labs structure program ownership.',
    surfacedAt: '2026-11-01T16:00:00.000Z',
  },
  {
    id: 'art-1101-primary2',
    editionId: 'dig-2026-11-01-e2e1',
    headline: 'Cloud FinOps Telemetry Reshapes Multi-Cluster AI Capacity Governance',
    url: 'https://theinformation.com/articles/cloud-finops-ai-2026',
    canonicalUrl: 'https://theinformation.com/articles/cloud-finops-ai-2026',
    source: 'theinformation.com',
    publishedDate: '2026-10-29T15:00:00.000Z',
    excerpt:
      'Engineering leaders are pairing unit-cost telemetry with reserved capacity governance to keep inference latency and GPU spend predictable.',
    whyPicked:
      'Covers the adjacent FinOps capacity governance angle that pairs with your Senior Infrastructure TPM target.',
    surfacedAt: '2026-11-01T16:00:00.000Z',
  },
];

const OVERFLOW_DIGEST_ARTICLES = [
  {
    id: 'art-1101-overflow1',
    editionId: 'dig-2026-11-01-e2e1',
    headline: 'Next-Generation Optical Interconnect Standards Target AI Training Bottlenecks',
    url: 'https://register.com/2026/10/optical-interconnects-ai',
    canonicalUrl: 'https://register.com/2026/10/optical-interconnects-ai',
    source: 'register.com',
    publishedDate: '2026-10-28T09:00:00.000Z',
    excerpt:
      'Hardware and cloud vendors are collaborating on open interconnect specifications to reduce tail latency in distributed training runs.',
    whyPicked:
      'Surfaced as an adjacent networking infrastructure deep-dive relevant to large-scale cluster program leadership.',
    surfacedAt: '2026-11-01T16:00:00.000Z',
  },
];

test.describe('Conversational Daily News Digest E2E Journey (AGY-413 / T035)', () => {
  test.beforeEach(async ({ page, context }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write']).catch(() => {});
    await page.addInitScript(() => {
      window.localStorage.setItem('E2E_MOCK_USER', 'true');
      window.localStorage.setItem('E2E_SKIP_ONBOARDING', 'true');
      window.localStorage.setItem('atlas_sidebar_collapsed', 'false');
    });

    await page.route('**/api/jobs*', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ jobs: [], total: 0 }),
      });
    });

    await page.route('**/api/market-intel/digest*', async (route) => {
      const reqUrl = new URL(route.request().url());
      const cursor = reqUrl.searchParams.get('cursor');
      const localDate = reqUrl.searchParams.get('localDate');

      // Verify client sends manually formatted YYYY-MM-DD localDate
      expect(localDate).toMatch(/^\d{4}-\d{2}-\d{2}$/);

      if (cursor === 'art-1101-primary2') {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            status: 'ready',
            focusSummary:
              'Tracking Senior Infrastructure TPM roles in AI platform companies and adjacent FinOps/GPU capacity planning shifts.',
            latestGeneratedAt: '2026-11-01T16:00:00.000Z',
            articles: OVERFLOW_DIGEST_ARTICLES,
            hasMore: false,
            nextCursor: null,
            refreshWarning: null,
          }),
        });
        return;
      }

      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          status: 'ready',
          focusSummary:
            'Tracking Senior Infrastructure TPM roles in AI platform companies and adjacent FinOps/GPU capacity planning shifts.',
          latestGeneratedAt: '2026-11-01T16:00:00.000Z',
          articles: PRIMARY_DIGEST_ARTICLES,
          hasMore: true,
          nextCursor: 'art-1101-primary2',
          refreshWarning: null,
        }),
      });
    });
  });

  test('navigates to Digest, renders unified stream with zero category badges/scores, paginates via See more, and docks Discuss with Atlas in <2s (SC-001, SC-002, SC-004)', async ({
    page,
  }) => {
    await page.goto('/');
    await page.waitForLoadState('networkidle');

    // 1. Navigate to Digest tab in sidebar
    const digestNav = page.locator('[role="button"][aria-label="Digest"]');
    await expect(digestNav).toBeVisible();
    await digestNav.click();

    // 2. Verify DigestView header & unified article stream
    const digestView = page.getByTestId('digest-view');
    await expect(digestView).toBeVisible();
    await expect(page.getByTestId('digest-focus-summary')).toContainText(
      'Tracking Senior Infrastructure TPM roles'
    );

    const cards = page.getByTestId('digest-article-card');
    await expect(cards).toHaveCount(2);

    // SC-002: Verify zero category badges or numeric scores appear in the Digest view
    const digestText = (await digestView.textContent()) || '';
    expect(digestText).not.toMatch(/\b(Direct Match|Adjacent Match|Relevance Score|\d+% Match)\b/i);

    // 3. Click "See more" pagination and verify overflow article appends without clobbering
    const seeMoreBtn = page.getByTestId('digest-see-more-btn');
    await expect(seeMoreBtn).toBeVisible();
    await seeMoreBtn.click();

    await expect(cards).toHaveCount(3);
    await expect(seeMoreBtn).not.toBeVisible();

    // 4. Click "Discuss with Atlas" on the first article and assert <2s split-screen dock + handoff card (SC-004)
    const firstDiscussBtn = cards.first().getByTestId('digest-discuss-with-atlas-btn');
    const startMs = Date.now();
    await firstDiscussBtn.click();

    const handoffCard = page.getByTestId('article-context-handoff-card');
    await expect(handoffCard).toBeVisible({ timeout: 2000 });
    const elapsedMs = Date.now() - startMs;
    expect(elapsedMs).toBeLessThan(2000);

    await expect(handoffCard).toContainText(
      'How Series C AI Labs Are Restructuring Infrastructure Program Management'
    );
    // Verify DigestView remains docked in split-screen mode alongside ChatInterface
    await expect(digestView).toBeVisible();
  });
});
