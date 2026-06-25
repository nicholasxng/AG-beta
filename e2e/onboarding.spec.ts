import { test, expect } from '@playwright/test';
import path from 'path';

test.describe('Onboarding Flow (User Story 1)', () => {
  test('User can upload a resume and see their profile canvas', async ({ page }) => {
    // 1. Bypass authentication using the built-in mock flag
    await page.addInitScript(() => {
      window.localStorage.setItem('E2E_MOCK_USER', 'true');
    });

    // 2. Open the application
    await page.goto('/');

    // 3. Assert the Onboarding Modal is visible
    await expect(page.getByText('Getting Started')).toBeVisible();

    // 4. Click through the onboarding slides
    await expect(page.getByRole('heading', { name: 'Ingest your job lead' })).toBeVisible();
    await page.getByRole('button', { name: 'Next' }).click();
    
    await expect(page.getByRole('heading', { name: 'Download your resume' })).toBeVisible();
    await page.getByRole('button', { name: 'Next' }).click();
    
    await expect(page.getByRole('heading', { name: 'Feedback pros and cons' })).toBeVisible();
    await page.getByRole('button', { name: 'Next' }).click();
    
    await expect(page.getByRole('heading', { name: 'Edit your resume' })).toBeVisible();
    await page.getByRole('button', { name: 'Next' }).click();
    
    await expect(page.getByRole('heading', { name: 'Apply for you' })).toBeVisible();
    
    // 5. Upload the real PDF file
    const fileChooserPromise = page.waitForEvent('filechooser');
    await page.getByRole('button', { name: 'Upload Resume to Begin' }).click();
    const fileChooser = await fileChooserPromise;
    
    // Use the fixture PDF
    await fileChooser.setFiles(path.resolve('e2e/fixtures/test-resume.pdf'));

    // 6. Assert that the loading state appears
    await expect(page.getByText('Uploading & Analyzing...')).toBeVisible();

    // 7. Assert that the modal successfully closes
    // Gemini extraction takes a while, so give it up to 20 seconds.
    await expect(page.getByText('Getting Started')).toBeHidden({ timeout: 20000 });

    // 8. Assert that the UI navigates to the "Account Partner" tab
    await expect(page.getByText("I've successfully extracted your profile")).toBeVisible({ timeout: 5000 });
  });
});
