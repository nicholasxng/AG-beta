import { replaceResumeApi } from './apiClient';
import { uploadResumeToStorage } from './storage';
import { chatStore } from './ChatStore';

/**
 * Client-side resume replacement.
 *
 * A replacement is a two-step flow (store the file, then ask the server to
 * extract and merge it). The server may accept the upload but reject the
 * *document* when the extracted text does not look like a resume; callers must
 * distinguish those outcomes so a rejection is never reported as a success.
 */

const MAX_RESUME_FILE_SIZE = 5 * 1024 * 1024;

const DEFAULT_REJECTION_WARNING =
  'This file does not look like a resume. Your existing profile and resume have been kept unchanged.';

export type ReplaceResumeResult =
  | { ok: true; profile: any; messages: any[] }
  | { ok: false; warning: string };

export interface ResumeFileMeta {
  fileName: string;
  updatedAt: string;
}

const resumeMetaKey = (userId: string) => `atlas:resume-meta:${userId}`;

/**
 * Client-side metadata for the active resume file.
 *
 * The server stores the extracted resume, not the uploaded file name, so the
 * original name is kept on the device that performed the upload. A missing
 * entry simply means the file was uploaded elsewhere.
 */
export function readResumeFileMeta(userId: string | null | undefined): ResumeFileMeta | null {
  if (!userId || typeof localStorage === 'undefined') return null;
  try {
    const raw = localStorage.getItem(resumeMetaKey(userId));
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed.fileName !== 'string') return null;
    return {
      fileName: parsed.fileName,
      updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : new Date().toISOString(),
    };
  } catch {
    return null;
  }
}

function recordResumeFileMeta(userId: string, fileName: string): void {
  if (typeof localStorage === 'undefined') return;
  try {
    const meta: ResumeFileMeta = { fileName, updatedAt: new Date().toISOString() };
    localStorage.setItem(resumeMetaKey(userId), JSON.stringify(meta));
  } catch {
    // Metadata is a convenience for the Documents card; never block the upload.
  }
}

/**
 * Surfaces the server's merge confirmation in the chat.
 *
 * The route persists the acknowledgement to chat history, but the chat is a
 * live client store: without this the message only appears after a reload.
 */
function appendAcknowledgements(messages: Array<{ role?: string; content?: unknown }> | undefined): void {
  if (!Array.isArray(messages) || messages.length === 0) return;

  const now = new Date().toISOString();
  const additions = messages
    .filter((message) => typeof message?.content === 'string' && message.content.trim().length > 0)
    .map((message, index) => ({
      id: `${Date.now()}-${index}-${Math.random().toString(36).slice(2, 8)}`,
      text: message.content as string,
      sender: (message.role === 'assistant' || message.role === 'coach' ? 'coach' : 'user') as 'coach' | 'user',
      timestamp: now,
    }));

  if (additions.length === 0) return;

  chatStore.setState((state) => ({ messages: [...state.messages, ...additions] }));
}

/**
 * Uploads a replacement resume and merges it into the user's profile.
 *
 * Returns a discriminated result so every caller can distinguish "the server
 * accepted the document" from "the server kept the existing profile because
 * the document was not a resume" without inspecting the raw payload.
 */
export async function replaceResume(
  threadId: string | null | undefined,
  userId: string | null | undefined,
  file: File,
): Promise<ReplaceResumeResult> {
  if (!threadId || !userId) {
    throw new Error('Cannot upload resume: Missing thread ID or user context.');
  }

  if (file.size > MAX_RESUME_FILE_SIZE) {
    throw new Error('File is too large. Please select a file under 5MB.');
  }

  // 1. Upload to Firebase Storage under a new immutable key
  const uploaded = await uploadResumeToStorage(userId, file);

  // 2. Call our backend endpoint to extract and perform Smart Merge
  const data = await replaceResumeApi(threadId, {
    resumeId: uploaded.resumeId,
    fileName: file.name,
    resumeStorageUrl: uploaded.downloadURL,
    mimeType: file.type,
  });

  // A 200 response with success:false means the document was rejected (for
  // example meeting minutes or a scanned PDF) and the existing profile stands.
  if (data?.success === false || !data?.profile) {
    return {
      ok: false,
      warning: data?.extraction_warning || DEFAULT_REJECTION_WARNING,
    };
  }

  recordResumeFileMeta(userId, file.name);
  appendAcknowledgements(data.messages);

  return {
    ok: true,
    profile: data.profile,
    messages: data.messages || [],
  };
}
