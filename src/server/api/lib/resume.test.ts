import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { extractResumeWithGemini, SUPPORTED_MIME_TYPES } from './resume';
import { callLLM } from '../../lib/llm';

vi.mock('../../lib/llm', () => ({
  callLLM: vi.fn(),
}));

vi.mock('../../lib/logger', () => ({
  default: {
    info: vi.fn(),
    error: vi.fn(),
    warn: vi.fn(),
  },
}));

// Tests: AGY-62 Multimodal Document Ingestion and extraction
describe('resume utilities', () => {
  describe('SUPPORTED_MIME_TYPES', () => {
    it('should define supported MIME types', () => {
      expect(SUPPORTED_MIME_TYPES['application/pdf']).toBe('application/pdf');
      expect(
        SUPPORTED_MIME_TYPES[
          'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
        ],
      ).toBe(
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      );
      expect(SUPPORTED_MIME_TYPES['text/plain']).toBe('text/plain');
    });
  });

  describe('extractResumeWithGemini', () => {
    beforeEach(() => {
      vi.clearAllMocks();
    });

    afterEach(() => {
      vi.unstubAllEnvs();
    });

    it('should extract resume text using GEMINI_API_KEY', async () => {
      vi.stubEnv('GEMINI_API_KEY', 'test-gemini-key');
      vi.stubEnv('GOOGLE_API_KEY', ''); // Make sure it's absent

      const mockBuffer = Buffer.from('test pdf content');
      const mockExtractedText = 'Extracted text from resume';
      vi.mocked(callLLM).mockResolvedValue(mockExtractedText);

      const result = await extractResumeWithGemini(mockBuffer, 'application/pdf');

      expect(result).toBe(mockExtractedText);
      expect(callLLM).toHaveBeenCalledTimes(1);

      const callArgs = vi.mocked(callLLM).mock.calls[0];
      expect(callArgs[0]).toEqual([
        {
          role: 'user',
          parts: [
            {
              inlineData: {
                mimeType: 'application/pdf',
                data: mockBuffer.toString('base64'),
              },
            },
            {
              text: 'Extract the full text content of this resume document. Preserve all sections, dates, titles, roles, company names, skills, and accomplishments. Output only the extracted text — no commentary, no formatting.',
            },
          ],
        },
      ]);
      expect(callArgs[1]).toMatchObject({
        geminiApiKey: 'test-gemini-key',
      });
    });

    it('should fallback to GOOGLE_API_KEY if GEMINI_API_KEY is missing', async () => {
      vi.stubEnv('GEMINI_API_KEY', ''); // Make sure it's absent
      vi.stubEnv('GOOGLE_API_KEY', 'test-google-key');

      const mockBuffer = Buffer.from('test pdf content');
      vi.mocked(callLLM).mockResolvedValue('text');

      await extractResumeWithGemini(mockBuffer, 'application/pdf');

      const callArgs = vi.mocked(callLLM).mock.calls[0];
      expect(callArgs[1]).toMatchObject({
        geminiApiKey: 'test-google-key',
      });
    });

    it('should throw an error if no API key is configured', async () => {
      vi.stubEnv('GEMINI_API_KEY', '');
      vi.stubEnv('GOOGLE_API_KEY', '');

      const mockBuffer = Buffer.from('test pdf content');

      await expect(
        extractResumeWithGemini(mockBuffer, 'application/pdf'),
      ).rejects.toThrow('No Gemini API key configured');

      expect(callLLM).not.toHaveBeenCalled();
    });
  });
});
