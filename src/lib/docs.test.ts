import { describe, it, expect, vi } from 'vitest';
import { readGoogleDoc, createGoogleDoc } from './docs';
import { google } from 'googleapis';

const mockDocsGet = vi.fn();
const mockDocsCreate = vi.fn();
const mockDocsBatchUpdate = vi.fn();

vi.mock('googleapis', () => ({
  google: {
    auth: {
      OAuth2: class {
        setCredentials = vi.fn();
      },
    },
    docs: vi.fn().mockImplementation(() => ({
      documents: {
        get: mockDocsGet,
        create: mockDocsCreate,
        batchUpdate: mockDocsBatchUpdate,
      },
    })),
    drive: vi.fn().mockImplementation(() => ({})),
  },
}));

describe('Google Docs API', () => {
  it('should extract text from a google doc', async () => {
    mockDocsGet.mockResolvedValueOnce({
      data: {
        body: {
          content: [
            {
              paragraph: {
                elements: [
                  { textRun: { content: "Resume content " } },
                  { textRun: { content: "here." } }
                ]
              }
            }
          ]
        }
      }
    });

    const text = await readGoogleDoc('doc1', 'token1');
    expect(text).toBe('Resume content here.');
  });

  it('should create and populate a new document', async () => {
    mockDocsCreate.mockResolvedValueOnce({
      data: { documentId: 'new-doc-123' }
    });
    mockDocsBatchUpdate.mockResolvedValueOnce({});

    const docId = await createGoogleDoc('My Title', 'My Markdown', 'token1');
    
    expect(mockDocsCreate).toHaveBeenCalled();
    expect(mockDocsBatchUpdate).toHaveBeenCalled();
    expect(docId).toBe('new-doc-123');
  });
});
