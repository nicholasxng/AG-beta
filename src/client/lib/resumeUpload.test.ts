import { describe, it, expect, vi, beforeEach } from 'vitest';
import { replaceResume, readResumeFileMeta } from './resumeUpload';
import { replaceResumeApi } from './apiClient';
import { uploadResumeToStorage } from './storage';
import { chatStore } from './ChatStore';

vi.mock('./apiClient', () => ({ replaceResumeApi: vi.fn() }));
vi.mock('./storage', () => ({ uploadResumeToStorage: vi.fn() }));

const file = (name = 'resume.pdf') =>
  new File(['resume content'], name, { type: 'application/pdf' });

describe('replaceResume', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    chatStore.reset();
  });

  it('returns the merged profile and records the file name on success', async () => {
    vi.mocked(uploadResumeToStorage).mockResolvedValue({ resumeId: 'rid-12345', storagePath: 'resumes/user-1/rid-12345', downloadURL: 'gs://bucket/resume.pdf' });
    vi.mocked(replaceResumeApi).mockResolvedValue({
      success: true,
      profile: { name: 'Nicholas Ng' },
      messages: [{ role: 'assistant', content: 'Merged' }],
    });

    const result = await replaceResume('thread-1', 'user-1', file('My_Resume.pdf'));

    expect(uploadResumeToStorage).toHaveBeenCalledWith('user-1', expect.any(File));
    expect(replaceResumeApi).toHaveBeenCalledWith('thread-1', {
      resumeId: 'rid-12345',
      fileName: 'My_Resume.pdf',
      resumeStorageUrl: 'gs://bucket/resume.pdf',
      mimeType: 'application/pdf',
    });
    expect(result).toEqual({
      ok: true,
      profile: { name: 'Nicholas Ng' },
      messages: [{ role: 'assistant', content: 'Merged' }],
    });
    expect(readResumeFileMeta('user-1')?.fileName).toBe('My_Resume.pdf');

    // The merge acknowledgement must appear in the live chat, not only after a reload.
    const chatMessages = chatStore.getState().messages;
    expect(chatMessages).toHaveLength(1);
    expect(chatMessages[0]).toMatchObject({ text: 'Merged', sender: 'coach' });
  });

  it('returns ok:false with the server warning when the document is rejected', async () => {
    vi.mocked(uploadResumeToStorage).mockResolvedValue({ resumeId: 'rid-12345', storagePath: 'resumes/user-1/rid-12345', downloadURL: 'gs://bucket/resume.pdf' });
    vi.mocked(replaceResumeApi).mockResolvedValue({
      success: false,
      extraction_warning: 'This file does not look like a resume.',
      profile: { name: 'Existing' },
    });

    const result = await replaceResume('thread-1', 'user-1', file('minutes.pdf'));

    expect(result).toEqual({ ok: false, warning: 'This file does not look like a resume.' });
    // A rejection must not overwrite the stored file name or post a chat ack.
    expect(readResumeFileMeta('user-1')).toBeNull();
    expect(chatStore.getState().messages).toHaveLength(0);
  });

  it('falls back to a default warning when the server omits extraction_warning', async () => {
    vi.mocked(uploadResumeToStorage).mockResolvedValue({ resumeId: 'rid-12345', storagePath: 'resumes/user-1/rid-12345', downloadURL: 'gs://bucket/resume.pdf' });
    vi.mocked(replaceResumeApi).mockResolvedValue({ success: false });

    const result = await replaceResume('thread-1', 'user-1', file());

    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.warning).toMatch(/does not look like a resume/i);
  });

  it('throws when the file exceeds the size limit', async () => {
    const big = file();
    Object.defineProperty(big, 'size', { value: 6 * 1024 * 1024 });

    await expect(replaceResume('thread-1', 'user-1', big)).rejects.toThrow(/under 5MB/i);
    expect(uploadResumeToStorage).not.toHaveBeenCalled();
  });

  it('throws when thread or user context is missing', async () => {
    await expect(replaceResume(null, 'user-1', file())).rejects.toThrow(/Missing thread ID/i);
    await expect(replaceResume('thread-1', undefined, file())).rejects.toThrow(/Missing thread ID/i);
  });
});
