/**
 * 🪨 Chisel: Resume utilities for onboarding API.
 * Extracted from src/server/api/onboarding.ts to enforce single responsibility.
 */
import logger from '../../lib/logger.ts';
import { callLLM } from '../../lib/llm.ts';

// Supported MIME types for multimodal document ingestion (FR-003)
export const SUPPORTED_MIME_TYPES: Record<string, string> = {
  'application/pdf': 'application/pdf',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document':
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'text/plain': 'text/plain',
};

/**
 * AGY-62: Extract resume text from a raw file buffer using Gemini's native
 * multimodal API (FR-003). Replaces pdf-parse local parsing entirely.
 *
 * Returns structured text extracted natively by Gemini — no local parsing.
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

  const extractedText = await callLLM(parts, {
    geminiApiKey: apiKey,
    primaryModel: process.env.GEMINI_PRIMARY_MODEL || 'gemini-3.7-flash',
    fallbackModel: process.env.GEMINI_FALLBACK_MODEL || 'gemini-3.6-flash',
  });

  logger.info('[Gemini Multimodal] Document extraction complete', {
    extractedLength: extractedText.length,
  });

  return extractedText;
}
