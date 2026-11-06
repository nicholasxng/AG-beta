/**
 * Public facade for the Daily Digest brief pipeline.
 *
 * Implementation is split into focused modules — text/URL hygiene, brief
 * inference, and curation — so no single file becomes a monolith
 * (Constitution IV). Import from this facade to keep call sites stable.
 */
export {
  MAX_DIGEST_CHAT_TURNS,
  MAX_TURN_CHARS,
  sanitizeUntrustedWebText,
  sanitizeChatTranscriptForDigest,
  canonicalizeArticleUrl,
  filterAndDedupeSources,
  buildDeterministicArticleId,
} from './digestText';
export type { RawDigestChatMessage, SanitizedDigestTurn, CandidateArticleSource } from './digestText';

export {
  interpretDigestBrief,
  briefToDigestQueries,
  buildFallbackWhyPicked,
} from './digestInterpret';
export type { DigestSearchQuery } from './digestInterpret';

export { curateDigestArticles } from './digestCuration';
