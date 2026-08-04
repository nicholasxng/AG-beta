// @vitest-environment node
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import { createApp } from '../../server';
import express from 'express';
import { http, HttpResponse } from 'msw';
import { server } from '../mocks/server';

process.env.NODE_ENV = 'test';

describe('Google Sheets Data Ingestion Integration', () => {
  let app: express.Express;

  beforeAll(async () => {
    app = await createApp();
  });

  afterAll(() => {
    // cleanup
  });

  it('should parse normalized job fields accurately from a Google Sheet', async () => {
    // We mock the googleapis response to simulate the structure of a live sheet response
    server.use(
      http.get('https://sheets.googleapis.com/v4/spreadsheets/*/values/*', () => {
        return HttpResponse.json({
          values: [
            [
              'Company',
              'Position',
              'Date',
              'Source',
              'Location',
              'Link',
              'Notes',
              'Status',
              'Contact',
              'Contact Info',
              'Process',
            ],
            [
              'Tech Corp',
              'Software Engineer',
              '2024-01-01',
              'LinkedIn',
              'Remote',
              'https://techcorp.com',
              '',
              '',
              '',
              '',
              'x',
            ],
            ['Mock Inc', 'Frontend Dev', '2024-01-02', 'Direct', 'NY', 'https://mock.com', '', '', '', '', ''], // should be ignored
          ],
        });
      }),
    );

    const payload = {
      sheetId: 'mock-sheet-id',
      accessToken: 'mock-access-token',
    };

    const res = await request(app).post('/api/sheets/jobs').send(payload).set('Accept', 'application/json');

    expect(res.status).toBe(200);
    const body = res.body;
    expect(body.jobs).toBeDefined();

    // Should filter only the 'x' row
    expect(body.jobs.length).toBe(1);

    const parsedJob = body.jobs[0];
    // Check normalized output
    expect(parsedJob.company).toBe('Tech Corp');
    expect(parsedJob.title).toBe('Software Engineer');
    expect(parsedJob.link).toBe('https://techcorp.com');
  });
});
