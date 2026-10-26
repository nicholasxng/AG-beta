/**
 * Pheme Distillation Service (AGY-204 / US3 / T038-T040)
 * 
 * Provides:
 * - HTML structural noise stripping & sanitization (T038)
 * - <UNTRUSTED_EXTERNAL_WEB_CONTENT> delimiter isolation to prevent prompt injection (T038)
 * - Paywall, dead link, and inaccessible URL detection with text-paste fallback (T040 / FR-011)
 * - Single-pass Gemini 1M+ full-doc distillation producing 2-5 strategic takeaways (T039 / FR-010)
 * - Persistence to Firestore `user_profiles/{candidateId}/custom_insights/{insightId}`
 */

import { randomUUID } from 'crypto';
import { z } from 'zod';
import { adminDb } from '../../api/lib/firestore-admin';
import { fetchWithRedirectGuard, validateExternalUrl } from '../../lib/link_checker';
import { callLLMWithResponse } from '../../lib/llm';
import { getLlmModels } from '../../config/env';
import logger from '../../lib/logger';
import { PhemeContextSource } from './contextSource';
import { buildDistillationPrompt } from './prompts';
import {
  CustomArticleInsight,
  CustomArticleInsightSchema,
  TakeawayItem,
  TakeawayItemSchema,
  SignalConfidence,
  SignalConfidenceSchema,
} from './types';

// ============================================================================
// 1. Errors & Types
// ============================================================================

export class PaywallOrInaccessibleError extends Error {
  readonly code = 'PAYWALLED_OR_INACCESSIBLE';
  readonly statusCode = 422;

  constructor(
    message: string = 'Unable to access content from this URL. Please copy and paste the article text directly into chat.'
  ) {
    super(message);
    this.name = 'PaywallOrInaccessibleError';
  }
}

export interface DistillContentInput {
  url?: string;
  textExcerpt?: string;
}

export interface DistillationResult {
  success: boolean;
  insightId: string;
  title: string;
  takeaways: TakeawayItem[];
  confidence: SignalConfidence;
  sourceReference: string;
  sourceUrl?: string | null;
  summaryMessage: string;
  customInsight: CustomArticleInsight;
}

const LlmExtractionOutputSchema = z.object({
  extractedTitle: z.string().min(1),
  takeaways: z.array(TakeawayItemSchema).min(2).max(5),
  confidence: SignalConfidenceSchema,
});

// ============================================================================
// 2. HTML Sanitization & Delimiter Isolation (T038)
// ============================================================================

function decodeHtmlEntities(str: string): string {
  return str
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&apos;/g, "'")
    .replace(/&nbsp;/g, ' ')
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => {
      const code = parseInt(hex, 16);
      return !isNaN(code) ? String.fromCharCode(code) : _;
    })
    .replace(/&#([0-9]+);/g, (_, dec) => {
      const code = parseInt(dec, 10);
      return !isNaN(code) ? String.fromCharCode(code) : _;
    });
}

/**
 * Strips scripts, styles, boilerplate, and structural HTML while preserving core text content and page title.
 */
export function stripHtmlContent(html: string): { title: string; text: string } {
  if (!html || typeof html !== 'string') {
    return { title: 'Web Article Insight', text: '' };
  }

  // Extract <title>
  const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  let title = titleMatch && titleMatch[1] ? decodeHtmlEntities(titleMatch[1].trim()) : '';
  if (!title) {
    title = 'Web Article Insight';
  }

  let text = html;

  // 1. Remove scripts, styles, noscript, headers, footers, navs, svgs, comments
  text = text.replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, ' ');
  text = text.replace(/<style\b[^<]*(?:(?!<\/style>)<[^<]*)*<\/style>/gi, ' ');
  text = text.replace(/<noscript\b[^<]*(?:(?!<\/noscript>)<[^<]*)*<\/noscript>/gi, ' ');
  text = text.replace(/<nav\b[^<]*(?:(?!<\/nav>)<[^<]*)*<\/nav>/gi, ' ');
  text = text.replace(/<header\b[^<]*(?:(?!<\/header>)<[^<]*)*<\/header>/gi, ' ');
  text = text.replace(/<footer\b[^<]*(?:(?!<\/footer>)<[^<]*)*<\/footer>/gi, ' ');
  text = text.replace(/<svg\b[^<]*(?:(?!<\/svg>)<[^<]*)*<\/svg>/gi, ' ');
  text = text.replace(/<!--[\s\S]*?-->/g, ' ');

  // 2. Replace block elements with linebreaks
  text = text.replace(/<\/?(?:p|div|h[1-6]|li|tr|br|blockquote|section|article)[^>]*>/gi, '\n');

  // 3. Strip remaining HTML tags
  text = text.replace(/<\/?[a-zA-Z0-9]+[^>]*>/g, ' ');

  // 4. Decode entities
  text = decodeHtmlEntities(text);

  // 5. Normalize whitespace and blank lines
  const lines = text
    .split('\n')
    .map((line) => line.replace(/[ \t]+/g, ' ').trim())
    .filter((line) => line.length > 0);

  const cleanedText = lines.join('\n\n');

  return {
    title,
    text: cleanedText,
  };
}

