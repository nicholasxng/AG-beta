import { adminStorage } from './firestore-admin';

/**
 * Resume blob storage.
 *
 * Each upload gets an immutable object key so a replacement never overwrites
 * the bytes a client may still be caching, and so a failed upload can be
 * cleaned up without touching the active resume.
 *
 * Production reads bytes through the Admin SDK from a path derived from the
 * verified uid. Test/mock environments have no storage credentials, so they
 * fall back to the caller-supplied download URL; the URL is never trusted in
 * production.
 */

const RESUME_ID_PATTERN = /^[A-Za-z0-9_-]{8,64}$/;

const BUCKET_NAME = () =>
  process.env.FIREBASE_STORAGE_BUCKET || 'ai-career-agency-dev-2026.firebasestorage.app';

export function assertResumeId(value: unknown): string {
  if (typeof value !== 'string' || !RESUME_ID_PATTERN.test(value)) {
    throw new Error('INVALID_RESUME_ID');
  }
  return value;
}

export function resumeObjectPath(uid: string, resumeId: string): string {
  return `resumes/${uid}/${resumeId}`;
}

/** The fixed key used before resume ids existed; removed on the next upload. */
export function legacyResumeObjectPath(uid: string): string {
  return `resumes/${uid}/latest_resume`;
}

export interface DownloadedResume {
  buffer: Buffer;
  contentType?: string;
}

export async function downloadResume(
  uid: string,
  resumeId: string,
  fallbackUrl?: string,
): Promise<DownloadedResume> {
  if (!adminStorage) {
    if (!fallbackUrl) throw new Error('RESUME_NOT_FOUND');
    const response = await fetch(fallbackUrl, { redirect: 'manual' });
    if (!response.ok) {
      throw new Error(`Failed to fetch file from storage: ${response.statusText}`);
    }
    return { buffer: Buffer.from(await response.arrayBuffer()) };
  }

  const file = adminStorage.bucket(BUCKET_NAME()).file(resumeObjectPath(uid, resumeId));
  const [exists] = await file.exists();
  if (!exists) throw new Error('RESUME_NOT_FOUND');

  const [metadata] = await file.getMetadata();
  const [buffer] = await file.download();
  return { buffer, contentType: metadata?.contentType };
}

/** Best-effort deletion. Never fails the request that triggered it. */
export async function deleteResumeObject(storagePath: string | null | undefined): Promise<void> {
  if (!adminStorage || !storagePath) return;
  try {
    await adminStorage.bucket(BUCKET_NAME()).file(storagePath).delete({ ignoreNotFound: true });
  } catch {
    // Storage cleanup is best-effort; the next successful upload retries it.
  }
}
