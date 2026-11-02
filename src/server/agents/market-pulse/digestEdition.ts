import { randomUUID } from 'crypto';
import { adminDb, getChatHistoryAdmin } from '../../api/lib/firestore-admin';
import logger from '../../lib/logger';
import { PhemeContextSource } from './contextSource';
import {
  briefToDigestQueries,
  curateDigestArticles,
  filterAndDedupeSources,
  interpretDigestBrief,
  sanitizeChatTranscriptForDigest,
  type RawDigestChatMessage,
} from './digestBrief';
import { executeExaDigestRetrieval } from './digestRetrieval';
import { collectSevenDayCanonicalUrls } from './digestPagination';
import { DailyDigestEditionSchema, type DailyDigestEdition } from './types';

export async function loadPersistedEditions(candidateId: string): Promise<DailyDigestEdition[]> {
  try {
    const colRef = adminDb.collection(`user_profiles/${candidateId}/daily_digests`);
    const snap = await colRef.get();
    if (!snap || snap.empty || !Array.isArray(snap.docs)) {
      return [];
    }

    const editions: DailyDigestEdition[] = [];
    for (const doc of snap.docs) {
      const data = doc.data();
      if (!data) continue;
      const parsed = DailyDigestEditionSchema.safeParse({
        id: doc.id,
        ...data,
      });
      if (parsed.success) {
        editions.push(parsed.data);
      }
    }

    editions.sort(
      (a, b) => new Date(b.generatedAt).getTime() - new Date(a.generatedAt).getTime()
    );
    return editions;
  } catch (err) {
    logger.warn('[DigestService] Failed to load persisted editions', { candidateId, err });
    return [];
  }
}

export async function generateAndPersistEdition(params: {
  candidateId: string;
  calendarDate: string;
  trigger: 'daily_initial' | 'chat_refresh';
  existingEditions: DailyDigestEdition[];
  focusHint?: string;
}): Promise<
  | { kind: 'created'; edition: DailyDigestEdition }
  | { kind: 'clarify'; question: string; reason: string }
> {
  const { candidateId, calendarDate, trigger, existingEditions, focusHint } = params;
  const contextSource = new PhemeContextSource();
  const profileContext = await contextSource.hydrate(candidateId);

  let rawMessages: RawDigestChatMessage[] = [];
  try {
    const history = await getChatHistoryAdmin(candidateId, 30);
    rawMessages = history.map((m) => ({
      id: m.id,
      sender: m.sender,
      text: m.text,
      jobContext: m.jobContext,
      articleContext: m.articleContext,
    }));
  } catch {
    // Keep the already-initialized empty list when history hydration fails.
  }

  if (focusHint && focusHint.trim().length > 0) {
    rawMessages = [
      ...rawMessages,
      {
        sender: 'user',
        text: focusHint.trim(),
      },
    ];
  }

  const interpretation = await interpretDigestBrief({
    profileContext,
    messages: rawMessages,
  });

  if (interpretation.kind === 'clarify') {
    return {
      kind: 'clarify',
      question: interpretation.question,
      reason: interpretation.reason,
    };
  }

  const brief = interpretation.brief;
  const queries = briefToDigestQueries(brief);
  const rawExaResults = await executeExaDigestRetrieval(queries, calendarDate, trigger);

  const seen7d = collectSevenDayCanonicalUrls(existingEditions);
  const candidateSources = filterAndDedupeSources(rawExaResults, seen7d);

  if (candidateSources.length === 0) {
    throw new Error('NO_VALID_DIGEST_SOURCES');
  }

  const editionId = `dig-${calendarDate}-${randomUUID().slice(0, 8)}`;
  const generatedAt = new Date().toISOString();
  const sanitizedTurns = sanitizeChatTranscriptForDigest(rawMessages);

  const curated = await curateDigestArticles({
    editionId,
    surfacedAt: generatedAt,
    profileContext,
    brief,
    sanitizedTurns,
    sources: candidateSources,
    primaryCount: 6,
    maxOverflowCount: 4,
  });

  const edition: DailyDigestEdition = DailyDigestEditionSchema.parse({
    id: editionId,
    candidateId,
    calendarDate,
    generatedAt,
    trigger,
    focusSummary: brief.focusSummary,
    articles: curated.articles,
    overflowArticles: curated.overflowArticles,
  });

  await adminDb
    .doc(`user_profiles/${candidateId}/daily_digests/${edition.id}`)
    .set(edition);

  return { kind: 'created', edition };
}