/**
 * Neutralizes prompt injection delimiter escapes within untrusted content.
 */
export function sanitizeUntrustedContent(rawText: string): string {
  if (!rawText) return '';
  return rawText.replace(/<\/?UNTRUSTED_EXTERNAL_WEB_CONTENT>/gi, '[UNTRUSTED_TAG_REMOVED]');
}

// ============================================================================
// 3. Web Extraction & Paywall Detection (T040 / FR-011)
// ============================================================================

const PAYWALL_PATTERNS = [
  /subscribe\s+now\s+to\s+read/i,
  /subscription\s+required/i,
  /subscribe\s+to\s+continue\s+reading/i,
  /you('?ve|\s+have)\s+reached\s+your\s+(?:monthly\s+)?free\s+(?:article\s+)?limit/i,
  /sign\s+in\s+to\s+(?:continue|read)/i,
  /create\s+a\s+free\s+account\s+to\s+(?:continue|read)/i,
  /access\s+restricted/i,
  /paywall/i,
  /premium\s+article/i,
  /exclusive\s+subscriber\s+content/i,
];

/**
 * Validates, fetches, and extracts public web article content.
 * Throws PaywallOrInaccessibleError if the page requires authentication, is paywalled, or is unreachable.
 */
export async function extractWebContent(urlStr: string): Promise<{ title: string; text: string }> {
  // 1. SSRF & Scheme Validation
  const isValid = await validateExternalUrl(urlStr);
  if (!isValid) {
    logger.warn('[Distillation] SSRF or invalid URL blocked', { urlStr });
    throw new PaywallOrInaccessibleError();
  }

  // 2. Bounded redirect fetch with timeout
  let result: { response: Response; finalUrl: string } | null = null;
  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 12000);

    result = await fetchWithRedirectGuard(
      urlStr,
      {
        headers: {
          'User-Agent':
            'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36 PhemeMarketIntel/1.0',
          Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        },
        signal: controller.signal,
      },
      5
    );

    clearTimeout(timeoutId);
  } catch (err: any) {
    logger.warn('[Distillation] Network fetch failed', { urlStr, error: err.message });
    throw new PaywallOrInaccessibleError();
  }

  if (!result || !result.response || !result.response.ok || result.response.status >= 400) {
    logger.warn('[Distillation] HTTP status error from destination', {
      urlStr,
      status: result?.response?.status,
    });
    throw new PaywallOrInaccessibleError();
  }

  let html = '';
  try {
    html = await result.response.text();
  } catch (readErr: any) {
    logger.warn('[Distillation] Failed to read response body', { urlStr, error: readErr.message });
    throw new PaywallOrInaccessibleError();
  }

  // 3. Paywall pattern detection
  for (const pattern of PAYWALL_PATTERNS) {
    if (pattern.test(html)) {
      logger.info('[Distillation] Paywall detected via content heuristics', { urlStr, pattern: pattern.source });
      throw new PaywallOrInaccessibleError();
    }
  }

  // 4. Structural stripping
  const stripped = stripHtmlContent(html);

  // 5. Minimum content length check (<150 characters is typically a captcha, paywall wall, or empty shell)
  if (stripped.text.length < 150) {
    logger.info('[Distillation] Content suspiciously short (<150 chars), flagging inaccessible', {
      urlStr,
      charCount: stripped.text.length,
    });
    throw new PaywallOrInaccessibleError();
  }

  return stripped;
}

// ============================================================================
// 4. Distillation Pipeline & Gemini 1M+ Synthesis (T039)
// ============================================================================

/**
 * Distills in-chat links or plaintext excerpts into 2-5 high-signal tactical takeaways.
 * Persists results to `user_profiles/{candidateId}/custom_insights/{insightId}`.
 */
