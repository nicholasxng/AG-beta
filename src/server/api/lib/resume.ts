/**
 * 🪨 Chisel: Resume utilities for onboarding API.
 * Extracted from src/server/api/onboarding.ts to enforce single responsibility.
 */
import logger from '../../lib/logger';
import { getLlmProviderConfig } from '../../config/env';

// Supported MIME types for resume ingestion (spec Assumption #3: PDF-only
// user-facing uploads; text/plain kept for internal test fixtures).
export const SUPPORTED_MIME_TYPES: Record<string, string> = {
  'application/pdf': 'application/pdf',
  'text/plain': 'text/plain',
};

/** Logged extraction metadata (data-model.md §3 `DocumentExtractionResult`). */
export interface DocumentExtractionMetadata {
  method: 'pdf-parse' | 'plain-text' | 'failed';
  charCount: number;
  durationMs: number;
}

function logExtractionResult(metadata: DocumentExtractionMetadata): void {
  logger.info('[Resume] Document extraction result', metadata);
}

/**
 * Local-first resume text extraction (FR-007): deterministic PDF text layer
 * only, with zero AI calls. There is no OCR tier: scanned/image-only PDFs,
 * below-threshold text, and local parse failures return an empty string so the
 * upload route can place the profile in `PENDING` manual entry (FR-008/FR-009).
 */
export async function extractResumeText(fileBuffer: Buffer, mimeType: string): Promise<string> {
  const startedAt = Date.now();
  const minChars = getLlmProviderConfig().resumeMinTextChars;

  if (mimeType === 'text/plain') {
    const text = fileBuffer.toString('utf-8').trim();
    logExtractionResult({ method: 'plain-text', charCount: text.length, durationMs: Date.now() - startedAt });
    return text;
  }

  if (mimeType !== 'application/pdf') {
    throw new Error(`Unsupported file type: ${mimeType}`);
  }

  let localText = '';
  let localError: any;
  let parser: any;
  try {
    const { PDFParse } = await import('pdf-parse');
    parser = new PDFParse({ data: fileBuffer });
    const parsed = await parser.getText({ pageJoiner: '' });
    localText = (parsed?.text ?? '').trim();
  } catch (err: any) {
    localError = err;
    logger.warn('[Resume] Local PDF extraction failed', { error: err?.message });
  } finally {
    // Always free the parser — malformed buffers must never leak resources.
    try {
      await parser?.destroy();
    } catch {
      // ignore cleanup errors
    }
  }

  if (!localError && localText.length >= minChars) {
    logExtractionResult({ method: 'pdf-parse', charCount: localText.length, durationMs: Date.now() - startedAt });
    return localText;
  }

  logger.warn('[Resume] Document is unreadable or below the text threshold — resolving to PENDING manual entry', {
    charCount: localText.length,
    minChars,
    parseError: localError?.message,
  });
  logExtractionResult({ method: 'failed', charCount: 0, durationMs: Date.now() - startedAt });
  return '';
}
