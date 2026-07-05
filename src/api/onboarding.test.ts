import { describe, it, expect, vi, beforeEach } from 'vitest';
import request from 'supertest';
import express from 'express';
import onboardingRoutes from './onboarding';

// Mock the LangGraph workflow so we don't actually hit the Gemini API during integration tests
vi.mock('../agents/onboardingWorkflow', () => ({
  createOnboardingWorkflow: vi.fn().mockReturnValue({
    invoke: vi.fn().mockResolvedValue({
      profile: {
        experience: 'Mocked experience extracted from test.',
        skills: ['JavaScript', 'TypeScript']
      }
    }),
    getState: vi.fn().mockResolvedValue({
      values: {
        profile: {
          experience: 'Old experience',
          skills: ['Old skill']
        }
      }
    }),
    updateState: vi.fn().mockResolvedValue(undefined)
  }),
  performSmartMerge: vi.fn().mockResolvedValue({
    experience: 'New merged experience',
    skills: ['New merged skill']
  })
}));

// Mock the raw GoogleGenAI client (used by extractResumeWithGemini)
vi.mock('@google/genai', () => {
  return {
    GoogleGenAI: class {
      models = {
        generateContent: vi.fn().mockResolvedValue({
          candidates: [{
            content: {
              parts: [{ text: 'Extracted raw resume text mock' }]
            }
          }]
        })
      };
    }
  };
});
// Provide a dummy API key for the test environment so the validation logic passes
process.env.GEMINI_API_KEY = "test-api-key";

const app = express();
app.use(express.json());
app.use('/api/onboarding', onboardingRoutes);

describe('Onboarding API Routes (AGY-22)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('POST /api/onboarding/upload', () => {
    it('should return 400 if no resumeStorageUrl is provided', async () => {
      const response = await request(app)
        .post('/api/onboarding/upload')
        .send({ mimeType: 'application/pdf' });
      
      expect(response.status).toBe(400);
      expect(response.body).toEqual({ error: 'No resumeStorageUrl provided' });
    });

    it('should process a text file and return thread_id and profile strictly adhering to the JSON contract', async () => {
      global.fetch = vi.fn().mockResolvedValue({
        ok: true,
        arrayBuffer: () => Promise.resolve(new ArrayBuffer(8))
      });

      const response = await request(app)
        .post('/api/onboarding/upload')
        .send({ resumeStorageUrl: 'https://firebasestorage.local/resume.pdf', mimeType: 'application/pdf' });
      
      expect(response.status).toBe(200);
      
      // Verify strict JSON schema response contract
      expect(response.body).toHaveProperty('thread_id');
      expect(typeof response.body.thread_id).toBe('string');
      expect(response.body.thread_id).toMatch(/^thread-\d+$/);
      
      expect(response.body).toHaveProperty('profile');
      expect(typeof response.body.profile).toBe('object');
      expect(response.body.profile).toEqual({
        experience: 'Mocked experience extracted from test.',
        skills: ['JavaScript', 'TypeScript']
      });
    });
  });

  describe('POST /api/onboarding/replace-resume', () => {
    it('should return 400 if threadId or resumeStorageUrl is missing', async () => {
      const response = await request(app)
        .post('/api/onboarding/replace-resume')
        .send({ threadId: 'thread-123', mimeType: 'application/pdf' });
      
      expect(response.status).toBe(400);
      expect(response.body).toEqual({ error: 'threadId and resumeStorageUrl are required' });
    });

    it('should successfully replace resume and return merged profile', async () => {
      global.fetch = vi.fn().mockResolvedValue({
        ok: true,
        arrayBuffer: () => Promise.resolve(new ArrayBuffer(8))
      });

      const response = await request(app)
        .post('/api/onboarding/replace-resume')
        .send({ 
          threadId: 'thread-123', 
          resumeStorageUrl: 'https://firebasestorage.local/resume2.pdf', 
          mimeType: 'application/pdf' 
        });
      
      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.profile).toEqual({
        experience: 'New merged experience',
        skills: ['New merged skill']
      });
    });
  });
});
