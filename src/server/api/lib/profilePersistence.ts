import { adminDb } from './firestore-admin';
import logger from '../../lib/logger';
import type { ResumeData } from '../../../shared/types';
import { normalizeSearchBriefShape } from '../../../shared/lib/searchBriefShape';

export interface PersistProfileOptions {
  resume?: ResumeData;
  source?: string;
}

export interface ProfileRepairPatch {
  searchBrief?: any;
  resume?: ResumeData;
  nextRole?: unknown;
  experience?: unknown;
  skills?: unknown;
  status?: 'COMPLETE';
}

/**
 * Coerces legacy structured profile values into a display string.
 *
 * Earlier onboarding versions could persist `nextRole` as an object such as
 * `{ floor_title, target_title_two_years }`. `ProfileZodSchema` only accepts a
 * string, so returning the raw object breaks profile-editor saves.
 */
export function coerceProfileString(value: unknown): string | undefined {
  if (typeof value === 'string') {
    const trimmed = value.trim();
    return trimmed || undefined;
  }

  if (Array.isArray(value)) {
    const parts = value
      .map(coerceProfileString)
      .filter((part): part is string => Boolean(part));
    return parts.length > 0 ? parts.join(', ') : undefined;
  }

  if (value && typeof value === 'object') {
    const record = value as Record<string, unknown>;
    for (const key of [
      'floor_title',
      'target_title_two_years',
      'role_titles',
      'titles',
      'exampleRoleTitles',
      'value',
      'text',
    ]) {
      const text = coerceProfileString(record[key]);
      if (text) return text;
    }
  }

  return undefined;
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

  if (snapshot.searchBrief) {
    snapshot.searchBrief =
      normalizeSearchBriefShape(snapshot.searchBrief, snapshot.nextRole) ?? snapshot.searchBrief;
  }

  if (Array.isArray(snapshot.experience)) {
    snapshot.experience = JSON.stringify(snapshot.experience);
  }

  if (options?.resume) {
    snapshot.resume = options.resume;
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
      hasResume: Boolean(snapshot.resume),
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
 * Repairs missing or stale read-model fields from a checkpoint fallback.
 *
 * This is deliberately narrower than `persistProfileSnapshot`: it runs inside a
 * transaction, re-reads the document, and never overwrites a field that another
 * writer (profile-sync, finalize, stream) has already populated. The only field
 * allowed to change despite being present is `status`, which may be advanced
 * from `VERIFYING` to `COMPLETE` but never downgraded.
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
        updates.searchBrief =
          normalizeSearchBriefShape(patch.searchBrief, existing.nextRole ?? patch.nextRole) ?? patch.searchBrief;
      }
      if (patch.resume && !existing.resume) {
        updates.resume = patch.resume;
      }

      const nextRole = coerceProfileString(patch.nextRole);
      if (nextRole && !existing.nextRole) {
        updates.nextRole = nextRole;
      }
      if (patch.experience && !existing.experience) {
        updates.experience = Array.isArray(patch.experience) ? JSON.stringify(patch.experience) : patch.experience;
      }
      if (
        Array.isArray(patch.skills) &&
        patch.skills.length > 0 &&
        (!Array.isArray(existing.skills) || existing.skills.length === 0)
      ) {
        updates.skills = patch.skills;
      }
      if (patch.status === 'COMPLETE' && existing.status !== 'COMPLETE') {
        updates.status = 'COMPLETE';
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
