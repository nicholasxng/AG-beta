import { z } from 'zod';
import { callLLMWithResponse, sanitizeJsonOutput } from '../../lib/llm';
import { getLlmModels, isMockEnv } from '../../config/env';
import {
  DigestInterestBriefSchema,
  type CandidateMarketContext,
  type DigestInterestBrief,
  type DigestInterpretation,
} from './types';
import {
  sanitizeUntrustedWebText,
  sanitizeChatTranscriptForDigest,
  type RawDigestChatMessage,
  type SanitizedDigestTurn,
} from './digestText';

export interface DigestSearchQuery {
  angle: 'direct-target' | 'adjacent-angle' | 'coverage-or-context';
  query: string;
  numResults: number;
}

const DigestClarifySchema = z.object({
  kind: z.literal('clarify'),
  question: z.string().min(10).max(280),
  reason: z.string().min(5).max(240),
});

const DigestBriefEnvelopeSchema = z.object({
  kind: z.literal('brief'),
  brief: DigestInterestBriefSchema,
});

const DigestInterpretationEnvelopeSchema = z.discriminatedUnion('kind', [
  DigestBriefEnvelopeSchema,
  DigestClarifySchema,
]);

function isProfileCompletelyEmpty(profile: CandidateMarketContext): boolean {
  const hasRole = Boolean(profile.primaryRole && profile.primaryRole.trim().length > 0);
  const hasCompanies = Array.isArray(profile.targetCompanies) && profile.targetCompanies.length > 0;
  const hasTopics = Array.isArray(profile.curatedTopics) && profile.curatedTopics.length > 0;
  return !hasRole && !hasCompanies && !hasTopics;
}

function buildFallbackInterpretation(
  profileContext: CandidateMarketContext,
  sanitizedTurns: SanitizedDigestTurn[]
): DigestInterpretation {
  // FR-002: this degraded path MUST NOT classify intent with keyword lists,
  // taxonomies, or regexes. With no structured profile signal there is nothing
  // non-heuristic to infer from, so ask for clarification instead of guessing.
  if (isProfileCompletelyEmpty(profileContext)) {
    return {
      kind: 'clarify',
      question:
        'What kind of role, industry, or companies are you exploring next so I can tailor your daily news digest?',
      reason:
        'Profile is empty and the completion runtime is unavailable, so no non-heuristic interest brief can be inferred.',
    };
  }

  const userTurns = sanitizedTurns.filter((t) => t.sender === 'user');
  const latestUserText = userTurns.length > 0 ? userTurns[userTurns.length - 1].text : '';

  const profession = profileContext.primaryRole?.trim() || 'Technology Professional';
  const industry = profileContext.curatedTopics[0]?.trim() || 'Technology & AI';
  const company = profileContext.targetCompanies.slice(0, 5);
  const directAngle = latestUserText
    ? latestUserText.slice(0, 140)
    : `Hiring, org strategy, and product developments for ${profession} roles in ${industry}`;
  const adjacentAngle =
    profileContext.curatedTopics[1]?.trim() ||
    `Macro market shifts, platform economics, and tooling reshaping ${industry}`;

  const focusSummary = sanitizeUntrustedWebText(
    `Tracking ${profession} developments in ${industry} alongside ${adjacentAngle.toLowerCase()}.`
  ).slice(0, 240);

  return {
    kind: 'brief',
    brief: {
      focusSummary,
      profession,
      industry,
      company,
      geography: 'Global',
      directAngle,
      adjacentAngle,
      scope: 'macro',
      // FR-002/FR-004: alternate readings come from the LLM brief only; the
      // degraded path never derives them from hardcoded acronym tables.
      alternateReadings: [],
    },
  };
}

/**
 * Infers a structured DigestInterestBrief or a clarify prompt from the candidate's
 * baseline profile and sanitized recent conversation transcript.
 */
