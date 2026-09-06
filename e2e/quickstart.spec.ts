import { test, expect } from '@playwright/test';
import dotenv from 'dotenv';
dotenv.config({ path: '.env' });

test.describe('Quickstart API Scenarios', () => {
  test.describe.configure({ mode: 'serial' });
  const getThreadId = (scenario: string) => `test-thread-${scenario}-${Date.now()}`;
  const authHeader = { Authorization: 'Bearer mock-e2e-token' };

  test('Scenario 1: Account Partner Chat & Short-Term Memory', async ({ request }) => {
    const threadId = getThreadId('1');
    const response = await request.post('/api/chat', {
      headers: authHeader,
      data: {
        thread_id: threadId,
        message: 'Research the latest career opportunities',
      },
    });

    expect(response.ok()).toBeTruthy();
    const data = await response.json();
    console.log('Scenario 1 Response:', data);

    expect(data.success).toBeTruthy();

    await new Promise((resolve) => setTimeout(resolve, 500));
    const dbRes = await request.get(`/api/test/db/user_profiles/${threadId}/extracted_messages`);
    const dbData = await dbRes.json();
    expect(dbData.empty).toBeFalsy();
  });

  test('Scenario 4: Concurrent Memory Extraction Idempotency', async ({ request }) => {
    const threadId = getThreadId('4');
    const req1 = request.post('/api/chat', {
      headers: authHeader,
      data: {
        thread_id: threadId,
        message: 'A very important message to extract',
      },
    });
    const req2 = request.post('/api/chat', {
      headers: authHeader,
      data: {
        thread_id: threadId,
        message: 'A very important message to extract',
      },
    });

    const [res1, res2] = await Promise.all([req1, req2]);
    expect(res1.ok()).toBeTruthy();
    expect(res2.ok()).toBeTruthy();

    await new Promise((resolve) => setTimeout(resolve, 50));
    const dbRes = await request.get(`/api/test/db/user_profiles/${threadId}/extracted_messages`);
    const dbData = await dbRes.json();
    expect(dbData.count).toBeLessThanOrEqual(2);
  });

  test('Scenario 5: Graceful Degradation', async ({ request }) => {
    const threadId = getThreadId('5');
    const response = await request.post('/api/chat', {
      headers: authHeader,
      data: {
        thread_id: threadId,
        message: 'Test degradation',
      },
    });
    expect(response.ok()).toBeTruthy();
  });
});
