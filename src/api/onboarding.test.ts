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
    })
  })
}));

// Mock the raw GoogleGenAI client (used by extractResumeWithGemini)
vi.mock('@google/genai', () => {
  return {
    GoogleGenAI: function() {
      this.models = {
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
    it('should return 400 if no resume file is provided', async () => {
      const response = await request(app)
        .post('/api/onboarding/upload');
      
      expect(response.status).toBe(400);
      expect(response.body).toEqual({ error: 'No resume file provided' });
    });

    it('should process a text file and return thread_id and profile strictly adhering to the JSON contract', async () => {
      const response = await request(app)
        .post('/api/onboarding/upload')
        .attach('resume', Buffer.from('My resume text content'), 'resume.txt');
      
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
});
