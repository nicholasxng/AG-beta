import { describe, it, expect, vi } from 'vitest';
import { readJobOpportunities } from './sheets';
import { google } from 'googleapis';

const mockGet = vi.fn();

vi.mock('googleapis', () => ({
  google: {
    auth: {
      OAuth2: class {
        setCredentials = vi.fn();
      },
    },
    sheets: vi.fn().mockImplementation(() => ({
      spreadsheets: {
        values: {
          get: mockGet,
        },
      },
    })),
  },
}));

describe('Google Sheets Jobs', () => {
  it('should parse jobs from sheets filtering column K', async () => {
    mockGet.mockResolvedValueOnce({
      data: {
        values: [
          [
            'Position',
            'Company',
            'Ignore1',
            'Ignore2',
            'Ignore3',
            'Link',
            'Ignore4',
            'Ignore5',
            'Ignore6',
            'Ignore7',
            'Approve',
          ],
          ['Software Engineer', 'Google', '', '', '', 'http://google.com', '', '', '', '', 'x'],
          ['Product Manager', 'Microsoft', '', '', '', 'http://microsoft.com', '', '', '', '', ''],
          ['Designer', 'Apple', '', '', '', 'http://apple.com', '', '', '', '', 'X'],
        ],
      },
    });

    const jobs = await readJobOpportunities('mock-sheet-id', 'mock-token');

    expect(jobs).toHaveLength(2);
    expect(jobs[0].title).toBe('Software Engineer');
    expect(jobs[0].company).toBe('Google');
    expect(jobs[0].link).toBe('http://google.com');
    // second one is Apple (X is handled via toLowerCase())
    expect(jobs[1].title).toBe('Designer');
    expect(jobs[1].company).toBe('Apple');
  });

  it('should return empty array when no rows', async () => {
    mockGet.mockResolvedValueOnce({
      data: {
        values: [],
      },
    });

    const jobs = await readJobOpportunities('mock-sheet-id', 'mock-token');
    expect(jobs).toEqual([]);
  });
});
