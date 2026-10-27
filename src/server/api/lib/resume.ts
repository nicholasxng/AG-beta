/**
 * 🪨 Chisel: Resume utilities for onboarding API.
 * Extracted from src/server/api/onboarding.ts to enforce single responsibility.
 */
import logger from '../../lib/logger';
import { callLLM } from '../../lib/llm';
import { getLlmProviderConfig } from '../../config/env';

// Supported MIME types for resume ingestion (spec Assumption #3: PDF-only
// user-facing uploads; text/plain kept for internal test fixtures).
export const SUPPORTED_MIME_TYPES: Record<string, string> = {
  'application/pdf': 'application/pdf',
  'text/plain': 'text/plain',
};

/** Logged extraction metadata (data-model.md §3 `DocumentExtractionResult`). */
export interface DocumentExtractionMetadata {
  method: 'pdf-parse' | 'gemini-ocr' | 'plain-text' | 'failed';
  charCount: number;
  durationMs: number;
}

function logExtractionResult(metadata: DocumentExtractionMetadata): void {
  logger.info('[Resume] Document extraction result', metadata);
}

/**
 * Local-first resume text extraction (FR-004 / SC-001): deterministic PDF text
 * layer first (< 1s, zero LLM calls). Gemini multimodal OCR (`thinkingLevel:
 * 'MINIMAL'`) is only the safety net for scanned/image-only PDFs (fewer than
 * `RESUME_OCR_MIN_CHARS` readable characters) or local parse failures.
 *
 * Degrades gracefully to an empty string when both tiers fail so the upload
 * route can place the profile in `PENDING` manual-entry state (US2 scenario 3).
 */
export async function extractResumeText(fileBuffer: Buffer, mimeType: string): Promise<string> {
  const startedAt = Date.now();
  const minChars = getLlmProviderConfig().resumeOcrMinChars;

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

  logger.warn('[Resume] Local PDF text below threshold, falling back to Gemini OCR (thinkingLevel: MINIMAL)', {
    charCount: localText.length,
    minChars,
    parseError: localError?.message,
  });

  try {
    const ocrText = (await extractResumeWithGemini(fileBuffer, mimeType)).trim();
    if (ocrText.length > 0) {
      logExtractionResult({ method: 'gemini-ocr', charCount: ocrText.length, durationMs: Date.now() - startedAt });
      return ocrText;
    }
    logExtractionResult({ method: 'failed', charCount: 0, durationMs: Date.now() - startedAt });
    return '';
  } catch (err: any) {
    logger.warn('[Resume] Gemini OCR fallback failed — degrading to empty extraction', { error: err?.message });
    logExtractionResult({ method: 'failed', charCount: 0, durationMs: Date.now() - startedAt });
    return '';
  }
}

/**
 * AGY-62: Extract resume text from a raw file buffer using Gemini's native
 * multimodal API. Retained strictly as the OCR safety net for scanned PDFs and
 * as an explicit Gemini-only path (`provider: 'gemini'`, thinking disabled for
 * minimal latency per FR-004).
 *
 * Falls back gracefully to empty string on failure (AGY-30 hardening handles error propagation).
 */
export async function extractResumeWithGemini(fileBuffer: Buffer, mimeType: string): Promise<string> {
  const apiKey = process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY;
  if (!apiKey) {
    throw new Error('No Gemini API key configured');
  }

  const base64Data = fileBuffer.toString('base64');

  logger.info('[Gemini Multimodal] Sending document for text extraction', {
    mimeType,
    bytes: fileBuffer.length,
  });

  const parts = [
    {
      role: 'user',
      parts: [
        {
          inlineData: {
            mimeType,
            data: base64Data,
          },
        },
        {
          text: 'Extract the full text content of this resume document. Preserve all sections, dates, titles, roles, company names, skills, and accomplishments. Output only the extracted text — no commentary, no formatting.',
        },
      ],
    },
  ];

  // OCR always runs on the Gemini backup models (never the active OpenCode
  // text models) with thinking disabled for minimal latency.
  const providerConfig = getLlmProviderConfig();
  const extractedText = await callLLM(parts, {
    geminiApiKey: apiKey,
    provider: 'gemini',
    primaryModel: providerConfig.geminiBackupPrimary,
    fallbackModel: providerConfig.geminiBackupFallback,
    thinkingLevel: 'MINIMAL',
    thinkingBudget: 0,
  });

  logger.info('[Gemini Multimodal] Document extraction complete', {
    extractedLength: extractedText.length,
  });

  return extractedText;
}
