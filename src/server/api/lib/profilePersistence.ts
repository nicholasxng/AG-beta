import { adminDb } from './firestore-admin';
import logger from '../../lib/logger';
import type { ResumeData } from '../../../shared/types';

export interface PersistProfileOptions {
  resumeText?: string;
  resume?: ResumeData;
  source?: string;
}

export interface ProfileRepairPatch {
  searchBrief?: any;
  resume?: ResumeData;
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

  if (options?.resume) {
    snapshot.resume = options.resume;
  } else if (options?.resumeText && !snapshot.resumeText) {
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

/**
 * Repairs only missing read-model fields from a checkpoint fallback.
 *
 * This is deliberately narrower than `persistProfileSnapshot`: it runs inside a
 * transaction, re-reads the document, and never overwrites a field that another
 * writer (profile-sync, finalize, stream) has already populated.
 */
export async function healProfileSnapshot(uid: string, patch: ProfileRepairPatch): Promise<boolean> {
  if (!uid || !adminDb) {
    return false;
  }

  try {
    const ref = adminDb.collection('user_profiles').doc(uid);
    return await adminDb.runTransaction(async (tx: any) => {
      const snap = await tx.get(ref);
      const existing = snap?.exists ? snap.data() || {} : {};
      const updates: Record<string, any> = {};

      if (patch.searchBrief && !existing.searchBrief) {
        updates.searchBrief = patch.searchBrief;
      }
      if (patch.resume && !existing.resume) {
        updates.resume = patch.resume;
      }

      if (Object.keys(updates).length === 0) {
        return false;
      }

      updates.updatedAt = new Date().toISOString();
      tx.set(ref, updates, { merge: true });
      logger.info('[ProfilePersistence] Healed missing profile fields', {
        uid,
        fields: Object.keys(updates).filter((key) => key !== 'updatedAt'),
      });
      return true;
    });
  } catch (err: any) {
    logger.warn('[ProfilePersistence] Failed to heal profile snapshot', {
      uid,
      error: err?.message,
    });
    return false;
  }
}
