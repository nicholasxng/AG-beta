import http from 'http';
import { describe, it, expect, vi, beforeAll, afterAll, beforeEach } from 'vitest';
import request from 'supertest';
import express from 'express';
import onboardingRoutes, { formatProfileForClient } from './onboarding';

const { mockWorkflow } = vi.hoisted(() => {
  const mock = {
    invoke: vi.fn().mockResolvedValue({
      profile: {
        experience: 'Mocked experience extracted from test.',
        skills: ['JavaScript', 'TypeScript'],
      },
    }),
    getState: vi.fn().mockResolvedValue({
      values: {
        profile: {
          experience: 'Old experience',
          skills: ['Old skill'],
        },
      },
    }),
    updateState: vi.fn().mockResolvedValue(undefined),
  };
  return { mockWorkflow: mock };
});

// Mock the LangGraph workflow so we don't actually hit the Gemini API during integration tests
vi.mock('../agents/onboardingWorkflow', () => ({
  AccountPartnerWorkflow: mockWorkflow,
  createOnboardingWorkflow: vi.fn().mockReturnValue(mockWorkflow),
  performSmartMerge: vi.fn().mockResolvedValue({
    experience: 'New merged experience',
    skills: ['New merged skill'],
  }),
}));

vi.mock('./memoryService', () => ({
  MemoryService: {
    search: vi.fn().mockResolvedValue(''),
    add: vi.fn().mockResolvedValue(undefined),
    getCareerMemories: vi.fn().mockResolvedValue([]),
  },
}));

const { mockPdfGetText, mockPdfDestroy } = vi.hoisted(() => {
  return {
    mockPdfGetText: vi.fn(),
    mockPdfDestroy: vi.fn(),
  };
});

const { mockPhemeService } = vi.hoisted(() => {
  return {
    mockPhemeService: {
      commissionMission: vi.fn().mockResolvedValue({ missionId: 'msn-test', acknowledgedMessage: 'Queued' }),
      getDossierForTopicOrEntity: vi.fn().mockResolvedValue(null),
    },
  };
});

vi.mock('../agents/market-pulse/phemeService', () => ({
  phemeService: mockPhemeService,
  PhemeService: class {
    commissionMission = mockPhemeService.commissionMission;
    getDossierForTopicOrEntity = mockPhemeService.getDossierForTopicOrEntity;
  },
}));

// Local PDF extraction is the only resume-extraction path (AGY-342 FR-007).
vi.mock('pdf-parse', () => {
  class MockPDFParse {
    constructor(_opts: unknown) {}
    getText = mockPdfGetText;
    destroy = mockPdfDestroy;
  }
  return { PDFParse: MockPDFParse };
});

// Mock the Firebase Admin SDK functions
vi.mock('./lib/firestore-admin', () => {
  const batchMock = {
    delete: vi.fn(),
    commit: vi.fn().mockResolvedValue(undefined),
  };
  return {
    adminAuth: {
      verifyIdToken: vi.fn().mockResolvedValue({ uid: 'test-user' }),
    },
    saveChatMessageAdmin: vi.fn().mockResolvedValue(undefined),
    getChatHistoryAdmin: vi.fn().mockResolvedValue([]),
    adminDb: {
      collection: vi.fn().mockReturnValue({
        doc: vi.fn().mockReturnValue({
          get: vi.fn().mockResolvedValue({ exists: false, data: () => null }),
          set: vi.fn().mockResolvedValue(undefined),
          delete: vi.fn().mockResolvedValue(undefined),
        }),
        where: vi.fn().mockReturnValue({
          get: vi.fn().mockResolvedValue({
            empty: false,
            size: 1,
            docs: [{ ref: 'ref1' }],
          }),
        }),
      }),
      doc: vi.fn().mockReturnValue({
        get: vi.fn().mockResolvedValue({
          exists: true,
          data: () => ({
            articles: [
              {
                id: 'art-1',
                headline: 'AI Labs Restructure TPM Teams',
                url: 'https://arstechnica.com/ai/tpm-teams',
                source: 'arstechnica.com',
                publishedDate: '2026-10-30T12:00:00.000Z',
                excerpt: 'AI labs are hiring infrastructure TPMs.',
                whyPicked: 'Matches your Senior Infrastructure TPM focus.',
              },
            ],
          }),
        }),
      }),
      recursiveDelete: vi.fn().mockResolvedValue(undefined),
      batch: vi.fn().mockReturnValue(batchMock),
    },
    adminStorage: {
      bucket: vi.fn().mockReturnValue({
        getFiles: vi.fn().mockResolvedValue([[{ delete: vi.fn().mockResolvedValue(undefined) }]]),
        file: vi.fn().mockReturnValue({
          exists: vi.fn().mockResolvedValue([true]),
          getMetadata: vi.fn().mockResolvedValue([{ contentType: 'application/pdf' }]),
          download: vi.fn().mockResolvedValue([Buffer.from('mock resume bytes')]),
          delete: vi.fn().mockResolvedValue(undefined),
        }),
      }),
    },
  };
});
let app: express.Express;
let server: http.Server;

const RESUME_SHAPED_TEXT = `Nicholas Ng
nick.ng@example.com | +64 21 123 4567 | linkedin.com/in/nicholas
Senior Software Engineer
April 2025 - Present
- Built distributed systems for payments
Engineering Manager
2019 - 2022
- Led a team of eight engineers`;

const BOARD_MINUTES_TEXT = `Board Meeting Minutes
Acme Holdings — Board Meeting
Attendees: A. Smith, B. Jones
Contact the board secretary at secretary@acme-holdings.example
Financial Year 2024 - 2025
Financial Report
Approval of Minutes
Strategic Priorities
The committee discussed the annual budget at length.`;

