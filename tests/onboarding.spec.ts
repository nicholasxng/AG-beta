import { test, expect } from '@playwright/test';

test.describe('Onboarding Modal E2E', () => {
  test('clicks through all steps of the onboarding modal', async ({ page }) => {
    // Inject the mock user flag into localStorage before page load
    await page.addInitScript(() => {
      localStorage.setItem('E2E_MOCK_USER', 'true');
    });

    // Navigate to the app (which will now auto-login the mock user)
    await page.goto('/');

    // Wait for the modal to appear
    await expect(page.getByRole('dialog')).toBeVisible();

    // Step 1
    await expect(page.getByText('Ingest your job lead')).toBeVisible();
    await expect(page.getByText('Getting Started (1/5)')).toBeVisible();
    
    // We add a tiny delay between clicks for the video to look more human
    await page.waitForTimeout(500);
    await page.getByRole('button', { name: 'Next' }).click();

    // Step 2
    await expect(page.getByText('Download your resume')).toBeVisible();
    await expect(page.getByText('Getting Started (2/5)')).toBeVisible();
    await page.waitForTimeout(500);
    await page.getByRole('button', { name: 'Next' }).click();

    // Step 3
    await expect(page.getByText('Feedback pros and cons')).toBeVisible();
    await expect(page.getByText('Getting Started (3/5)')).toBeVisible();
    await page.waitForTimeout(500);
    await page.getByRole('button', { name: 'Next' }).click();

    // Step 4
    await expect(page.getByText('Edit your resume')).toBeVisible();
    await expect(page.getByText('Getting Started (4/5)')).toBeVisible();
    await page.waitForTimeout(500);
    await page.getByRole('button', { name: 'Next' }).click();

    // Step 5
    await expect(page.getByText('Apply for you')).toBeVisible();
    await expect(page.getByText('Getting Started (5/5)')).toBeVisible();
    await page.waitForTimeout(500);

    // Final click should close the modal
    await page.getByRole('button', { name: 'Get Started' }).click();

    // Verify modal is closed
    await expect(page.getByRole('dialog')).toBeHidden();
    
    // Hold for a moment to let the final frame render in the video
    await page.waitForTimeout(1000);
  });
});
