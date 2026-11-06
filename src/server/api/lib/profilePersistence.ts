import { adminDb } from './firestore-admin';
import logger from '../../lib/logger';

export interface PersistProfileOptions {
  resumeText?: string;
  source?: string;
}

/**
 * Normalizes a LangGraph profile snapshot for the `user_profiles` read model.
 *
 * Firestore treats `undefined` values as deletes when `ignoreUndefinedProperties`
 * is enabled, so undefined keys are removed before the merge write. This keeps
 * a partial profile snapshot (for example one without `searchBrief`) from
 * clobbering fields that were persisted earlier.
 */
export function normalizeProfileSnapshot(profile: any, options?: PersistProfileOptions): Record<string, any> {
  const snapshot: Record<string, any> = { ...(profile || {}) };

  if (Array.isArray(snapshot.experience)) {
    snapshot.experience = JSON.stringify(snapshot.experience);
  }

  if (options?.resumeText && !snapshot.resumeText) {
    snapshot.resumeText = options.resumeText;
  }

  for (const key of Object.keys(snapshot)) {
    if (snapshot[key] === undefined) {
      delete snapshot[key];
    }
  }

  snapshot.updatedAt = new Date().toISOString();
  return snapshot;
}

/**
 * Persists a profile snapshot into `user_profiles/{uid}`.
 *
 * This is the single write path used by onboarding finalization, profile sync,
 * and the job-finder checkpoint self-heal. Writes are best-effort so a
 * Firestore hiccup never breaks the user-visible onboarding turn.
 */
export async function persistProfileSnapshot(
  uid: string,
  profile: any,
  options?: PersistProfileOptions,
): Promise<boolean> {
  if (!uid || !profile || !adminDb) {
    return false;
  }

  try {
    const snapshot = normalizeProfileSnapshot(profile, options);
    await adminDb.collection('user_profiles').doc(uid).set(snapshot, { merge: true });
    logger.info('[ProfilePersistence] Persisted profile snapshot', {
      uid,
      source: options?.source || 'unknown',
      status: snapshot.status,
      hasSearchBrief: Boolean(snapshot.searchBrief),
      hasResumeText: Boolean(snapshot.resumeText),
    });
    return true;
  } catch (err: any) {
    logger.warn('[ProfilePersistence] Failed to persist profile snapshot', {
      uid,
      source: options?.source || 'unknown',
      error: err?.message,
    });
    return false;
  }
}