export async function distillContent(
  candidateId: string,
  input: DistillContentInput,
  contextSource: PhemeContextSource = new PhemeContextSource()
): Promise<DistillationResult> {
  const url = input.url?.trim();
  const textExcerpt = input.textExcerpt?.trim();

  if (!url && !textExcerpt) {
    throw new Error('url or textExcerpt is required');
  }

  let sourceReference = '';
  let sourceUrl: string | null = null;
  let rawTitle = 'Web Article Insight';
  let rawContent = '';

  // 1. Resolve source content
  if (url) {
    sourceReference = url;
    sourceUrl = url;
    const extracted = await extractWebContent(url);
    rawTitle = extracted.title;
    rawContent = extracted.text;
  } else if (textExcerpt) {
    sourceReference = 'Plaintext Excerpt';
    sourceUrl = null;
    const firstLine = textExcerpt.split('\n')[0]?.trim() || '';
    rawTitle = firstLine.length > 5 ? firstLine.slice(0, 80) : 'Plaintext Article Excerpt';
    rawContent = textExcerpt;
  }

  // 2. Neutralize delimiters
  const sanitizedContent = sanitizeUntrustedContent(rawContent);

  // 3. Hydrate candidate context
  const candidateContext = await contextSource.hydrate(candidateId);

  // 4. Build prompt
  const candidateRole = `${candidateContext.seniorityLevel} ${candidateContext.primaryRole}`.trim();
  const prompt = buildDistillationPrompt({
    sourceTitle: rawTitle,
    sourceUrl,
    sanitizedWebText: sanitizedContent,
    candidateRole,
    targetCompanies: candidateContext.targetCompanies,
  });

  // 5. Call LLM (single-pass Gemini 1M+ context window)
  let responseText: string;
  if (process.env.E2E_MOCK_FIRESTORE === 'true') {
    responseText = JSON.stringify({
      extractedTitle: rawTitle || 'Market Insight',
      takeaways: [
        {
          point: 'Key industry update distilled for candidate background.',
          relevance: 'high',
        },
        {
          point: 'Strategic development in tech hiring and market trends.',
          relevance: 'medium',
        },
      ],
      confidence: 'high',
    });
  } else {
    const models = getLlmModels();
    const llmResponse = await callLLMWithResponse(prompt, {
      temperature: 0.2,
      thinkingBudget: 0,
      geminiApiKey: process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY,
      primaryModel: models.primary,
      fallbackModel: models.fallback,
    });
    responseText = llmResponse.text.trim();
  }

  // 6. Parse and validate LLM output
  let parsedJson: any;
  try {
    const cleanedJson = responseText
      .replace(/^```json\s*/i, '')
      .replace(/^```\s*/i, '')
      .replace(/```$/i, '')
      .trim();
    parsedJson = JSON.parse(cleanedJson);
  } catch (jsonErr: any) {
    logger.error('[Distillation] Failed to parse JSON from LLM output', { responseText, jsonErr });
    throw new Error('Failed to parse structured takeaways from model output');
  }

  const validatedOutput = LlmExtractionOutputSchema.parse(parsedJson);

  // 7. Assemble CustomArticleInsight
  const insightId = `ins-${randomUUID().slice(0, 8)}`;
  const customInsight: CustomArticleInsight = CustomArticleInsightSchema.parse({
    id: insightId,
    candidateId,
    sourceReference,
    sourceUrl,
    extractedTitle: validatedOutput.extractedTitle || rawTitle,
    takeaways: validatedOutput.takeaways,
    confidence: validatedOutput.confidence,
    ingestedAt: new Date().toISOString(),
  });

  // 8. Persist to Firestore
  try {
    const docRef = adminDb.collection(`user_profiles/${candidateId}/custom_insights`).doc(insightId);
    await docRef.set(customInsight);
    logger.info('[Distillation] Successfully saved custom insight to Firestore', {
      candidateId,
      insightId,
      takeawaysCount: customInsight.takeaways.length,
    });
  } catch (dbErr: any) {
    logger.error('[Distillation] Failed to persist insight to Firestore', { candidateId, insightId, dbErr });
    throw dbErr;
  }

  const summaryMessage = `Extracted ${customInsight.takeaways.length} strategic takeaways from "${customInsight.extractedTitle}".`;

  return {
    success: true,
    insightId: customInsight.id,
    title: customInsight.extractedTitle,
    takeaways: customInsight.takeaways,
    confidence: customInsight.confidence,
    sourceReference: customInsight.sourceReference,
    sourceUrl: customInsight.sourceUrl,
    summaryMessage,
    customInsight,
  };
}
