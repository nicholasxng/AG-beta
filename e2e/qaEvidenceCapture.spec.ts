import { test, expect } from '@playwright/test';
import path from 'path';

test.describe('QA Pre-PR Gate: Automated Visual Evidence Capture', () => {
  const artifactDir = '/Users/nicholasng/.gemini/antigravity/brain/b951e101-eca5-4bf7-b8e5-d998eaf79d54';

  const mockJobs = [
    {
      identityHash: 'hash-stripe-direct',
      candidateId: 'test-user',
      title: 'Staff Platform Engineer',
      normalizedTitle: 'staff platform engineer',
      company: 'Stripe',
      location: {
        city: 'San Francisco',
        state: 'CA',
        country: 'USA',
        isRemote: true,
        arrangement: 'remote',
      },
      level: 'Staff',
      applicationUrl: 'https://stripe.com/jobs/12345',
      canonicalUrl: 'https://stripe.com/jobs/12345',
      reqId: 'REQ-12345',
      source: {
        type: 'DIRECT_ATS',
        atsProvider: 'greenhouse',
        sourcePlatform: 'greenhouse',
      },
      publishedAt: '2026-10-01T10:00:00Z',
      retrievedAt: '2026-10-02T12:00:00Z',
      verifiedAt: '2026-10-02T12:00:00Z',
      descriptionText: 'Lead high-throughput ledger reconciliation and zero-downtime distributed storage systems.',
      publishedSalary: {
        raw: '$240,000 - $310,000',
        min: 240000,
        max: 310000,
        currency: 'USD',
        period: 'year',
      },
      stage: 'inbox',
      isUnread: true,
      scoringDetails: {
        compositeScore: 92,
        rawSumScore: 92,
        rawSumWeight: 100,
        dimensions: {
          roleAlignment: {
            score: 50,
            weightUsed: 50,
            rationale: 'Exceptional direct hire: Deep alignment with distributed systems and ledger architecture.',
          },
          technicalCompetencies: {
            score: 42,
            weightUsed: 50,
            rationale: 'Strong evidence of multi-region database replication, Raft consensus, and Go/Rust depth.',
          },
          locationArrangement: {
            score: 0,
            weightUsed: 0,
            rationale: 'Recorded: Remote',
          },
          compensationFit: {
            score: 0,
            weightUsed: 0,
            rationale: 'Published compensation ($240,000 - $310,000) recorded for candidate review',
          },
          culturalFit: {
            score: 0,
            weightUsed: 0,
            rationale: 'Technical excellence and documentation-first culture matches candidate profile',
          },
        },
        dealbreakerVectorApplied: [],
        isQualified: true,
        renormalizationLog: [],
        jev: {
          defensibility: 'exceptional_direct_hire',
          competencyDepth: 4,
          atsKeywordVulnerability: 0.1,
          gapType: 'direct_fit_minimal_gap',
        },
      },
      presentationStatus: 'PENDING_PRESENTATION',
    },
    {
      identityHash: 'hash-airbnb-stale',
      candidateId: 'test-user',
      title: 'Infrastructure Engineer',
      normalizedTitle: 'infrastructure engineer',
      company: 'Airbnb',
      location: {
        city: 'San Francisco',
        state: 'CA',
        country: 'USA',
        isRemote: false,
        arrangement: 'hybrid',
      },
      level: 'Senior',
      applicationUrl: 'https://airbnb.com/careers/999',
      canonicalUrl: 'https://airbnb.com/careers/999',
      source: {
        type: 'DIRECT_ATS',
        sourcePlatform: 'greenhouse',
      },
      publishedAt: '2026-09-15T10:00:00Z',
      retrievedAt: '2026-10-01T12:00:00Z',
      verifiedAt: '2026-10-02T12:00:00Z',
      descriptionText: 'Manage Kubernetes infrastructure across multiple cloud environments.',
      stage: 'inbox',
      isUnread: false,
      isStale: true,
      staleReason: 'Requisition closed: page returns job not found',
      staleCheckedAt: '2026-10-02T20:00:00Z',
      scoringDetails: {
        compositeScore: 78,
        rawSumScore: 78,
        rawSumWeight: 100,
        dimensions: {
          roleAlignment: {
            score: 50,
            weightUsed: 50,
            rationale: 'Direct title and responsibilities match.',
          },
          technicalCompetencies: {
            score: 28,
            weightUsed: 50,
            rationale: 'Kubernetes and terraform competencies verified.',
          },
          locationArrangement: {
            score: 0,
            weightUsed: 0,
            rationale: 'Recorded: Hybrid (San Francisco, CA)',
          },
          compensationFit: {
            score: 0,
            weightUsed: 0,
            rationale: 'Compensation unlisted; recorded for candidate review',
          },
          culturalFit: {
            score: 0,
            weightUsed: 0,
            rationale: 'Verified culture fit',
          },
        },
        dealbreakerVectorApplied: [],
        isQualified: true,
        renormalizationLog: [],
      },
      presentationStatus: 'PRESENTED',
    },
    {
      identityHash: 'hash-datadog-adjacent',
      candidateId: 'test-user',
      title: 'Senior Backend Engineer',
      normalizedTitle: 'senior backend engineer',
      company: 'Datadog',
      location: {
        city: 'New York',
        state: 'NY',
        country: 'USA',
        isRemote: true,
        arrangement: 'remote',
      },
      level: 'Senior',
      applicationUrl: 'https://datadog.com/careers/777',
      canonicalUrl: 'https://datadog.com/careers/777',
      source: {
        type: 'DIRECT_ATS',
        sourcePlatform: 'greenhouse',
      },
      publishedAt: '2026-09-28T10:00:00Z',
      retrievedAt: '2026-10-01T12:00:00Z',
      verifiedAt: '2026-10-02T12:00:00Z',
      descriptionText: 'Build high-performance real-time telemetry ingestion pipelines.',
      stage: 'saved',
      isUnread: false,
      scoringDetails: {
        compositeScore: 68,
        rawSumScore: 68,
        rawSumWeight: 100,
        dimensions: {
          roleAlignment: {
            score: 35,
            weightUsed: 50,
            rationale: 'Defensible adjacent hire: Backend competencies translate directly into observability infrastructure.',
          },
          technicalCompetencies: {
            score: 33,
            weightUsed: 50,
            rationale: 'High concurrency networking and Go services demonstrated.',
          },
          locationArrangement: {
            score: 0,
            weightUsed: 0,
            rationale: 'Recorded: Remote',
          },
          compensationFit: {
            score: 0,
            weightUsed: 0,
            rationale: 'Published compensation ($195,000 - $240,000) recorded for candidate review',
          },
          culturalFit: {
            score: 0,
            weightUsed: 0,
            rationale: 'Fast-paced, data-driven engineering culture',
          },
        },
        dealbreakerVectorApplied: [],
        isQualified: true,
        renormalizationLog: [],
        jev: {
          defensibility: 'defensible_adjacent_hire',
          competencyDepth: 3,
          atsKeywordVulnerability: 0.25,
          gapType: 'domain_or_context_adaptation',
        },
      },
      presentationStatus: 'PRESENTED',
    },
  ];

  test('Capture visual proof: Kanban board, Staleness badge, 50/50 Drawer, and Mobile layout', async ({ page }) => {
    // 1. Intercept jobs endpoint
    await page.route('/api/jobs*', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          jobs: mockJobs,
          total: mockJobs.length,
        }),
      });
    });

    // 2. Mock brief and profile endpoints to allow smooth rendering
    await page.route('/api/brief', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          searchBrief: {
            targetJobs: { exampleRoleTitles: [{ text: 'Platform Engineer' }] },
          },
        }),
      });
    });

    await page.addInitScript(() => {
      window.localStorage.setItem('E2E_MOCK_USER', 'true');
      window.localStorage.setItem('E2E_SKIP_ONBOARDING', 'true');
    });

    // 3. Set Desktop Viewport (1920x1080)
    await page.setViewportSize({ width: 1920, height: 1080 });
    await page.goto('/jobs');

    // Wait for Kanban board to load
    await expect(page.getByRole('heading', { name: /Job Pipeline/i })).toBeVisible({ timeout: 15000 });
    await expect(page.getByText('Staff Platform Engineer')).toBeVisible({ timeout: 10000 });
    await expect(page.getByText('Infrastructure Engineer')).toBeVisible({ timeout: 10000 });

    // Assert Re-check Links button is rendered
    await expect(page.getByRole('button', { name: /Re-check Links/i })).toBeVisible();

    // Assert stale requisition badge is rendered
    const staleBadge = page.locator('[data-testid="stale-requisition-badge"]').first();
    await expect(staleBadge).toBeVisible();
    await expect(staleBadge).toContainText('Requisition Closed');

    // Capture Desktop Kanban Board
    await page.screenshot({
      path: path.join(artifactDir, 'screenshot_qa_kanban_desktop.png'),
      fullPage: true,
    });

    // 4. Click Stripe card to open JobDetailDrawer
    await page.getByText('Staff Platform Engineer').click();

    // Verify drawer opens
    await expect(page.getByRole('heading', { name: 'Staff Platform Engineer', level: 2 })).toBeVisible({ timeout: 5000 });
    await expect(page.getByText('Role & Scope Defensibility')).toBeVisible();
    await expect(page.getByText('Demonstrated Competencies')).toBeVisible();
    await expect(page.getByText('Published compensation ($240,000 - $310,000) recorded for candidate review')).toBeVisible();

    // Verify silent update did not trigger any error banner
    await expect(page.getByText(/Failed to update job/i)).not.toBeVisible();

    // Capture Scoring Breakdown Drawer
    await page.screenshot({
      path: path.join(artifactDir, 'screenshot_qa_scoring_drawer_desktop.png'),
      fullPage: true,
    });

    // 5. Mobile Responsiveness (375x667)
    await page.setViewportSize({ width: 375, height: 667 });
    await page.waitForTimeout(500); // Allow Framer Motion animations to settle

    // Capture Mobile Drawer
    await page.screenshot({
      path: path.join(artifactDir, 'screenshot_qa_mobile_drawer.png'),
      fullPage: false,
    });

    // Close drawer to capture Mobile Kanban Board
    const closeButton = page.locator('button[aria-label="Close"]').or(page.locator('button:has(svg.lucide-x)'));
    if (await closeButton.isVisible()) {
      await closeButton.click();
    } else {
      await page.keyboard.press('Escape');
    }
    await page.waitForTimeout(500);

    // Capture Mobile Kanban Board
    await page.screenshot({
      path: path.join(artifactDir, 'screenshot_qa_mobile_board.png'),
      fullPage: false,
    });
  });
});