describe('Onboarding API Routes (AGY-22)', () => {
  beforeAll(async () => {
    app = express();
    app.use(express.json());
    app.use('/api/onboarding', onboardingRoutes);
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

  beforeEach(async () => {
    vi.resetAllMocks();

    process.env.NODE_ENV = 'test';

    mockPdfGetText.mockReset();
    mockPdfGetText.mockResolvedValue({
      text: RESUME_SHAPED_TEXT,
    });
    mockPdfDestroy.mockReset();

    mockPhemeService.commissionMission.mockReset();
    mockPhemeService.commissionMission.mockResolvedValue({ missionId: 'msn-test', acknowledgedMessage: 'Queued' });
    mockPhemeService.getDossierForTopicOrEntity.mockReset();
    mockPhemeService.getDossierForTopicOrEntity.mockResolvedValue(null);

    const { adminAuth, getChatHistoryAdmin, adminDb, adminStorage } = await import('./lib/firestore-admin');
    vi.mocked(adminAuth.verifyIdToken).mockReset();
    vi.mocked(adminAuth.verifyIdToken).mockResolvedValue({ uid: 'test-user' } as any);
    vi.mocked(getChatHistoryAdmin).mockReset();
    vi.mocked(getChatHistoryAdmin).mockResolvedValue([]);

    vi.mocked(adminStorage!.bucket).mockReset();
    vi.mocked(adminStorage!.bucket).mockReturnValue({
      getFiles: vi.fn().mockResolvedValue([[{ delete: vi.fn().mockResolvedValue(undefined) }]]),
      file: vi.fn().mockReturnValue({
        exists: vi.fn().mockResolvedValue([true]),
        getMetadata: vi.fn().mockResolvedValue([{ contentType: 'application/pdf' }]),
        download: vi.fn().mockResolvedValue([Buffer.from('mock resume bytes')]),
        delete: vi.fn().mockResolvedValue(undefined),
      }),
    } as any);

    vi.mocked(adminDb.collection).mockReset();
    vi.mocked(adminDb.collection).mockReturnValue({
      doc: vi.fn().mockReturnValue({
        get: vi.fn().mockResolvedValue({ exists: false, data: () => null }),
        set: vi.fn().mockResolvedValue(undefined),
        delete: vi.fn().mockResolvedValue(undefined),
      }),
      where: vi.fn().mockReturnValue({
        get: vi.fn().mockResolvedValue({
          empty: false,
          size: 1,
          docs: [{ ref: 'ref1' }],
        }),
      }),
    } as any);

    vi.mocked(adminDb.doc).mockReset();
    vi.mocked(adminDb.doc).mockReturnValue({
      get: vi.fn().mockResolvedValue({
        exists: true,
        data: () => ({
          articles: [
            {
              id: 'art-1',
              headline: 'AI Labs Restructure TPM Teams',
              url: 'https://arstechnica.com/ai/tpm-teams',
              source: 'arstechnica.com',
              publishedDate: '2026-10-30T12:00:00.000Z',
              excerpt: 'AI labs are hiring infrastructure TPMs.',
              whyPicked: 'Matches your Senior Infrastructure TPM focus.',
            },
          ],
          overflowArticles: [],
        }),
      }),
    } as any);

    vi.mocked(adminDb.recursiveDelete).mockReset();
    vi.mocked(adminDb.recursiveDelete).mockResolvedValue(undefined as any);
    const batchMock = {
      delete: vi.fn(),
      commit: vi.fn().mockResolvedValue(undefined),
    };
    vi.mocked(adminDb.batch).mockReset();
    vi.mocked(adminDb.batch).mockReturnValue(batchMock as any);

    const { createOnboardingWorkflow, performSmartMerge } = await import('../agents/onboardingWorkflow');
    vi.mocked(createOnboardingWorkflow).mockReturnValue(mockWorkflow as any);
    vi.mocked(performSmartMerge).mockResolvedValue({
      experience: 'New merged experience',
      skills: ['New merged skill'],
    });
    mockWorkflow.invoke.mockReset();
    mockWorkflow.invoke.mockResolvedValue({
      profile: {
        experience: 'Mocked experience extracted from test.',
        skills: ['JavaScript', 'TypeScript'],
      },
    });
    mockWorkflow.getState.mockReset();
    mockWorkflow.getState.mockResolvedValue({
      values: {
        profile: {
          experience: 'Old experience',
          skills: ['Old skill'],
        },
      },
    });
    mockWorkflow.updateState.mockReset();
    mockWorkflow.updateState.mockResolvedValue(undefined as any);

    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      arrayBuffer: () => Promise.resolve(new ArrayBuffer(8)),
    });
  });

  describe('POST /api/onboarding/upload', () => {
    it('should return 400 if no resumeStorageUrl is provided', async () => {
      const response = await request(server).post('/api/onboarding/upload').send({
        resumeId: 'resume-test-1', mimeType: 'application/pdf' });

      expect(response.status).toBe(400);
      expect(response.body).toEqual({ error: 'No resumeStorageUrl provided' });
    });

    it('should process a text file and return thread_id and profile strictly adhering to the JSON contract', async () => {
      global.fetch = vi.fn().mockResolvedValue({
        ok: true,
        arrayBuffer: () => Promise.resolve(new ArrayBuffer(8)),
      });

      const response = await request(server)
        .post('/api/onboarding/upload')
        .send({
        resumeId: 'resume-test-1', resumeStorageUrl: 'https://firebasestorage.local/resume.pdf', mimeType: 'application/pdf' });

      expect(response.status).toBe(200);

      // Verify strict JSON schema response contract
      expect(response.body).toHaveProperty('thread_id');
      expect(typeof response.body.thread_id).toBe('string');
      expect(response.body.thread_id).toMatch(/^thread-\d+$/);

      expect(response.body).toHaveProperty('profile');
      expect(typeof response.body.profile).toBe('object');
      expect(response.body.profile).toEqual({
        experience: [
          {
            id: '1',
            role: 'Extracted Experience',
            company: 'Analyzed from Resume',
            period: 'Past - Present',
            aiNote: 'Mocked experience extracted from test.',
          },
        ],
        skills: ['JavaScript', 'TypeScript'],
      });
    });
    it('should return 400 for unsupported mime type', async () => {
      const response = await request(server)
        .post('/api/onboarding/upload')
        .send({
        resumeId: 'resume-test-1', resumeStorageUrl: 'https://firebasestorage.local/resume.pdf', mimeType: 'image/png' });

      expect(response.status).toBe(400);
    });

    it('should return 400 for .docx uploads (PDF-only per spec Assumption #3)', async () => {
      const response = await request(server)
        .post('/api/onboarding/upload')
        .send({
        resumeId: 'resume-test-1',
          resumeStorageUrl: 'https://firebasestorage.local/resume.docx',
          mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        });

      expect(response.status).toBe(400);
      expect(response.body).toEqual({ error: 'Unsupported file type' });
    });

    it('should extract plain-text resumes locally without invoking any OCR path (FR-007)', async () => {
      const localText = `Jordan Lee
jordan.lee@example.com | +64 21 555 0199
Senior Software Engineer
April 2021 - Present
Engineering Manager
2017 - 2021`;
      const { adminStorage } = await import('./lib/firestore-admin');
      vi.mocked(adminStorage!.bucket).mockReturnValue({
        file: vi.fn().mockReturnValue({
          exists: vi.fn().mockResolvedValue([true]),
          getMetadata: vi.fn().mockResolvedValue([{ contentType: 'text/plain' }]),
          download: vi.fn().mockResolvedValue([Buffer.from(localText)]),
          delete: vi.fn().mockResolvedValue(undefined),
        }),
      } as any);

      const response = await request(server)
        .post('/api/onboarding/upload')
        .send({
        resumeId: 'resume-test-1', resumeStorageUrl: 'https://firebasestorage.local/resume.txt', mimeType: 'text/plain' });

      expect(response.status).toBe(200);
      expect(mockWorkflow.invoke).toHaveBeenCalled();
    });

    it('should keep the onboarding profile PENDING when the document is not a resume', async () => {
      const minutesText = `The 400 Association
Tuesday, May 27, 2025 - General Session Meeting Minutes
BOARD OF DIRECTORS MEETING
PRESIDENT: Jason Leung Present
VICE PRESIDENT: Eric Rosenkrantz Present
Financial Report
Approval of Minutes`;
      const textBuffer = Buffer.from(minutesText);
      global.fetch = vi.fn().mockResolvedValue({
        ok: true,
        arrayBuffer: () =>
          Promise.resolve(textBuffer.buffer.slice(textBuffer.byteOffset, textBuffer.byteOffset + textBuffer.length)),
      });

      const response = await request(server)
        .post('/api/onboarding/upload')
        .send({
        resumeId: 'resume-test-1', resumeStorageUrl: 'https://firebasestorage.local/minutes.txt', mimeType: 'text/plain' });

      expect(response.status).toBe(200);
      expect(response.body.profile).toEqual({ status: 'PENDING' });
      expect(response.body.extraction_warning).toMatch(/does not look like a resume/i);
      expect(mockWorkflow.invoke).not.toHaveBeenCalled();
    });

    it('should return 500 when the stored resume object cannot be read', async () => {
      const { adminStorage } = await import('./lib/firestore-admin');
      vi.mocked(adminStorage!.bucket).mockReturnValue({
        file: vi.fn().mockReturnValue({
          exists: vi.fn().mockResolvedValue([false]),
          getMetadata: vi.fn().mockResolvedValue([{}]),
          download: vi.fn(),
          delete: vi.fn(),
        }),
      } as any);

      const response = await request(server)
        .post('/api/onboarding/upload')
        .send({
        resumeId: 'resume-test-1', resumeStorageUrl: 'https://firebasestorage.local/resume.pdf', mimeType: 'application/pdf' });

      expect(response.status).toBe(500);
    });

    it('should handle E2E mock token gracefully', async () => {
      const response = await request(server).post('/api/onboarding/upload').send({
        resumeId: 'resume-test-1',
        resumeStorageUrl: 'https://firebasestorage.local/resume.pdf?mock-token=123',
        mimeType: 'application/pdf',
      });

      expect(response.status).toBe(200);
      expect(response.body.thread_id).toBeDefined();
    });

    it('should return PENDING with a manual-entry warning for an unreadable PDF', async () => {
      global.fetch = vi.fn().mockResolvedValue({
        ok: true,
        arrayBuffer: () => Promise.resolve(new ArrayBuffer(8)),
      });
      mockPdfGetText.mockResolvedValueOnce({ text: '' });

      const response = await request(server)
        .post('/api/onboarding/upload')
        .send({
        resumeId: 'resume-test-1', resumeStorageUrl: 'https://firebasestorage.local/empty.pdf', mimeType: 'application/pdf' });

      expect(response.status).toBe(200);
      expect(response.body.thread_id).toBeNull();
      expect(response.body.profile.status).toBe('PENDING');
      expect(response.body.extraction_warning).toContain('paste or type');
      expect(mockWorkflow.invoke).not.toHaveBeenCalled();
    });
  });

  describe('POST /api/onboarding/init', () => {
    it('should return thread_id and profile without resume', async () => {
      const response = await request(server).post('/api/onboarding/init').send({ intent: 'I want a job' });

      expect(response.status).toBe(200);
      expect(response.body).toHaveProperty('thread_id');
      expect(response.body).toHaveProperty('profile');
    });

    it('should handle errors', async () => {
      const { createOnboardingWorkflow } = await import('../agents/onboardingWorkflow');
      vi.mocked(createOnboardingWorkflow().invoke).mockRejectedValueOnce(new Error('Init error'));
      const response = await request(server).post('/api/onboarding/init').send();
      expect(response.status).toBe(500);
    });
  });

  describe('POST /api/onboarding/replace-resume', () => {
    it('should return 400 if threadId or resumeStorageUrl is missing', async () => {
      const response = await request(server)
        .post('/api/onboarding/replace-resume')
        .send({
        resumeId: 'resume-test-1', threadId: 'thread-123', mimeType: 'application/pdf' });

      expect(response.status).toBe(400);
      expect(response.body).toEqual({ error: 'threadId and resumeStorageUrl are required' });
    });

    it('should return 400 for unsupported mime type', async () => {
      const response = await request(server)
        .post('/api/onboarding/replace-resume')
        .send({
        resumeId: 'resume-test-1', threadId: 't1', resumeStorageUrl: 'https://url', mimeType: 'image/png' });

      expect(response.status).toBe(400);
    });

    it('should handle E2E mock token gracefully', async () => {
      const response = await request(server)
        .post('/api/onboarding/replace-resume')
        .send({
        resumeId: 'resume-test-1', threadId: 't1', resumeStorageUrl: 'https://url?mock-token=123', mimeType: 'application/pdf' });

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
    });

    it('deletes the previously active resume blob on replacement', async () => {
      const { adminDb, adminStorage } = await import('./lib/firestore-admin');
      const oldPath = 'resumes/test-user/old-resume-01';

      // The prior path lives on the read model, not the checkpoint.
      const profileCollection: any = vi.mocked(adminDb.collection)('user_profiles');
      vi.mocked(profileCollection.doc).mockReturnValue({
        get: vi.fn().mockResolvedValue({ exists: true, data: () => ({ resumeStoragePath: oldPath }) }),
        set: vi.fn().mockResolvedValue(undefined),
        delete: vi.fn(),
      });

      const response = await request(server).post('/api/onboarding/replace-resume').send({
        resumeId: 'resume-test-1',
        threadId: 'thread-123',
        resumeStorageUrl: 'https://firebasestorage.local/resume2.pdf',
        mimeType: 'application/pdf',
      });

      expect(response.status).toBe(200);
      const bucket: any = vi.mocked(adminStorage!.bucket)();
      expect(bucket.file).toHaveBeenCalledWith(oldPath);
    });

    it('should successfully replace resume and return merged profile', async () => {
      global.fetch = vi.fn().mockResolvedValue({
        ok: true,
        arrayBuffer: () => Promise.resolve(new ArrayBuffer(8)),
      });

      const response = await request(server).post('/api/onboarding/replace-resume').send({
        resumeId: 'resume-test-1',
        threadId: 'thread-123',
        resumeStorageUrl: 'https://firebasestorage.local/resume2.pdf',
        mimeType: 'application/pdf',
      });

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.profile).toEqual({
        experience: [
          {
            id: '1',
            role: 'Extracted Experience',
            company: 'Analyzed from Resume',
            period: 'Past - Present',
            aiNote: 'New merged experience',
          },
        ],
        skills: ['New merged skill'],
      });
    });

    it('should preserve the existing profile when the replacement PDF is unreadable', async () => {
      global.fetch = vi.fn().mockResolvedValue({
        ok: true,
        arrayBuffer: () => Promise.resolve(new ArrayBuffer(8)),
      });
      mockPdfGetText.mockResolvedValueOnce({ text: '' });

      const response = await request(server)
        .post('/api/onboarding/replace-resume')
        .send({
        resumeId: 'resume-test-1', threadId: 't1', resumeStorageUrl: 'https://url', mimeType: 'application/pdf' });

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(false);
      expect(response.body.extraction_warning).toContain('kept unchanged');
      expect(response.body.profile.experience[0].aiNote).toBe('Old experience');
      expect(response.body.profile.skills).toEqual(['Old skill']);
      expect(mockWorkflow.updateState).not.toHaveBeenCalled();
    });
  });

  describe('GET /api/onboarding/stream/:threadId', () => {
    it('should stream events', async () => {
      const { createOnboardingWorkflow } = await import('../agents/onboardingWorkflow');
      const mockStream = {
        async *[Symbol.asyncIterator]() {
          yield {
            event: 'on_chat_model_stream',
            data: { chunk: { content: 'chunk 1' } },
            metadata: { langgraph_node: 'generateQuestion' },
          };
          yield { event: 'other_event', data: {} };
        },
      };

      // We need to properly mock workflow methods just for this test
      const workflowMock = createOnboardingWorkflow();
      workflowMock.streamEvents = vi.fn().mockResolvedValue(mockStream);
      workflowMock.getState = vi.fn().mockResolvedValue({
        values: { profile: { status: 'COMPLETE' }, messages: [{ role: 'assistant', content: 'final' }] },
      });

      const response = await request(server).get('/api/onboarding/stream/t1');
      expect(response.status).toBe(200);
      expect(response.headers['content-type']).toContain('text/event-stream');
      expect(response.text).toContain('chunk 1');
      expect(response.text).toContain('done');
      expect(response.text).toContain('COMPLETE');
    });

    it('should emit error when thread is not initialized in checkpointer', async () => {
      const { createOnboardingWorkflow } = await import('../agents/onboardingWorkflow');
      const workflowMock = createOnboardingWorkflow();
      workflowMock.getState = vi.fn().mockResolvedValue({ values: {} });

      const response = await request(server).get('/api/onboarding/stream/uninitialized-thread');
      expect(response.status).toBe(200);
      expect(response.headers['content-type']).toContain('text/event-stream');
      expect(response.text).toContain('THREAD_NOT_INITIALIZED');
    });

    it('should emit digestUpdated true when digest_refreshed is true in state', async () => {
      const { createOnboardingWorkflow } = await import('../agents/onboardingWorkflow');
      const mockStream = {
        async *[Symbol.asyncIterator]() {
          yield {
            event: 'on_chat_model_stream',
            data: { chunk: { content: 'refreshed picks' } },
            metadata: { langgraph_node: 'casualChat' },
          };
        },
      };

      const workflowMock = createOnboardingWorkflow();
      workflowMock.streamEvents = vi.fn().mockResolvedValue(mockStream);
      workflowMock.getState = vi.fn().mockResolvedValue({
        values: {
          profile: { status: 'COMPLETE' },
          messages: [{ role: 'assistant', content: 'refreshed picks' }],
          digest_refreshed: true,
        },
      });

      const response = await request(server).get('/api/onboarding/stream/t1');
      expect(response.status).toBe(200);
      expect(response.headers['content-type']).toContain('text/event-stream');
      expect(response.text).toContain('"digestUpdated":true');
    });
  });

  describe('POST /api/onboarding/message/:threadId', () => {
    it('should require message', async () => {
      const response = await request(server).post('/api/onboarding/message/t1').send({});
      expect(response.status).toBe(400);
    });

    it('should update state with message', async () => {
      const response = await request(server).post('/api/onboarding/message/t1').send({ message: 'hello' });
      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
    });

    it('assigns a unique message id per turn so identical text is not deduped', async () => {
      mockWorkflow.updateState.mockClear();

      await request(server).post('/api/onboarding/message/t1').send({ message: 'yes' });
      await request(server).post('/api/onboarding/message/t1').send({ message: 'yes' });

      const ids = mockWorkflow.updateState.mock.calls
        .map((call) => (call[1] as any)?.messages?.[0]?.id)
        .filter(Boolean);

      expect(ids).toHaveLength(2);
      expect(new Set(ids).size).toBe(2);
    });

    it('should update state with message and validated jobContext', async () => {
      const { createOnboardingWorkflow } = await import('../agents/onboardingWorkflow');
      const validJobContext = {
        identityHash: 'temporal-101',
        title: 'Staff Engineer',
        company: 'Temporal',
        compositeScore: 90,
      };

      const response = await request(server)
        .post('/api/onboarding/message/t1')
        .send({ message: 'Let us discuss this role', jobContext: validJobContext });
      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(createOnboardingWorkflow().updateState).toHaveBeenCalledWith(
        { configurable: { thread_id: 't1', userId: 't1' } },
        expect.objectContaining({
          job_context: validJobContext,
          article_context: null,
        }),
        expect.any(String),
      );
    });

    it('should update state with job_context: null when jobContext: null is passed (m1 clear contract)', async () => {
      const { createOnboardingWorkflow } = await import('../agents/onboardingWorkflow');
      const response = await request(server)
        .post('/api/onboarding/message/t1')
        .send({ message: 'General questions now', jobContext: null });
      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(createOnboardingWorkflow().updateState).toHaveBeenCalledWith(
        { configurable: { thread_id: 't1', userId: 't1' } },
        expect.objectContaining({
          job_context: null,
        }),
        expect.any(String),
      );
    });

    it('should update state with validated articleContext and clear job_context: null (T008)', async () => {
      const { createOnboardingWorkflow } = await import('../agents/onboardingWorkflow');
      const validArticleContext = {
        articleId: 'art-1',
        editionId: 'dig-1',
        headline: 'AI Labs Restructure TPM Teams',
        url: 'https://arstechnica.com/ai/tpm-teams',
        source: 'arstechnica.com',
        publishedDate: '2026-10-30T12:00:00.000Z',
        excerpt: 'AI labs are hiring infrastructure TPMs.',
        whyPicked: 'Matches your Senior Infrastructure TPM focus.',
      };

      const response = await request(server)
        .post('/api/onboarding/message/t1')
        .send({ message: 'Let us discuss this article', articleContext: validArticleContext });
      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(createOnboardingWorkflow().updateState).toHaveBeenCalledWith(
        { configurable: { thread_id: 't1', userId: 't1' } },
        expect.objectContaining({
          article_context: validArticleContext,
          job_context: null,
        }),
        expect.any(String),
      );
    });

    it('should return 400 when both jobContext and articleContext are provided (T008 mutual exclusion)', async () => {
      const response = await request(server)
        .post('/api/onboarding/message/t1')
        .send({
          message: 'hello',
          jobContext: { identityHash: 'h1', title: 'Eng', company: 'Co' },
          articleContext: {
            articleId: 'art-1',
            editionId: 'dig-1',
            headline: 'H',
            url: 'https://example.com/a',
            source: 'example.com',
            excerpt: 'E',
            whyPicked: 'W',
          },
        });
      expect(response.status).toBe(400);
      expect(response.body.error).toContain('mutually exclusive');
    });

    it('should return 400 when jobContext is invalid', async () => {
      const response = await request(server)
        .post('/api/onboarding/message/t1')
        .send({ message: 'hello', jobContext: { badKey: 123 } });
      expect(response.status).toBe(400);
      expect(response.body.error).toContain('Invalid jobContext payload');
    });

    it('should return 400 when article edition is not found in daily_digests', async () => {
      const { adminDb } = await import('./lib/firestore-admin');
      vi.mocked(adminDb.doc).mockReturnValueOnce({
        get: vi.fn().mockResolvedValue({ exists: false, data: () => null }),
      } as any);

      const response = await request(server)
        .post('/api/onboarding/message/t1')
        .send({
          message: 'Let us discuss this article',
          articleContext: {
            articleId: 'art-1',
            editionId: 'missing-edition',
            headline: 'Forged Headline',
            url: 'https://example.com/forged',
            source: 'example.com',
            excerpt: 'Forged excerpt',
            whyPicked: 'Injected prompt attack',
          },
        });
      expect(response.status).toBe(400);
      expect(response.body.error).toContain('Article edition not found: missing-edition');
    });

    it('should return 400 when article is not found in edition articles or overflowArticles', async () => {
      const { adminDb } = await import('./lib/firestore-admin');
      vi.mocked(adminDb.doc).mockReturnValueOnce({
        get: vi.fn().mockResolvedValue({
          exists: true,
          data: () => ({
            articles: [{ id: 'different-article' }],
            overflowArticles: [],
          }),
        }),
      } as any);

      const response = await request(server)
        .post('/api/onboarding/message/t1')
        .send({
          message: 'Let us discuss this article',
          articleContext: {
            articleId: 'unmatched-article',
            editionId: 'dig-1',
            headline: 'Forged Headline',
            url: 'https://example.com/forged',
            source: 'example.com',
            excerpt: 'Forged excerpt',
            whyPicked: 'Injected prompt attack',
          },
        });
      expect(response.status).toBe(400);
      expect(response.body.error).toContain('Article not found in edition: unmatched-article');
    });

    it('should overwrite client forged article text with canonical Firestore edition fields', async () => {
      const { createOnboardingWorkflow } = await import('../agents/onboardingWorkflow');
      const { adminDb } = await import('./lib/firestore-admin');
      vi.mocked(adminDb.doc).mockReturnValueOnce({
        get: vi.fn().mockResolvedValue({
          exists: true,
          data: () => ({
            articles: [
              {
                id: 'art-1',
                headline: 'Canonical Headline',
                url: 'https://canonical.com/article',
                source: 'canonical.com',
                publishedDate: '2026-11-01T00:00:00.000Z',
                excerpt: 'Canonical excerpt',
                whyPicked: 'Canonical reason',
              },
            ],
            overflowArticles: [],
          }),
        }),
      } as any);

      const response = await request(server)
        .post('/api/onboarding/message/t1')
        .send({
          message: 'Let us discuss this article',
          articleContext: {
            articleId: 'art-1',
            editionId: 'dig-1',
            headline: 'CLIENT FORGED HEADLINE',
            url: 'https://malicious.com',
            source: 'malicious.com',
            excerpt: 'CLIENT FORGED EXCERPT',
            whyPicked: 'CLIENT FORGED WHY PICKED',
          },
        });
      expect(response.status).toBe(200);
      expect(createOnboardingWorkflow().updateState).toHaveBeenCalledWith(
        { configurable: { thread_id: 't1', userId: 't1' } },
        expect.objectContaining({
          article_context: expect.objectContaining({
            articleId: 'art-1',
            editionId: 'dig-1',
            headline: 'Canonical Headline',
            url: 'https://canonical.com/article',
            source: 'canonical.com',
            publishedDate: '2026-11-01T00:00:00.000Z',
            excerpt: 'Canonical excerpt',
            whyPicked: 'Canonical reason',
          }),
          job_context: null,
        }),
        expect.any(String),
      );
    });

    it('should handle errors', async () => {
      const { createOnboardingWorkflow } = await import('../agents/onboardingWorkflow');
      vi.mocked(createOnboardingWorkflow().invoke).mockRejectedValueOnce(new Error('Init error'));
      const response = await request(server).post('/api/onboarding/init').send();
      expect(response.status).toBe(500);
    });
  });

  describe('POST /api/onboarding/replace-resume', () => {
    it('should return 400 if threadId or resumeStorageUrl is missing', async () => {
      const response = await request(server)
        .post('/api/onboarding/replace-resume')
        .send({
        resumeId: 'resume-test-1', threadId: 'thread-123', mimeType: 'application/pdf' });

      expect(response.status).toBe(400);
      expect(response.body).toEqual({ error: 'threadId and resumeStorageUrl are required' });
    });

    it('should return 400 for unsupported mime type', async () => {
      const response = await request(server)
        .post('/api/onboarding/replace-resume')
        .send({
        resumeId: 'resume-test-1', threadId: 't1', resumeStorageUrl: 'https://url', mimeType: 'image/png' });

      expect(response.status).toBe(400);
    });

    it('should handle E2E mock token gracefully', async () => {
      const response = await request(server)
        .post('/api/onboarding/replace-resume')
        .send({
        resumeId: 'resume-test-1', threadId: 't1', resumeStorageUrl: 'https://url?mock-token=123', mimeType: 'application/pdf' });

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
    });

    it('should successfully replace resume and return merged profile', async () => {
      global.fetch = vi.fn().mockResolvedValue({
        ok: true,
        arrayBuffer: () => Promise.resolve(new ArrayBuffer(8)),
      });

      const response = await request(server).post('/api/onboarding/replace-resume').send({
        resumeId: 'resume-test-1',
        threadId: 'thread-123',
        resumeStorageUrl: 'https://firebasestorage.local/resume2.pdf',
        mimeType: 'application/pdf',
      });

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.profile).toEqual({
        experience: [
          {
            id: '1',
            role: 'Extracted Experience',
            company: 'Analyzed from Resume',
            period: 'Past - Present',
            aiNote: 'New merged experience',
          },
        ],
        skills: ['New merged skill'],
      });
    });

    it('should preserve the existing profile when the replacement PDF is unreadable', async () => {
      global.fetch = vi.fn().mockResolvedValue({
        ok: true,
        arrayBuffer: () => Promise.resolve(new ArrayBuffer(8)),
      });
      mockPdfGetText.mockResolvedValueOnce({ text: '' });

      const response = await request(server)
        .post('/api/onboarding/replace-resume')
        .send({
        resumeId: 'resume-test-1', threadId: 't1', resumeStorageUrl: 'https://url', mimeType: 'application/pdf' });

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(false);
      expect(response.body.extraction_warning).toContain('kept unchanged');
      expect(response.body.profile.experience[0].aiNote).toBe('Old experience');
      expect(response.body.profile.skills).toEqual(['Old skill']);
      expect(mockWorkflow.updateState).not.toHaveBeenCalled();
    });
  });

  describe('GET /api/onboarding/stream/:threadId', () => {
    it('should stream events', async () => {
      const { createOnboardingWorkflow } = await import('../agents/onboardingWorkflow');
      const mockStream = {
        async *[Symbol.asyncIterator]() {
          yield {
            event: 'on_chat_model_stream',
            data: { chunk: { content: 'chunk 1' } },
            metadata: { langgraph_node: 'generateQuestion' },
          };
          yield { event: 'other_event', data: {} };
        },
      };

      // We need to properly mock workflow methods just for this test
      const workflowMock = createOnboardingWorkflow();
      workflowMock.streamEvents = vi.fn().mockResolvedValue(mockStream);
      workflowMock.getState = vi.fn().mockResolvedValue({
        values: { profile: { status: 'COMPLETE' }, messages: [{ role: 'assistant', content: 'final' }] },
      });

      const response = await request(server).get('/api/onboarding/stream/t1');
      expect(response.status).toBe(200);
      expect(response.headers['content-type']).toContain('text/event-stream');
      expect(response.text).toContain('chunk 1');
      expect(response.text).toContain('done');
      expect(response.text).toContain('COMPLETE');
    });

    it('should emit error when thread is not initialized in checkpointer', async () => {
      const { createOnboardingWorkflow } = await import('../agents/onboardingWorkflow');
      const workflowMock = createOnboardingWorkflow();
      workflowMock.getState = vi.fn().mockResolvedValue({ values: {} });

      const response = await request(server).get('/api/onboarding/stream/uninitialized-thread');
      expect(response.status).toBe(200);
      expect(response.headers['content-type']).toContain('text/event-stream');
      expect(response.text).toContain('THREAD_NOT_INITIALIZED');
    });

    it('should emit digestUpdated true when digest_refreshed is true in state', async () => {
      const { createOnboardingWorkflow } = await import('../agents/onboardingWorkflow');
      const mockStream = {
        async *[Symbol.asyncIterator]() {
          yield {
            event: 'on_chat_model_stream',
            data: { chunk: { content: 'refreshed picks' } },
            metadata: { langgraph_node: 'casualChat' },
          };
        },
      };

      const workflowMock = createOnboardingWorkflow();
      workflowMock.streamEvents = vi.fn().mockResolvedValue(mockStream);
      workflowMock.getState = vi.fn().mockResolvedValue({
        values: {
          profile: { status: 'COMPLETE' },
          messages: [{ role: 'assistant', content: 'refreshed picks' }],
          digest_refreshed: true,
        },
      });

      const response = await request(server).get('/api/onboarding/stream/t1');
      expect(response.status).toBe(200);
      expect(response.headers['content-type']).toContain('text/event-stream');
      expect(response.text).toContain('"digestUpdated":true');
    });
  });

  describe('POST /api/onboarding/message/:threadId', () => {
    it('should require message', async () => {
      const response = await request(server).post('/api/onboarding/message/t1').send({});
      expect(response.status).toBe(400);
    });

    it('should update state with message', async () => {
      const response = await request(server).post('/api/onboarding/message/t1').send({ message: 'hello' });
      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
    });

    it('assigns a unique message id per turn so identical text is not deduped', async () => {
      mockWorkflow.updateState.mockClear();

      await request(server).post('/api/onboarding/message/t1').send({ message: 'yes' });
      await request(server).post('/api/onboarding/message/t1').send({ message: 'yes' });

      const ids = mockWorkflow.updateState.mock.calls
        .map((call) => (call[1] as any)?.messages?.[0]?.id)
        .filter(Boolean);

      expect(ids).toHaveLength(2);
      expect(new Set(ids).size).toBe(2);
    });

    it('should update state with message and validated jobContext', async () => {
      const { createOnboardingWorkflow } = await import('../agents/onboardingWorkflow');
      const validJobContext = {
        identityHash: 'temporal-101',
        title: 'Staff Engineer',
        company: 'Temporal',
        compositeScore: 90,
      };

      const response = await request(server)
        .post('/api/onboarding/message/t1')
        .send({ message: 'Let us discuss this role', jobContext: validJobContext });
      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(createOnboardingWorkflow().updateState).toHaveBeenCalledWith(
        { configurable: { thread_id: 't1', userId: 't1' } },
        expect.objectContaining({
          job_context: validJobContext,
          article_context: null,
        }),
        expect.any(String),
      );
    });

    it('should update state with job_context: null when jobContext: null is passed (m1 clear contract)', async () => {
      const { createOnboardingWorkflow } = await import('../agents/onboardingWorkflow');
      const response = await request(server)
        .post('/api/onboarding/message/t1')
        .send({ message: 'General questions now', jobContext: null });
      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(createOnboardingWorkflow().updateState).toHaveBeenCalledWith(
        { configurable: { thread_id: 't1', userId: 't1' } },
        expect.objectContaining({
          job_context: null,
        }),
        expect.any(String),
      );
    });

    it('should update state with validated articleContext and clear job_context: null (T008)', async () => {
      const { createOnboardingWorkflow } = await import('../agents/onboardingWorkflow');
      const validArticleContext = {
        articleId: 'art-1',
        editionId: 'dig-1',
        headline: 'AI Labs Restructure TPM Teams',
        url: 'https://arstechnica.com/ai/tpm-teams',
        source: 'arstechnica.com',
        publishedDate: '2026-10-30T12:00:00.000Z',
        excerpt: 'AI labs are hiring infrastructure TPMs.',
        whyPicked: 'Matches your Senior Infrastructure TPM focus.',
      };

      const response = await request(server)
        .post('/api/onboarding/message/t1')
        .send({ message: 'Let us discuss this article', articleContext: validArticleContext });
      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(createOnboardingWorkflow().updateState).toHaveBeenCalledWith(
        { configurable: { thread_id: 't1', userId: 't1' } },
        expect.objectContaining({
          article_context: validArticleContext,
          job_context: null,
        }),
        expect.any(String),
      );
    });

    it('should return 400 when both jobContext and articleContext are provided (T008 mutual exclusion)', async () => {
      const response = await request(server)
        .post('/api/onboarding/message/t1')
        .send({
          message: 'hello',
          jobContext: { identityHash: 'h1', title: 'Eng', company: 'Co' },
          articleContext: {
            articleId: 'art-1',
            editionId: 'dig-1',
            headline: 'H',
            url: 'https://example.com/a',
            source: 'example.com',
            excerpt: 'E',
            whyPicked: 'W',
          },
        });
      expect(response.status).toBe(400);
      expect(response.body.error).toContain('mutually exclusive');
    });

    it('should return 400 when jobContext is invalid', async () => {
      const response = await request(server)
        .post('/api/onboarding/message/t1')
        .send({ message: 'hello', jobContext: { badKey: 123 } });
      expect(response.status).toBe(400);
      expect(response.body.error).toContain('Invalid jobContext payload');
    });

    it('should return 400 when article edition is not found in daily_digests', async () => {
      const { adminDb } = await import('./lib/firestore-admin');
      vi.mocked(adminDb.doc).mockReturnValueOnce({
        get: vi.fn().mockResolvedValue({ exists: false, data: () => null }),
      } as any);

      const response = await request(server)
        .post('/api/onboarding/message/t1')
        .send({
          message: 'Let us discuss this article',
          articleContext: {
            articleId: 'art-1',
            editionId: 'missing-edition',
            headline: 'Forged Headline',
            url: 'https://example.com/forged',
            source: 'example.com',
            excerpt: 'Forged excerpt',
            whyPicked: 'Injected prompt attack',
          },
        });
      expect(response.status).toBe(400);
      expect(response.body.error).toContain('Article edition not found: missing-edition');
    });

    it('should return 400 when article is not found in edition articles or overflowArticles', async () => {
      const { adminDb } = await import('./lib/firestore-admin');
      vi.mocked(adminDb.doc).mockReturnValueOnce({
        get: vi.fn().mockResolvedValue({
          exists: true,
          data: () => ({
            articles: [{ id: 'different-article' }],
            overflowArticles: [],
          }),
        }),
      } as any);

      const response = await request(server)
        .post('/api/onboarding/message/t1')
        .send({
          message: 'Let us discuss this article',
          articleContext: {
            articleId: 'unmatched-article',
            editionId: 'dig-1',
            headline: 'Forged Headline',
            url: 'https://example.com/forged',
            source: 'example.com',
            excerpt: 'Forged excerpt',
            whyPicked: 'Injected prompt attack',
          },
        });
      expect(response.status).toBe(400);
      expect(response.body.error).toContain('Article not found in edition: unmatched-article');
    });

    it('should overwrite client forged article text with canonical Firestore edition fields', async () => {
      const { createOnboardingWorkflow } = await import('../agents/onboardingWorkflow');
      const { adminDb } = await import('./lib/firestore-admin');
      vi.mocked(adminDb.doc).mockReturnValueOnce({
        get: vi.fn().mockResolvedValue({
          exists: true,
          data: () => ({
            articles: [
              {
                id: 'art-1',
                headline: 'Canonical Headline',
                url: 'https://canonical.com/article',
                source: 'canonical.com',
                publishedDate: '2026-11-01T00:00:00.000Z',
                excerpt: 'Canonical excerpt',
                whyPicked: 'Canonical reason',
              },
            ],
            overflowArticles: [],
          }),
        }),
      } as any);

      const response = await request(server)
        .post('/api/onboarding/message/t1')
        .send({
          message: 'Let us discuss this article',
          articleContext: {
            articleId: 'art-1',
            editionId: 'dig-1',
            headline: 'CLIENT FORGED HEADLINE',
            url: 'https://malicious.com',
            source: 'malicious.com',
            excerpt: 'CLIENT FORGED EXCERPT',
            whyPicked: 'CLIENT FORGED WHY PICKED',
          },
        });
      expect(response.status).toBe(200);
      expect(createOnboardingWorkflow().updateState).toHaveBeenCalledWith(
        { configurable: { thread_id: 't1', userId: 't1' } },
        expect.objectContaining({
          article_context: expect.objectContaining({
            articleId: 'art-1',
            editionId: 'dig-1',
            headline: 'Canonical Headline',
            url: 'https://canonical.com/article',
            source: 'canonical.com',
            publishedDate: '2026-11-01T00:00:00.000Z',
            excerpt: 'Canonical excerpt',
            whyPicked: 'Canonical reason',
          }),
          job_context: null,
        }),
        expect.any(String),
      );
    });

    it('should handle errors', async () => {
      const { createOnboardingWorkflow } = await import('../agents/onboardingWorkflow');
      vi.mocked(createOnboardingWorkflow().updateState).mockRejectedValueOnce(new Error('Msg error'));
      const response = await request(server).post('/api/onboarding/message/t1').send({ message: 'hello' });
      expect(response.status).toBe(500);
    });
  });

  describe('POST /api/onboarding/profile-sync/:threadId', () => {
    it('should require profile', async () => {
      const response = await request(server).post('/api/onboarding/profile-sync/t1').send({});
      expect(response.status).toBe(400);
    });

    it('should update state with formatted profile', async () => {
      const response = await request(server)
        .post('/api/onboarding/profile-sync/t1')
        .send({
          profile: {
            experience: [{ role: 'R', company: 'C', period: 'P' }],
            skills: ['S'],
          },
        });
      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
    });

    it('should persist the synced profile to user_profiles', async () => {
      const { adminDb } = await import('./lib/firestore-admin');
      const setMock = vi.fn().mockResolvedValue(undefined);
      vi.mocked(adminDb.collection).mockReturnValueOnce({
        doc: vi.fn().mockReturnValue({ set: setMock }),
      } as any);

      const response = await request(server)
        .post('/api/onboarding/profile-sync/t1')
        .send({
          profile: {
            name: 'Nicholas Ng',
            status: 'COMPLETE',
            experience: 'Program Manager',
            searchBrief: {
              schemaVersion: 2,
              targetJobs: { exampleRoleTitles: [{ text: 'Technical Program Manager', provenance: 'user' }] },
            },
          },
        });

      expect(response.status).toBe(200);
      expect(setMock).toHaveBeenCalledWith(
        expect.objectContaining({
          status: 'COMPLETE',
          searchBrief: expect.objectContaining({
            targetJobs: expect.objectContaining({
              exampleRoleTitles: expect.arrayContaining([
                expect.objectContaining({ text: 'Technical Program Manager' }),
              ]),
            }),
          }),
        }),
        { merge: true },
      );
    });

    it('should update state with non-array experience', async () => {
      const response = await request(server)
        .post('/api/onboarding/profile-sync/t1')
        .send({
          profile: { experience: 'string exp' },
        });
      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
    });

    it('preserves a completed status and role fields omitted from the client payload', async () => {
      mockWorkflow.getState.mockResolvedValueOnce({
        values: {
          profile: {
            name: 'Existing Name',
            status: 'COMPLETE',
            nextRole: 'Lead/Group Program Manager',
            intangibles: 'Calm under pressure',
            motivations: 'Ownership',
            searchBrief: {
              schemaVersion: 2,
              targetJobs: { exampleRoleTitles: [{ text: 'Technical Program Manager', provenance: 'user' }] },
            },
          },
        },
      });

      const response = await request(server)
        .post('/api/onboarding/profile-sync/t1')
        .send({
          profile: {
            name: 'Edited Name',
            skills: ['Program Management'],
          },
        });

      expect(response.status).toBe(200);
      expect(mockWorkflow.updateState).toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({
          profile: expect.objectContaining({
            name: 'Edited Name',
            status: 'COMPLETE',
            nextRole: 'Lead/Group Program Manager',
            intangibles: 'Calm under pressure',
            motivations: 'Ownership',
            searchBrief: expect.objectContaining({
              targetJobs: expect.objectContaining({
                exampleRoleTitles: expect.arrayContaining([
                  expect.objectContaining({ text: 'Technical Program Manager' }),
                ]),
              }),
            }),
          }),
        }),
      );
    });

    it('does not downgrade a completed profile when the client sends VERIFYING', async () => {
      mockWorkflow.getState.mockResolvedValueOnce({
        values: {
          profile: {
            status: 'COMPLETE',
            nextRole: 'Lead/Group Program Manager',
          },
        },
      });

      const response = await request(server)
        .post('/api/onboarding/profile-sync/t1')
        .send({ profile: { status: 'VERIFYING' } });

      expect(response.status).toBe(200);
      expect(mockWorkflow.updateState).toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({
          profile: expect.objectContaining({
            status: 'COMPLETE',
            nextRole: 'Lead/Group Program Manager',
          }),
        }),
      );
    });

    it('coerces a legacy object-shaped nextRole for the client', () => {
      const formatted = formatProfileForClient({
        nextRole: {
          floor_title: 'Technical Program Manager',
          target_title_two_years: 'Lead/Group Program Manager',
        },
      });

      expect(formatted.nextRole).toBe('Technical Program Manager');
    });

    it('migrates legacy company-stage prose and fills role titles for the client', () => {
      const formatted = formatProfileForClient({
        nextRole:
          '{"floor_title":"Technical Program Manager","target_title_two_years":"Lead/Group Program Manager"}',
        searchBrief: {
          schemaVersion: 2,
          targetCompanies: {
            similarTo: [],
            wouldLike: [
              {
                text: '{"primary_preference":"growth","preference_ranking":["growth","startup","enterprise"],"least_preferred":"enterprise"}',
                provenance: 'ai',
              },
              { text: 'Stripe', provenance: 'user' },
            ],
            exclusions: [],
          },
          targetJobs: { exampleRoleTitles: [], exclusions: [] },
          targetSectors: { ideal: [], openTo: [], exclusions: [] },
          location: { mustHave: [], wouldLike: [], exclusions: [] },
          skillsAndTools: { wantsToWorkWith: [], exclusions: [] },
          fitCalibration: { excellent: [], good: [], borderline: [], notAFit: [] },
        },
      });

      expect(formatted.searchBrief.targetCompanies.companyStage.value).toContain('growth');
      expect(formatted.searchBrief.targetCompanies.wouldLike).toEqual([{ text: 'Stripe', provenance: 'user' }]);
      expect(formatted.searchBrief.targetJobs.exampleRoleTitles.map((s: any) => s.text)).toEqual([
        'Technical Program Manager',
        'Lead/Group Program Manager',
      ]);
    });

    it('should handle errors', async () => {
      const { createOnboardingWorkflow } = await import('../agents/onboardingWorkflow');
      vi.mocked(createOnboardingWorkflow().updateState).mockRejectedValueOnce(new Error('Sync error'));
      const response = await request(server).post('/api/onboarding/profile-sync/t1').send({ profile: {} });
      expect(response.status).toBe(500);
    });
  });

  describe('GET /api/onboarding/history/:threadId', () => {
    it('should return formatted message history', async () => {
      const { createOnboardingWorkflow } = await import('../agents/onboardingWorkflow');
      const workflowMock = createOnboardingWorkflow();
      workflowMock.getState = vi.fn().mockResolvedValue({
        values: {
          messages: [
            { _getType: () => 'human', role: 'user', content: 'hello' },
            { _getType: () => 'ai', role: 'assistant', content: 'hi there' },
          ],
        },
      });

      const response = await request(server).get('/api/onboarding/history/t1');
      expect(response.status).toBe(200);
      expect(response.body.messages).toHaveLength(2);

      expect(response.body.messages[0]).toMatchObject({
        sender: 'user',
        text: 'hello',
      });
      expect(response.body.messages[0].id).toMatch(/^history-\d+-0$/);

      expect(response.body.messages[1]).toMatchObject({
        sender: 'coach',
        text: 'hi there',
      });
      expect(response.body.messages[1]).toMatchObject({
        sender: 'coach',
        text: 'hi there',
      });
      expect(response.body.messages[1].id).toMatch(/^history-\d+-1$/);
    });

    it('should return jobContext when present in Firestore message history (M3)', async () => {
      const { getChatHistoryAdmin } = await import('./lib/firestore-admin');
      vi.mocked(getChatHistoryAdmin).mockResolvedValueOnce([
        {
          id: 'msg-1',
          sender: 'user',
          text: "Let's discuss Temporal!",
          timestamp: new Date().toISOString(),
          jobContext: {
            identityHash: 'hash-temp',
            title: 'Staff Engineer',
            company: 'Temporal',
            compositeScore: 92,
          },
        } as any,
      ]);

      const response = await request(server).get('/api/onboarding/history/t1');
      expect(response.status).toBe(200);
      expect(response.body.messages[0]).toMatchObject({
        id: 'msg-1',
        sender: 'user',
        text: "Let's discuss Temporal!",
        jobContext: {
          identityHash: 'hash-temp',
          title: 'Staff Engineer',
          company: 'Temporal',
          compositeScore: 92,
        },
      });
    });

    it('should handle errors', async () => {
      const { createOnboardingWorkflow } = await import('../agents/onboardingWorkflow');
      const workflowMock = createOnboardingWorkflow();
      workflowMock.getState = vi.fn().mockRejectedValue(new Error('History error'));

      const response = await request(server).get('/api/onboarding/history/t1');
      expect(response.status).toBe(500);
      expect(response.body.error).toBe('History error');
    });
  });

  describe('POST /api/onboarding/reset', () => {
    it('should reset user profile successfully', async () => {
      const originalFetch = global.fetch;
      global.fetch = vi.fn().mockResolvedValue({ ok: true });
      process.env.MEM0_ATLAS_API_KEY = 'test-mem0-key';

      const response = await request(server).post('/api/onboarding/reset').send({ threadId: 'test-user' });

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);

      global.fetch = originalFetch;
    });

    it('should handle unauthenticated requests', async () => {
      const originalEnv = process.env.NODE_ENV;
      process.env.NODE_ENV = 'development';
      const { adminAuth } = await import('./lib/firestore-admin');
      vi.mocked(adminAuth.verifyIdToken).mockRejectedValueOnce(new Error('UNAUTHORIZED'));

      const response = await request(server).post('/api/onboarding/reset').send({ threadId: 'unauth-user' });

      expect(response.status).toBe(401);
      process.env.NODE_ENV = originalEnv;
    });
  });

  describe('GET /api/onboarding/state', () => {
    it('should return active session if checkpointer state has profile', async () => {
      const response = await request(server).get('/api/onboarding/state');
      expect(response.status).toBe(200);
      expect(response.body.hasActiveSession).toBe(true);
      expect(response.body.profile).toBeDefined();
    });

    it('should prefer a completed checkpoint profile over a stale user_profiles doc', async () => {
      const { adminDb } = await import('./lib/firestore-admin');
      vi.mocked(adminDb.collection).mockImplementation((path: string) => {
        if (path === 'user_profiles') {
          return {
            doc: () => ({
              get: async () => ({
                exists: true,
                data: () => ({ name: 'Nicholas Ng', status: 'VERIFYING', experience: 'Old experience' }),
              }),
            }),
          } as any;
        }
        if (path === 'checkpoints') {
          return {
            doc: () => ({
              get: async () => ({
                exists: true,
                data: () => ({
                  checkpointData: JSON.stringify({
                    channel_values: {
                      profile: {
                        name: 'Nicholas Ng',
                        status: 'COMPLETE',
                        experience: 'Complete experience',
                        searchBrief: {
                          schemaVersion: 2,
                          targetJobs: {
                            exampleRoleTitles: [{ text: 'Technical Program Manager', provenance: 'ai' }],
                          },
                        },
                      },
                    },
                  }),
                }),
              }),
            }),
          } as any;
        }
        return { doc: () => ({ get: async () => ({ exists: false, data: () => null }) }) } as any;
      });

      const response = await request(server)
        .get('/api/onboarding/state')
        .set('Authorization', 'Bearer test-user');

      expect(response.status).toBe(200);
      expect(response.body.status).toBe('COMPLETE');
      expect(response.body.profile.experience[0].aiNote).toBe('Complete experience');
      expect(response.body.profile.searchBrief.targetJobs.exampleRoleTitles[0].text).toBe(
        'Technical Program Manager',
      );
    });

    it('should return hasActiveSession false if no profile or checkpoint exists', async () => {
      const { createOnboardingWorkflow } = await import('../agents/onboardingWorkflow');
      const { adminStorage } = await import('./lib/firestore-admin');
      const workflowMock = createOnboardingWorkflow();
      workflowMock.getState = vi.fn().mockResolvedValue({ values: { profile: null } });
      vi.mocked(adminStorage!.bucket).mockReturnValueOnce({
        getFiles: vi.fn().mockResolvedValue([[]]),
      } as any);

      const response = await request(server).get('/api/onboarding/state');
      expect(response.status).toBe(200);
      expect(response.body.hasActiveSession).toBe(false);
    });

    it('should handle unauthenticated state requests', async () => {
      const originalEnv = process.env.NODE_ENV;
      process.env.NODE_ENV = 'development';
      const { adminAuth } = await import('./lib/firestore-admin');
      vi.mocked(adminAuth.verifyIdToken).mockRejectedValueOnce(new Error('UNAUTHORIZED'));

      const response = await request(server).get('/api/onboarding/state');
      expect(response.status).toBe(401);
      process.env.NODE_ENV = originalEnv;
    });
  });

  describe('mirrorUserProfileIfIncomplete', () => {
    it('should write stub to user_profiles if doc does not exist', async () => {
      const { mirrorUserProfileIfIncomplete } = await import('./onboarding');
      const { adminDb } = await import('./lib/firestore-admin');
      const setMock = vi.fn().mockResolvedValue(undefined);
      vi.mocked(adminDb.collection).mockReturnValueOnce({
        doc: vi.fn().mockReturnValue({
          get: vi.fn().mockResolvedValue({ exists: false }),
          set: setMock,
        }),
      } as any);

      await mirrorUserProfileIfIncomplete('test-uid', { name: 'Test Candidate', status: 'VERIFYING' });
      expect(setMock).toHaveBeenCalled();
    });

    it('should not clobber if profile is already COMPLETE', async () => {
      const { mirrorUserProfileIfIncomplete } = await import('./onboarding');
      const { adminDb } = await import('./lib/firestore-admin');
      const setMock = vi.fn().mockResolvedValue(undefined);
      vi.mocked(adminDb.collection).mockReturnValueOnce({
        doc: vi.fn().mockReturnValue({
          get: vi.fn().mockResolvedValue({ exists: true, data: () => ({ status: 'COMPLETE' }) }),
          set: setMock,
        }),
      } as any);

      await mirrorUserProfileIfIncomplete('test-uid', { name: 'New Stub', status: 'VERIFYING' });
      expect(setMock).not.toHaveBeenCalled();
    });
  });

  describe('POST /api/onboarding/replace-resume — resume content gate', () => {
    it('should reject board meeting minutes and preserve the existing profile', async () => {
      mockPdfGetText.mockResolvedValueOnce({ text: BOARD_MINUTES_TEXT });

      const { performSmartMerge } = await import('../agents/onboardingWorkflow');
      const { adminDb } = await import('./lib/firestore-admin');
      const profileSet = vi.fn().mockResolvedValue(undefined);
      vi.mocked(adminDb.collection).mockReturnValue({
        doc: vi.fn().mockReturnValue({
          get: vi.fn().mockResolvedValue({ exists: false, data: () => null }),
          set: profileSet,
          delete: vi.fn().mockResolvedValue(undefined),
        }),
        where: vi.fn(),
      } as any);

      const response = await request(server)
        .post('/api/onboarding/replace-resume')
        .send({
        resumeId: 'resume-test-1', threadId: 't1', resumeStorageUrl: 'https://url', mimeType: 'application/pdf' });

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(false);
      expect(response.body.extraction_warning).toContain('does not look like a resume');
      expect(response.body.profile.experience[0].aiNote).toBe('Old experience');
      expect(response.body.profile.skills).toEqual(['Old skill']);
      expect(performSmartMerge).not.toHaveBeenCalled();
      expect(mockWorkflow.updateState).not.toHaveBeenCalled();
      expect(profileSet).not.toHaveBeenCalled();
    });

    it('should accept a resume-shaped document and persist the rebuilt resume', async () => {
      const { adminDb } = await import('./lib/firestore-admin');
      const profileSet = vi.fn().mockResolvedValue(undefined);
      vi.mocked(adminDb.collection).mockReturnValue({
        doc: vi.fn().mockReturnValue({
          get: vi.fn().mockResolvedValue({ exists: false, data: () => null }),
          set: profileSet,
          delete: vi.fn().mockResolvedValue(undefined),
        }),
        where: vi.fn(),
      } as any);

      const response = await request(server).post('/api/onboarding/replace-resume').send({
        resumeId: 'resume-test-1',
        threadId: 'thread-123',
        resumeStorageUrl: 'https://firebasestorage.local/resume2.pdf',
        mimeType: 'application/pdf',
      });

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(mockWorkflow.updateState).toHaveBeenCalled();
      expect(profileSet).toHaveBeenCalledWith(
        expect.objectContaining({
          resume: expect.objectContaining({ role: 'Senior Software Engineer' }),
        }),
        { merge: true },
      );
    });
  });

  describe('GET /api/onboarding/stream/:threadId — profile mirror write-through', () => {
    it('mirrors a COMPLETE profile with a resume rebuilt from resumeText (onboarding-stream)', async () => {
      const { createOnboardingWorkflow } = await import('../agents/onboardingWorkflow');
      const profilePersistence = await import('./lib/profilePersistence');
      const persistSpy = vi
        .spyOn(profilePersistence, 'persistProfileSnapshot')
        .mockResolvedValue(true);

      const workflowMock = createOnboardingWorkflow();
      workflowMock.streamEvents = vi.fn().mockResolvedValue({
        async *[Symbol.asyncIterator]() {
          // No token events: the turn completes silently.
        },
      });
      workflowMock.getState = vi.fn().mockResolvedValue({
        values: {
          profile: {
            status: 'COMPLETE',
            experience: 'Existing track record',
            skills: ['TypeScript'],
            searchBrief: {
              targetJobs: { exampleRoleTitles: [{ text: 'Staff Engineer' }] },
            },
          },
          resumeText: RESUME_SHAPED_TEXT,
          messages: [{ role: 'assistant', content: 'Your profile is saved.' }],
        },
      });

      // In NODE_ENV=test, verifyThreadOwnership resolves the thread id as the uid.
      const response = await request(server).get('/api/onboarding/stream/test-user');
      expect(response.status).toBe(200);

      expect(persistSpy).toHaveBeenCalledTimes(1);
      expect(persistSpy).toHaveBeenCalledWith(
        'test-user',
        expect.objectContaining({ status: 'COMPLETE' }),
        {
          resume: expect.objectContaining({
            role: 'Staff Engineer',
            bullets: expect.arrayContaining(['- Built distributed systems for payments']),
          }),
          source: 'onboarding-stream',
        },
      );

      persistSpy.mockRestore();
    });
  });
});
