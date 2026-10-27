import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { extractResumeText, extractResumeWithGemini, SUPPORTED_MIME_TYPES } from './resume';
import { callLLM } from '../../lib/llm';

vi.mock('../../lib/llm', () => ({
  callLLM: vi.fn(),
}));

vi.mock('../../lib/logger', () => ({
  default: {
    info: vi.fn(),
    error: vi.fn(),
    warn: vi.fn(),
    debug: vi.fn(),
  },
}));

const { mockGetText, mockDestroy, mockConstruct } = vi.hoisted(() => ({
  mockGetText: vi.fn(),
  mockDestroy: vi.fn(),
  mockConstruct: vi.fn(),
}));

vi.mock('pdf-parse', () => {
  class MockPDFParse {
    constructor(opts: unknown) {
      mockConstruct(opts);
    }
    getText = mockGetText;
    destroy = mockDestroy;
  }
  return { PDFParse: MockPDFParse };
});

const LONG_PDF_TEXT = 'Senior Software Engineer with 10 years of experience building distributed systems. '.repeat(4);

// Tests: AGY-62 Multimodal Document Ingestion and extraction / FR-004 local-first pipeline
describe('resume utilities', () => {
  describe('SUPPORTED_MIME_TYPES', () => {
    it('should define supported MIME types (PDF-only user-facing uploads; .docx removed)', () => {
      expect(SUPPORTED_MIME_TYPES['application/pdf']).toBe('application/pdf');
      expect(SUPPORTED_MIME_TYPES['text/plain']).toBe('text/plain');
      expect(
        SUPPORTED_MIME_TYPES[
          'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
        ],
      ).toBeUndefined();
    });
  });

  describe('extractResumeText (local-first PDF extraction, FR-004 / SC-001)', () => {
    beforeEach(() => {
      vi.clearAllMocks();
      mockGetText.mockReset();
      mockDestroy.mockReset();
    });

    afterEach(() => {
      vi.unstubAllEnvs();
    });

    it('returns plain text buffers directly with zero LLM calls', async () => {
      const result = await extractResumeText(Buffer.from('plain resume text'), 'text/plain');

      expect(result).toBe('plain resume text');
      expect(callLLM).not.toHaveBeenCalled();
      expect(mockConstruct).not.toHaveBeenCalled();
    });

    it('rejects unsupported MIME types', async () => {
      await expect(
        extractResumeText(Buffer.from('docx bytes'), 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'),
      ).rejects.toThrow('Unsupported file type');
    });

    it('extracts a digital PDF locally with zero LLM calls and frees the parser (SC-001)', async () => {
      mockGetText.mockResolvedValue({ text: LONG_PDF_TEXT });

      const result = await extractResumeText(Buffer.from('fake pdf bytes'), 'application/pdf');

      expect(result).toBe(LONG_PDF_TEXT.trim());
      expect(callLLM).not.toHaveBeenCalled();
      expect(mockConstruct).toHaveBeenCalledWith({ data: expect.any(Buffer) });
      expect(mockGetText).toHaveBeenCalledWith({ pageJoiner: '' });
      expect(mockDestroy).toHaveBeenCalledTimes(1);
    });

    it('falls back to Gemini OCR when local extraction yields fewer than 150 characters (FR-004)', async () => {
      mockGetText.mockResolvedValue({ text: 'scanned' });
      vi.mocked(callLLM).mockResolvedValue('OCR extracted resume text');

      const result = await extractResumeText(Buffer.from('scanned pdf bytes'), 'application/pdf');

      expect(result).toBe('OCR extracted resume text');
      expect(mockDestroy).toHaveBeenCalledTimes(1);
      const callArgs = vi.mocked(callLLM).mock.calls[0];
      expect(callArgs[1]).toMatchObject({
        provider: 'gemini',
        thinkingLevel: 'MINIMAL',
        thinkingBudget: 0,
      });
    });

    it('honors RESUME_OCR_MIN_CHARS as the OCR-trigger threshold', async () => {
      vi.stubEnv('RESUME_OCR_MIN_CHARS', '5');
      // 12 chars: below the default 150 threshold, above the custom 5
      mockGetText.mockResolvedValue({ text: 'Tiny CV text' });
      vi.mocked(callLLM).mockResolvedValue('OCR text');

      const result = await extractResumeText(Buffer.from('fake pdf bytes'), 'application/pdf');

      expect(result).toBe('Tiny CV text');
      expect(callLLM).not.toHaveBeenCalled();
    });

    it('falls back to Gemini OCR when local parsing throws, and always cleans up the parser', async () => {
      mockGetText.mockRejectedValue(new Error('InvalidPDFException: bad xref'));
      vi.mocked(callLLM).mockResolvedValue('OCR rescued the scan');

      const result = await extractResumeText(Buffer.from('corrupt pdf bytes'), 'application/pdf');

      expect(result).toBe('OCR rescued the scan');
      expect(mockDestroy).toHaveBeenCalledTimes(1);
    });

    it('degrades gracefully to an empty string when both extraction tiers fail (US2 scenario 3)', async () => {
      mockGetText.mockRejectedValue(new Error('InvalidPDFException: bad xref'));
      vi.mocked(callLLM).mockRejectedValue(new Error('OCR also failed'));

      const result = await extractResumeText(Buffer.from('hopeless pdf bytes'), 'application/pdf');

      expect(result).toBe('');
      expect(mockDestroy).toHaveBeenCalledTimes(1);
    });

    it('degrades gracefully to an empty string when OCR returns no text', async () => {
      mockGetText.mockResolvedValue({ text: '' });
      vi.mocked(callLLM).mockResolvedValue('   ');

      const result = await extractResumeText(Buffer.from('blank scan bytes'), 'application/pdf');

      expect(result).toBe('');
    });
  });

  describe('extractResumeWithGemini', () => {
    beforeEach(() => {
      vi.clearAllMocks();
    });

    afterEach(() => {
      vi.unstubAllEnvs();
    });

    it('should extract resume text using GEMINI_API_KEY via the Gemini-only OCR path', async () => {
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
        provider: 'gemini',
        thinkingLevel: 'MINIMAL',
        thinkingBudget: 0,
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
