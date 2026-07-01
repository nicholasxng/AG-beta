import { test, expect } from '@playwright/test';
import path from 'path';

test.describe('Onboarding Flow (User Story 1)', () => {
  test('User can upload a resume and see their profile canvas', async ({ page }) => {
    test.setTimeout(90000); // 90s timeout for this test to account for LLM processing
    // 1. Bypass authentication using the built-in mock flag
    await page.addInitScript(() => {
      window.localStorage.setItem('E2E_MOCK_USER', 'true');
    });

    // 2. Open the application
    await page.goto('/');

    // 3. Assert the Welcome Step is visible
    await expect(page.getByText(/Hey I'm Jack/i)).toBeVisible();
    await page.getByRole('button', { name: /Get started/i }).click();

    // 4. Intent Step
    await expect(page.getByText('What would you like help with?')).toBeVisible();
    await page.getByRole('button', { name: 'Find a new role' }).click();
    await page.getByRole('button', { name: 'Next' }).click();
    
    // 5. Upload Step
    await expect(page.getByText('Got a resume to hand?')).toBeVisible();
    
    // Upload the real PDF file
    const fileChooserPromise = page.waitForEvent('filechooser');
    await page.getByRole('button', { name: 'Upload CV' }).click();
    const fileChooser = await fileChooserPromise;
    
    // Use the fixture PDF
    await fileChooser.setFiles(path.resolve('e2e/fixtures/test-resume.pdf'));

    // 6. Assert that the loading state appears
    await expect(page.getByText('Getting everything ready...')).toBeVisible();

    // 7. Voicemail Step (wait up to 60s for Gemini extraction + 1s UX delay)
    await expect(page.getByText('You have a new voicemail from Jack!')).toBeVisible({ timeout: 60000 });
    await page.getByRole('button', { name: /or continue in chat/i }).click();

    // 8. Assert that the UI navigates to the "Account Partner" tab and chat starts
    await expect(page.getByText(/Hello! I've successfully extracted your profile/i)).toBeVisible({ timeout: 5000 });
  });

  test('User can skip resume upload and proceed to onboarding manually', async ({ page }) => {
    await page.addInitScript(() => {
      window.localStorage.setItem('E2E_MOCK_USER', 'true');
    });

    await page.goto('/');

    await expect(page.getByText(/Hey I'm Jack/i)).toBeVisible();
    await page.getByRole('button', { name: /Get started/i }).click();

    await expect(page.getByText('What would you like help with?')).toBeVisible();
    await page.getByRole('button', { name: 'Not sure yet' }).click();
    await page.getByRole('button', { name: 'Next' }).click();
    
    await expect(page.getByText('Got a resume to hand?')).toBeVisible();
    
    // Click 'Skip for now'
    await page.getByRole('button', { name: 'Skip for now' }).click();

    // Should go straight to dashboard/chat since there's no LLM extraction time
    await expect(page.getByText(/Hello! I've successfully extracted your profile/i)).toBeVisible({ timeout: 5000 });
  });
});
