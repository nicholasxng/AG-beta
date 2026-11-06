import { adminDb } from './firestore-admin';
import logger from '../../lib/logger';

export interface CheckpointProfileSnapshot {
  profile: any;
  resumeText?: string;
}

/**
 * Extracts the profile payload from a raw checkpoint document value.
 * Returns null for malformed or non-profile checkpoints.
 */
export function extractProfileFromCheckpointData(raw: any): CheckpointProfileSnapshot | null {
  if (!raw) {
    return null;
  }

  try {
    const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
    const values = parsed?.channel_values;
    if (!values || typeof values !== 'object' || !values.profile || typeof values.profile !== 'object') {
      return null;
    }

    return {
      profile: values.profile,
      resumeText: typeof values.resumeText === 'string' ? values.resumeText : undefined,
    };
  } catch {
    return null;
  }
}

/**
 * Reads the latest profile out of the LangGraph checkpoint document.
 *
 * The checkpoint is the conversational source of truth. It is only used as a
 * fallback when the `user_profiles` read model is missing data (for example
 * immediately after onboarding completes), never as a replacement for the
 * read model in normal operation.
 */
export async function readProfileFromCheckpoint(uid: string): Promise<CheckpointProfileSnapshot | null> {
  if (!uid || !adminDb) {
    return null;
  }

  try {
    const snap = await adminDb.collection('checkpoints').doc(uid).get();
    if (!snap?.exists) {
      return null;
    }

    return extractProfileFromCheckpointData(snap.data()?.checkpointData);
  } catch (err: any) {
    logger.warn('[ProfileCheckpoint] Failed to read checkpoint profile', {
      uid,
      error: err?.message,
    });
    return null;
  }
}
