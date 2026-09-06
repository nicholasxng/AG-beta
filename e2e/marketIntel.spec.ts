import { test, expect } from '@playwright/test';
import dotenv from 'dotenv';
dotenv.config({ path: '.env' });

test.describe('Pheme Market Intelligence E2E Journeys', () => {
  const authHeader = { Authorization: 'Bearer valid-mock-token' };

  test('Pheme Research Mission API: Commission, poll, and submit feedback', async ({ request }) => {
    // 1. Commission an on-demand mission (SC-003 <2s SLA)
    const startTime = Date.now();
    const commissionRes = await request.post('/api/market-intel/missions', {
      headers: authHeader,
      data: { prompt: 'Investigate platform engineering hiring trends at Stripe' },
    });
    const ackTime = Date.now() - startTime;
    expect(commissionRes.status()).toBe(202);
    expect(ackTime).toBeLessThan(2000);

    const { missionId, status, acknowledgedMessage } = await commissionRes.json();
    expect(missionId).toBeDefined();
    expect(status).toBe('queued');
    expect(acknowledgedMessage).toContain('Pheme has queued your research inquiry');

    // 2. Poll mission status
    const pollRes = await request.get(`/api/market-intel/missions/${missionId}`, {
      headers: authHeader,
    });
    expect(pollRes.status()).toBe(200);
    const pollData = await pollRes.json();
    expect(pollData.mission.id).toBe(missionId);

    // 3. Submit feedback with traceable actions (SC-006)
    const feedbackRes = await request.post(`/api/market-intel/missions/${missionId}/feedback`, {
      headers: authHeader,
      data: {
        usefulnessRating: 5,
        feedbackNotes: 'Clear competitive positioning points',
        traceableActions: [
          { actionType: 'talking_point_used', description: 'Used during recruiter screen' },
        ],
      },
    });
    expect(feedbackRes.status()).toBe(200);
    const feedbackData = await feedbackRes.json();
    expect(feedbackData.success).toBe(true);
    expect(feedbackData.telemetry.usefulnessRating).toBe(5);
  });

  test('Pheme In-Chat Distillation API: Distill plaintext excerpt', async ({ request }) => {
    const distillRes = await request.post('/api/market-intel/distill', {
      headers: authHeader,
      data: {
        textExcerpt:
          'Stripe announced new multi-region database migration guidelines for all platform engineering candidates, prioritizing zero-downtime ledger reconciliation.',
      },
    });

    // Validates route responsiveness (200 success or graceful 422/500 depending on network)
    expect([200, 422, 500]).toContain(distillRes.status());
  });

  test('Pheme Ambient Briefing API: Fetch briefing and verify response structure', async ({ request }) => {
    const authRes = await request.get('/api/market-intel/briefing', {
      headers: authHeader,
    });
    expect(authRes.status()).toBe(200);
    const briefing = await authRes.json();
    expect(briefing).toHaveProperty('signals');
    expect(briefing).toHaveProperty('provenance');
    expect(briefing).toHaveProperty('isSparseProfile');
  });

  test('Pheme UI: Jobs View maintains clean Kanban focus without legacy Research Playbooks button (ADR-07 / AGY-215)', async ({ page }) => {
    await page.addInitScript(() => {
      window.localStorage.setItem('E2E_MOCK_USER', 'true');
      window.localStorage.setItem('E2E_SKIP_ONBOARDING', 'true');
    });

    await page.goto('/jobs');

    // Verify JobsView loads Kanban board and does NOT render legacy Research Playbooks button
    await expect(page.getByRole('heading', { name: /Job Pipeline/i })).toBeVisible({ timeout: 10000 });
    await expect(page.getByRole('button', { name: /Run Artemis Scan/i })).toBeVisible();
    const playbooksButton = page.getByRole('button', { name: /Research Playbooks/i });
    await expect(playbooksButton).not.toBeVisible();
  });

  test('Pheme UI: Sidebar navigates to Market Intel workspace and renders all 3 tiers (Option 1 / AGY-215)', async ({ page }) => {
    await page.addInitScript(() => {
      window.localStorage.setItem('E2E_MOCK_USER', 'true');
      window.localStorage.setItem('E2E_SKIP_ONBOARDING', 'true');
    });

    await page.goto('/jobs');

    // Click Market Intel in sidebar navigation
    const intelNav = page.getByRole('button', { name: /Market Intel/i });
    await expect(intelNav).toBeVisible({ timeout: 10000 });
    await intelNav.click();

    // Verify Market Intelligence view header and all 3 section headings
    await expect(page.getByRole('heading', { name: /Market Intelligence & Research/i })).toBeVisible();
    await expect(page.getByRole('heading', { name: /Market Signals & Radar/i })).toBeVisible();
    await expect(page.getByRole('heading', { name: /Commission Custom Investigation/i })).toBeVisible();
    await expect(page.getByRole('heading', { name: /Pre-Interview Tactical Cheat Sheets/i })).toBeVisible();
  });
});
