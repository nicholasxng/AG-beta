import { test, expect } from '@playwright/test';
import path from 'path';

test.describe('Meet & Greet Flow (User Story 2)', () => {
  test('User can complete onboarding and chat with the Account Partner via SSE', async ({ page }) => {
    test.setTimeout(90000);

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
      }
    });

    // 2. Mock the SSE stream endpoint
    await page.route('**/api/onboarding/stream/*', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'text/event-stream',
        headers: {
          'Cache-Control': 'no-cache',
          Connection: 'keep-alive',
        },
        body:
          `data: ${JSON.stringify({ type: 'chunk', text: 'Hello! I am your Account Partner. ' })}\n\n` +
          `data: ${JSON.stringify({ type: 'chunk', text: "Let's verify your profile." })}\n\n` +
          `data: ${JSON.stringify({ type: 'done', result: { status: 'VERIFYING' } })}\n\n`,
      });
    });

    // 3. Mock the message sending endpoint
    await page.route('**/api/onboarding/message/*', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ success: true, threadId: 'mock-thread-123' }),
      });
    });

    // 4. Open the application
    await page.goto('/');

    // 5. Complete the Onboarding flow (Welcome -> Intent -> Upload CV)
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

    // Wait for the voicemail/onboarding completion step
    await expect(page.getByText('You have a new voicemail from Atlas!')).toBeVisible({ timeout: 60000 });
    await page.getByRole('button', { name: /or continue in chat/i }).click();

    // 6. Navigate to the Coaching/Partner View (which houses the chat interface)
    await page.click('text=Partner');

    // 7. Verify that the chat input area is visible
    const chatInput = page.getByPlaceholder('Ask Atlas anything...');
    await expect(chatInput).toBeVisible();

    // 8. Type and send a message to the Account Partner
    await chatInput.fill("The experience looks correct, let's proceed.");
    await chatInput.press('Enter');

    // 9. Verify the user's message appears in the chat
    await expect(page.getByText("The experience looks correct, let's proceed.")).toBeVisible();
  });
});
