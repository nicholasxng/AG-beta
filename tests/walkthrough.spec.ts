import { test, expect } from '@playwright/test';

test('record walkthrough of job search flow', async ({ page }) => {
  // Mock authentication
  await page.addInitScript(() => {
    window.localStorage.setItem('E2E_MOCK_USER', 'true');
  });

  // Navigate to the app
  await page.goto('http://localhost:3000');

  // We need to mock the /api/sheets/jobs endpoint so that it returns more than 5 jobs.
  await page.route('/api/sheets/jobs', async (route) => {
    const jobs = Array.from({ length: 8 }).map((_, i) => ({
      title: `Software Engineer ${i + 1}`,
      company: `Tech Corp ${i + 1}`,
      link: `https://example.com/job/${i + 1}`,
      status: 'x'
    }));
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ jobs }),
    });
  });

  // Mock models endpoint
  await page.route('/api/models', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        models: [
          { name: "gemini-3.5-flash", displayName: "Gemini 3.5 Flash" }
        ]
      })
    });
  });

  // Wait a moment, then dismiss the onboarding modal
  await page.waitForTimeout(500);
  // Wait for the modal and click close
  const closeBtn = page.getByRole('button', { name: 'Close' });
  try {
    await closeBtn.waitFor({ state: 'visible', timeout: 5000 });
    await closeBtn.click();
  } catch (e) {
    // Modal might not appear, ignore
  }

  // Enter sheet ID to trigger job fetch
  const sheetInput = page.getByPlaceholder('e.g. 1a2b3c4d5e6f7g8h9i0j...');
  await sheetInput.fill('dummy-sheet-id');

  // Click Update to fetch jobs
  const updateBtn = page.getByRole('button', { name: /Update/i });
  await updateBtn.click();

  // Wait for the New Opportunities to appear
  await expect(page.getByText('New Opportunities (8)')).toBeVisible();

  // We should see 5 jobs initially
  await expect(page.getByText('Software Engineer 1')).toBeVisible();
  await expect(page.getByText('Software Engineer 5')).toBeVisible();
  
  // Software Engineer 6 should NOT be visible yet
  await expect(page.getByText('Software Engineer 6')).not.toBeVisible();

  // Check that the Load More button is visible
  const loadMoreBtn = page.getByRole('button', { name: /Load More/i });
  await expect(loadMoreBtn).toBeVisible();
  await expect(page.getByText('Load More (3 remaining)')).toBeVisible();

  // Wait a second for dramatic effect in video
  await page.waitForTimeout(1000);

  // Click Load More
  await loadMoreBtn.click();

  // Now we should see the 6th job
  await expect(page.getByText('Software Engineer 6')).toBeVisible();
  await expect(page.getByText('Software Engineer 8')).toBeVisible();

  // The Load More button should be gone
  await expect(loadMoreBtn).not.toBeVisible();

  // Wait a moment at the end
  await page.waitForTimeout(2000);
});
