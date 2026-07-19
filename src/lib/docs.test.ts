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

  // Tests: Error paths for Google Docs API
  it('should handle errors when reading a document', async () => {
    const error = new Error('API Error');
    mockDocsGet.mockRejectedValueOnce(error);
    const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    await expect(readGoogleDoc('doc1', 'token1')).rejects.toThrow('API Error');
    expect(consoleSpy).toHaveBeenCalledWith('Error reading Google Doc:', error);
    consoleSpy.mockRestore();
  });

  it('should handle missing content when reading a document', async () => {
    mockDocsGet.mockResolvedValueOnce({
      data: {
        body: {} // No content array
      }
    });

    const text = await readGoogleDoc('doc1', 'token1');
    expect(text).toBe('');
  });

  it('should extract text from a google doc with tables and table of contents', async () => {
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
                                { textRun: { content: "Cell 1 " } }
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
                        { textRun: { content: "TOC 1" } }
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
    expect(text).toBe('Cell 1 TOC 1');
  });

  it('should handle errors when creating a document', async () => {
    const error = new Error('Create API Error');
    mockDocsCreate.mockRejectedValueOnce(error);
    const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    await expect(createGoogleDoc('Title', 'Content', 'token1')).rejects.toThrow('Create API Error');
    expect(consoleSpy).toHaveBeenCalledWith('Error creating Google Doc:', error);
    consoleSpy.mockRestore();
  });

  it('should handle missing documentId when creating a document', async () => {
    mockDocsCreate.mockResolvedValueOnce({
      data: {} // No documentId
    });
    const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    await expect(createGoogleDoc('Title', 'Content', 'token1')).rejects.toThrow('Failed to create Google Doc');
    consoleSpy.mockRestore();
  });
});
