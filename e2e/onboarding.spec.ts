import { test, expect } from '@playwright/test';
import path from 'path';

test.describe('Onboarding Flow (User Story 1)', () => {
  test('User can upload a resume and see their profile canvas', async ({ page }) => {
    test.setTimeout(90000); // 90s budget: local-first PDF extraction is <15s end-to-end (SC-001) across two uploads + chat turns
    // 1. Bypass authentication using the built-in mock flag
    await page.addInitScript(() => {
      window.localStorage.setItem('E2E_MOCK_USER', 'true');
    });

    // Mock Firebase Storage upload
    await page.route('https://firebasestorage.googleapis.com/v0/b/**', async (route) => {
      const request = route.request();
      if (request.method() === 'POST' || request.method() === 'PUT') {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          headers: {
            'Access-Control-Allow-Origin': '*',
            'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
          },
          body: JSON.stringify({
            name: 'mock-resume.pdf',
            bucket: 'mock-bucket',
            generation: '1612345678901234',
            metageneration: '1',
            contentType: 'application/pdf',
            timeCreated: '2021-02-03T12:34:56.789Z',
            updated: '2021-02-03T12:34:56.789Z',
            storageClass: 'STANDARD',
            size: '12345',
            md5Hash: 'mock-md5',
            contentEncoding: 'identity',
            contentDisposition: "inline; filename*=utf-8''mock-resume.pdf",
            crc32c: 'mock-crc',
            etag: 'mock-etag',
            downloadTokens: 'mock-token',
          }),
        });
      } else if (request.method() === 'GET') {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          headers: {
            'Access-Control-Allow-Origin': '*',
          },
          body: JSON.stringify({
            downloadTokens: 'mock-token',
          }),
        });
      } else if (request.method() === 'OPTIONS') {
        await route.fulfill({
          status: 204,
          headers: {
            'Access-Control-Allow-Origin': '*',
            'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
            'Access-Control-Allow-Headers': '*',
          },
        });
      } else {
        await route.continue();
      }
    });

    // 2. Open the application
    await page.goto('/');

    // 3. Assert the Welcome Step is visible
    await expect(page.getByText(/Hey I'm Atlas/i)).toBeVisible();
    await page.getByRole('button', { name: /Get started/i }).click();

    // 4. Intent Step
    await expect(page.getByText('What would you like help with?')).toBeVisible();
    await page.getByRole('button', { name: 'Find a new role' }).click();
    await page.getByRole('button', { name: 'Next' }).click();

    // 5. Upload Step
    await expect(page.getByText('Got a resume to hand?')).toBeVisible();

    // PDF-only upload contract (spec Assumption #3 / FR-004)
    await expect(page.getByText('Choose or drag PDF file')).toBeVisible();
    await expect(page.locator('input[type="file"][accept=".pdf,application/pdf"]').first()).toBeAttached();

    // Upload the real PDF file
    const fileChooserPromise = page.waitForEvent('filechooser');
    await page.getByRole('button', { name: 'Upload CV' }).click();
    const fileChooser = await fileChooserPromise;

    // Use the fixture PDF
    await fileChooser.setFiles(path.resolve('e2e/fixtures/test-resume.pdf'));

    // 6. Assert that the loading state appears
    await expect(page.getByText('Getting everything ready...')).toBeVisible();

    // 7. Voicemail Step (wait up to 30s: local-first extraction + 1s UX delay per SC-001)
    await expect(page.getByText('You have a new voicemail from Atlas!')).toBeVisible({ timeout: 30000 });
    await page.getByRole('button', { name: /or continue in chat/i }).click();

    // 8. Assert that the UI navigates to the "Account Partner" tab and chat starts
    // Wait for the AI's first message to appear (LLM response takes a few seconds)
    await expect(page.getByPlaceholder(/Ask Atlas anything.../i)).toBeVisible({ timeout: 15000 });
    await expect(page.locator('.markdown-body, .whitespace-pre-wrap')).toBeVisible();

    // --- AGY-72: Replace Resume Flow ---

    // 9. Go to Profile Tab
    await page.getByText('Profile', { exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Profile', exact: true })).toBeVisible();

    // 10. Switch to Editor Tab
    await page.getByRole('button', { name: 'Editor' }).click();
    await expect(page.getByText('Raw JSON Profile Data')).toBeVisible();

    // 11. Upload updated resume
    const newFileChooserPromise = page.waitForEvent('filechooser');
    await page.getByRole('button', { name: 'Upload New Resume' }).click();
    const newFileChooser = await newFileChooserPromise;
    await newFileChooser.setFiles(path.resolve('e2e/fixtures/test_resume_update_version.pdf'));

    // Wait for the upload to complete
    await expect(page.getByRole('button', { name: 'Uploading...' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Upload New Resume' })).toBeVisible({ timeout: 30000 }); // Wait for it to revert from Uploading...

    // 12. Go back to Partner tab to verify system message
    await page.getByText('Partner', { exact: true }).click();
    // Verify system message or just any message indicating success
    await expect(page.locator('.markdown-body, .whitespace-pre-wrap').last()).toContainText(/I've received your updated resume/i, {
      timeout: 10000,
    });
  });

  test('User can skip resume upload and proceed to onboarding manually', async ({ page }) => {
    await page.addInitScript(() => {
      window.localStorage.setItem('E2E_MOCK_USER', 'true');
    });

    // Mock Firebase Storage upload
    await page.route('https://firebasestorage.googleapis.com/v0/b/**', async (route) => {
      const request = route.request();
      if (request.method() === 'POST') {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            name: 'mock-resume.pdf',
            bucket: 'mock-bucket',
            generation: '1612345678901234',
            metageneration: '1',
            contentType: 'application/pdf',
            timeCreated: '2021-02-03T12:34:56.789Z',
            updated: '2021-02-03T12:34:56.789Z',
            storageClass: 'STANDARD',
            size: '12345',
            md5Hash: 'mock-md5',
            contentEncoding: 'identity',
            contentDisposition: "inline; filename*=utf-8''mock-resume.pdf",
            crc32c: 'mock-crc',
            etag: 'mock-etag',
            downloadTokens: 'mock-token',
          }),
        });
      } else if (request.method() === 'GET') {
        // Handle getDownloadURL mock
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            downloadTokens: 'mock-token',
          }),
        });
      } else {
        await route.continue();
      }
    });

    await page.goto('/');

    await expect(page.getByText(/Hey I'm Atlas/i)).toBeVisible();
    await page.getByRole('button', { name: /Get started/i }).click();

    await expect(page.getByText('What would you like help with?')).toBeVisible();
    await page.getByRole('button', { name: 'Not sure yet' }).click();
    await page.getByRole('button', { name: 'Next' }).click();

    await expect(page.getByText('Got a resume to hand?')).toBeVisible();

    // Click 'Skip for now'
    await page.getByRole('button', { name: 'Skip for now' }).click();

    // Should go straight to dashboard/chat since there's no LLM extraction time
    await expect(page.getByPlaceholder(/Ask Atlas anything.../i)).toBeVisible({ timeout: 15000 });
    // Wait for the AI's first message bubble to appear (either loading or text)
    await expect(page.locator('.markdown-body, .whitespace-pre-wrap')).toBeVisible({ timeout: 15000 });
  });

  test('User sees a manual-entry warning for an unreadable PDF', async ({ page }) => {
    await page.addInitScript(() => {
      window.localStorage.setItem('E2E_MOCK_USER', 'true');
    });

    // Mock Firebase Storage upload with an unreadable-document token
    await page.route('https://firebasestorage.googleapis.com/v0/b/**', async (route) => {
      const request = route.request();
      if (request.method() === 'POST' || request.method() === 'PUT') {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          headers: {
            'Access-Control-Allow-Origin': '*',
            'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
          },
          body: JSON.stringify({
            name: 'mock-resume.pdf',
            bucket: 'mock-bucket',
            generation: '1612345678901234',
            metageneration: '1',
            contentType: 'application/pdf',
            timeCreated: '2021-02-03T12:34:56.789Z',
            updated: '2021-02-03T12:34:56.789Z',
            storageClass: 'STANDARD',
            size: '12345',
            md5Hash: 'mock-md5',
            contentEncoding: 'identity',
            contentDisposition: "inline; filename*=utf-8''mock-resume.pdf",
            crc32c: 'mock-crc',
            etag: 'mock-etag',
            downloadTokens: 'mock-unreadable',
          }),
        });
      } else if (request.method() === 'GET') {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          headers: { 'Access-Control-Allow-Origin': '*' },
          body: JSON.stringify({ downloadTokens: 'mock-unreadable' }),
        });
      } else if (request.method() === 'OPTIONS') {
        await route.fulfill({
          status: 204,
          headers: {
            'Access-Control-Allow-Origin': '*',
            'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
            'Access-Control-Allow-Headers': '*',
          },
        });
      } else {
        await route.continue();
      }
    });

    await page.goto('/');
    await expect(page.getByText(/Hey I'm Atlas/i)).toBeVisible();
    await page.getByRole('button', { name: /Get started/i }).click();

    await expect(page.getByText('What would you like help with?')).toBeVisible();
    await page.getByRole('button', { name: 'Find a new role' }).click();
    await page.getByRole('button', { name: 'Next' }).click();

    await expect(page.getByText('Got a resume to hand?')).toBeVisible();
    const fileChooserPromise = page.waitForEvent('filechooser');
    await page.getByRole('button', { name: 'Upload CV' }).click();
    const fileChooser = await fileChooserPromise;
    await fileChooser.setFiles(path.resolve('e2e/fixtures/test-resume.pdf'));

    // Unreadable PDF -> 200 PENDING + manual-entry warning (FR-008/FR-009)
    await expect(page.getByText(/This PDF appears to be a scan/i)).toBeVisible({ timeout: 30000 });
    await expect(page.getByRole('button', { name: 'Enter Manually' })).toBeVisible();

    // The candidate stays in the onboarding flow and can continue manually.
    await page.getByRole('button', { name: 'Enter Manually' }).click();
    await expect(page.getByPlaceholder(/Ask Atlas anything.../i)).toBeVisible({ timeout: 15000 });
  });
});
