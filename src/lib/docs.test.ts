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

  it('should return empty string if body content is missing', async () => {
    mockDocsGet.mockResolvedValueOnce({
      data: {
        body: {}
      }
    });

    const text = await readGoogleDoc('doc1', 'token1');
    expect(text).toBe('');
  });

  it('should throw error when reading a document fails', async () => {
    const error = new Error('Read failed');
    mockDocsGet.mockRejectedValueOnce(error);

    await expect(readGoogleDoc('doc1', 'token1')).rejects.toThrow('Read failed');
  });

  it('should throw error when creating a document fails', async () => {
    const error = new Error('Create failed');
    mockDocsCreate.mockRejectedValueOnce(error);

    await expect(createGoogleDoc('My Title', 'My Markdown', 'token1')).rejects.toThrow('Create failed');
  });

  it('should throw error when document id is not returned upon creation', async () => {
    mockDocsCreate.mockResolvedValueOnce({
      data: {}
    });

    await expect(createGoogleDoc('My Title', 'My Markdown', 'token1')).rejects.toThrow('Failed to create Google Doc');
  });

  it('should extract text from a google doc containing tables and tableOfContents', async () => {
    mockDocsGet.mockResolvedValueOnce({
      data: {
        body: {
          content: [
            {
              table: {
                tableRows: [
                  {
                    tableCells: [
                      {
                        content: [
                          {
                            paragraph: {
                              elements: [
                                { textRun: { content: "Table cell content" } }
                              ]
                            }
                          }
                        ]
                      }
                    ]
                  }
                ]
              }
            },
            {
              tableOfContents: {
                content: [
                  {
                    paragraph: {
                      elements: [
                        { textRun: { content: "TOC content" } }
                      ]
                    }
                  }
                ]
              }
            }
          ]
        }
      }
    });

    const text = await readGoogleDoc('doc1', 'token1');
    expect(text).toBe('Table cell contentTOC content');
  });
});
