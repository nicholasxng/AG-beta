// @vitest-environment node
import http from 'http';
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
// Ensure the current environment is explicitly set to test before imports
process.env.NODE_ENV = 'test';
import { createApp } from '../../../server';
import express from 'express';

describe('Workflow Express API Integration', () => {
  let app: express.Express;
  let server: http.Server;

  beforeAll(async () => {
    app = await createApp();
    await new Promise<void>((resolve) => {
      server = app.listen(0, '127.0.0.1', () => resolve());
    });
  });

  afterAll(async () => {
    if (server) {
      await new Promise<void>((resolve) => {
        server.close(() => resolve());
      });
    }
  });

  it('GET /api/health should return ok', async () => {
    const res = await request(server).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ status: 'ok' });
  });

  it.skip('POST /api/workflow/start should execute effectively and stream results without mocking', async () => {
    const payload = {
      background: 'I am a skilled software engineer.',
      jobs: [{ title: 'Frontend Developer', company: 'TestCorp', link: '' }],
      llmConfig: {
        fallbackModel: 'oc-fallback-model',
      },
      thread_id: 'test-thread-id-123',
    };

    const res = await request(server)
      .post('/api/workflow/start?stream=true')
      .send(payload)
      .set('Accept', 'text/event-stream');

    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toContain('text/event-stream');

    // Assessment uses structured JSON output (non-streaming) so we only
    // expect the final 'done' event, not intermediate 'chunk' events.
    expect(res.text).toContain('data: {"type":"done"');
  }, 15000); // give it up to 15s since it might call the actual LLM
});
