import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { extractResumeText, SUPPORTED_MIME_TYPES } from './resume';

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

// Tests: AGY-342 local-only document ingestion (FR-007/FR-008/FR-009)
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

  describe('extractResumeText (local-only PDF extraction)', () => {
    beforeEach(() => {
      vi.clearAllMocks();
      mockGetText.mockReset();
      mockDestroy.mockReset();
    });

    afterEach(() => {
      vi.unstubAllEnvs();
    });

    it('returns plain text buffers directly', async () => {
      const text = 'Plain text resume content';
      const result = await extractResumeText(Buffer.from(text), 'text/plain');

      expect(result).toBe(text);
      expect(mockConstruct).not.toHaveBeenCalled();
    });

    it('rejects unsupported MIME types', async () => {
      await expect(extractResumeText(Buffer.from('x'), 'application/msword')).rejects.toThrow(
        'Unsupported file type: application/msword',
      );
    });

    it('extracts a digital PDF locally and frees the parser', async () => {
      mockGetText.mockResolvedValue({ text: LONG_PDF_TEXT });

      const result = await extractResumeText(Buffer.from('digital pdf bytes'), 'application/pdf');

      expect(result).toBe(LONG_PDF_TEXT.trim());
      expect(mockConstruct).toHaveBeenCalledWith({ data: expect.any(Buffer) });
      expect(mockGetText).toHaveBeenCalledWith({ pageJoiner: '' });
      expect(mockDestroy).toHaveBeenCalledTimes(1);
    });

    it('returns an empty string when local text is below the threshold', async () => {
      mockGetText.mockResolvedValue({ text: 'scanned' });

      const result = await extractResumeText(Buffer.from('scanned pdf bytes'), 'application/pdf');

      expect(result).toBe('');
      expect(mockDestroy).toHaveBeenCalledTimes(1);
    });

    it('honours RESUME_MIN_TEXT_CHARS as the readable-text boundary', async () => {
      vi.stubEnv('RESUME_MIN_TEXT_CHARS', '5');
      mockGetText.mockResolvedValue({ text: 'Tiny CV text' });

      const result = await extractResumeText(Buffer.from('small pdf bytes'), 'application/pdf');

      expect(result).toBe('Tiny CV text');
    });

    it('honours the legacy RESUME_OCR_MIN_CHARS alias', async () => {
      vi.stubEnv('RESUME_MIN_TEXT_CHARS', '');
      vi.stubEnv('RESUME_OCR_MIN_CHARS', '5');
      mockGetText.mockResolvedValue({ text: 'Tiny CV text' });

      const result = await extractResumeText(Buffer.from('small pdf bytes'), 'application/pdf');

      expect(result).toBe('Tiny CV text');
    });

    it('returns an empty string when local parsing throws, and always cleans up the parser', async () => {
      mockGetText.mockRejectedValue(new Error('InvalidPDFException: bad xref'));

      const result = await extractResumeText(Buffer.from('corrupt pdf bytes'), 'application/pdf');

      expect(result).toBe('');
      expect(mockDestroy).toHaveBeenCalledTimes(1);
    });

    it('returns an empty string when the PDF text layer is empty or whitespace', async () => {
      mockGetText.mockResolvedValue({ text: '   ' });

      const result = await extractResumeText(Buffer.from('blank scan bytes'), 'application/pdf');

      expect(result).toBe('');
    });
  });
});