export async function interpretDigestBrief(input: {
  profileContext: CandidateMarketContext;
  rawProfile?: Record<string, unknown> | null;
  messages?: RawDigestChatMessage[] | null;
  focusHint?: string | null;
}): Promise<DigestInterpretation> {
  const { profileContext, rawProfile, messages, focusHint } = input;
  const sanitizedTurns = sanitizeChatTranscriptForDigest(messages);

  if (isProfileCompletelyEmpty(profileContext) && sanitizedTurns.length === 0 && (!focusHint || focusHint.trim().length === 0)) {
    return {
      kind: 'clarify',
      question:
        'What roles, industries, or companies are on your radar right now so I can curate your daily digest?',
      reason: 'Both candidate profile and recent chat history are empty.',
    };
  }

  if (isMockEnv()) {
    return buildFallbackInterpretation(profileContext, sanitizedTurns);
  }

  const transcriptBlock =
    sanitizedTurns.length > 0
      ? sanitizedTurns
          .map((t) => `[Turn ${t.turnIndex}] (${t.sender.toUpperCase()}): ${t.text}`)
          .join('\n')
      : 'No recent chat messages.';

  const rawLocation =
    rawProfile && typeof rawProfile.location === 'string' && rawProfile.location.trim()
      ? rawProfile.location.trim()
      : 'Global';

  const focusHintBlock =
    focusHint && focusHint.trim().length > 0
      ? `\n<REFRESH_FOCUS_HINT>\n${focusHint.trim()}\n</REFRESH_FOCUS_HINT>\n`
      : '';

  const prompt = `You are Atlas, an insightful AI Career Account Manager curating a personalized Daily News Digest.
Analyze the candidate's baseline profile and recent conversation turns to infer a structured DigestInterestBrief, OR return a single clarifying question if both sources are too underspecified to run meaningful news queries.

<CANDIDATE_PROFILE>
Primary Role: ${profileContext.primaryRole || 'Unspecified'}
Seniority: ${profileContext.seniorityLevel || 'Unspecified'}
Target Companies: ${profileContext.targetCompanies.join(', ') || 'None'}
Curated Topics: ${profileContext.curatedTopics.join(', ') || 'None'}
Current Employer: ${profileContext.currentEmployer || 'Unspecified'}
Geography: ${rawLocation}
</CANDIDATE_PROFILE>
${focusHintBlock}
<RECENT_CHAT_TRANSCRIPT>
${transcriptBlock}
</RECENT_CHAT_TRANSCRIPT>

<RULES>
1. CONVERSATION OVERRIDE: Recent user chat turns carry the highest weight when the candidate shifts focus, explores a new domain, or asks about specific themes. Use the profile as baseline context when chat is brief.
2. SKEPTICAL / MACRO QUESTIONS: If the candidate asks a skeptical or macro question (e.g., "Is fintech hiring freezing?" or "Will AI replace PMs?"), treat it as an analytical macro interest ("scope": "macro") rather than assuming they abandoned their profession.
3. AMBIGUOUS ACRONYMS: If the candidate uses an acronym with multiple plausible readings (e.g., "PM", "TPM", "GTM"), choose the strongest primary reading for "profession"/"directAngle" and include up to 3 alternative expansions in "alternateReadings".
4. CLARIFY ONLY WHEN UNDERSPECIFIED: Return {"kind": "clarify", "question": "...", "reason": "..."} ONLY when the profile is empty/sparse AND the chat turns contain no concrete profession, industry, company, or topical anchor (for example, "I want out of my current job" with no other context).
5. Return ONLY valid JSON matching one of the two shapes below:
Shape A (brief):
{
  "kind": "brief",
  "brief": {
    "focusSummary": "1-2 sentence header <= 240 chars summarizing what Atlas is tracking today",
    "profession": "Target role/profession",
    "industry": "Primary industry/sector",
    "company": ["Up to 5 relevant companies"],
    "geography": "City/region or Global",
    "directAngle": "Specific direct news angle to search",
    "adjacentAngle": "Non-obvious adjacent market, regulatory, or tooling angle",
    "scope": "macro" | "micro",
    "alternateReadings": ["Optional alternate acronym expansions, max 3"]
  }
}
Shape B (clarify):
{
  "kind": "clarify",
  "question": "Single conversational Account Manager question <= 280 chars",
  "reason": "Brief internal explanation <= 240 chars"
}
</RULES>`;

  try {
    const models = getLlmModels();
    const response = await callLLMWithResponse(prompt, {
      primaryModel: models.primary,
      fallbackModel: models.fallback,
      temperature: 0.2,
      responseMimeType: 'application/json',
    });

    const parsed = JSON.parse(sanitizeJsonOutput(response.text));
    const validated = DigestInterpretationEnvelopeSchema.safeParse(parsed);
    if (validated.success) {
      return validated.data;
    }
  } catch {
    // Fall through to deterministic fallback
  }

  return buildFallbackInterpretation(profileContext, sanitizedTurns);
}

/**
 * Translates a DigestInterestBrief into 3 bounded Exa search queries:
 * 1. direct-target
 * 2. adjacent-angle
 * 3. coverage-or-context (incorporating alternateReadings when present)
 */
export function briefToDigestQueries(brief: DigestInterestBrief): DigestSearchQuery[] {
  const companiesClause =
    brief.company.length > 0 ? ` ${brief.company.slice(0, 2).join(' ')}` : '';
  const geoClause =
    brief.scope === 'micro' && brief.geography && brief.geography.toLowerCase() !== 'global'
      ? ` ${brief.geography}`
      : '';

  const directQuery = `${brief.profession} ${brief.industry} ${brief.directAngle}${companiesClause}${geoClause}`
    .replace(/\s+/g, ' ')
    .trim();

  const adjacentQuery = `${brief.adjacentAngle} ${brief.industry} ${brief.profession}`
    .replace(/\s+/g, ' ')
    .trim();

  const coverageQuery =
    brief.alternateReadings.length > 0
      ? `${brief.alternateReadings.slice(0, 2).join(' ')} ${brief.industry} ${brief.directAngle}`
          .replace(/\s+/g, ' ')
          .trim()
      : `${brief.industry} ${brief.profession} market trends strategy ${brief.geography}`
          .replace(/\s+/g, ' ')
          .trim();

  return [
    { angle: 'direct-target', query: directQuery, numResults: 5 },
    { angle: 'adjacent-angle', query: adjacentQuery, numResults: 5 },
    { angle: 'coverage-or-context', query: coverageQuery, numResults: 5 },
  ];
}

/** Plain-language fallback pick note used when the curation model omits or invalidates one. */
export function buildFallbackWhyPicked(
  brief: DigestInterestBrief,
  matchType: 'direct' | 'adjacent'
): string {
  const note =
    matchType === 'adjacent'
      ? `Surfaced for its adjacent perspective on ${brief.adjacentAngle} alongside your ${brief.profession} focus in ${brief.industry}.`
      : `Picked to track ${brief.directAngle} in ${brief.industry} for your ${brief.profession} focus.`;
  return sanitizeUntrustedWebText(note).slice(0, 320);
}
