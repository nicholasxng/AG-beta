import { ref, uploadBytes, getDownloadURL } from 'firebase/storage';
import { storage } from './firebase';

export interface UploadedResume {
  resumeId: string;
  storagePath: string;
  downloadURL: string;
}

/**
 * Stores a resume under an immutable per-upload key.
 *
 * The key is never reused: replacing a resume writes a new object, promotes it
 * on the profile, and deletes the superseded blob. That avoids serving stale
 * cached bytes from a fixed key and keeps storage at exactly one live resume.
 */
export async function uploadResumeToStorage(userId: string, file: File): Promise<UploadedResume> {
  const resumeId = crypto.randomUUID();
  const storagePath = `resumes/${userId}/${resumeId}`;
  const storageRef = ref(storage, storagePath);
  await uploadBytes(storageRef, file, { contentType: file.type || 'application/pdf' });
  const downloadURL = await getDownloadURL(storageRef);
  return { resumeId, storagePath, downloadURL };
}

export async function getResumeDownloadUrl(storagePath: string): Promise<string> {
  return getDownloadURL(ref(storage, storagePath));
}
