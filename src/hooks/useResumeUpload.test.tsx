import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useResumeUpload } from './useResumeUpload';
import { replaceResumeApi } from '../lib/apiClient';
import { uploadResumeToStorage } from '../lib/storage';

vi.mock('../lib/apiClient', () => ({
  replaceResumeApi: vi.fn(),
}));

vi.mock('../lib/storage', () => ({
  uploadResumeToStorage: vi.fn(),
}));

describe('useResumeUpload hook', () => {
  const mockOnSave = vi.fn().mockResolvedValue(undefined);
  const mockSetJsonText = vi.fn();
  const mockSetError = vi.fn();
  const mockOnMessagesReceived = vi.fn();

  const defaultProps = {
    threadId: 'thread-123',
    userId: 'user-456',
    onSave: mockOnSave,
    setJsonText: mockSetJsonText,
    setError: mockSetError,
    onMessagesReceived: mockOnMessagesReceived,
  };

  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  // Tests: Resume Upload hooks logic
  it('should upload resume and call onSave with extracted profile', async () => {
    vi.mocked(uploadResumeToStorage).mockResolvedValue('gs://bucket/resume.pdf');
    vi.mocked(replaceResumeApi).mockResolvedValue({
      profile: { name: 'John Doe' },
      messages: [{ text: 'Resume updated' }],
    });

    const { result } = renderHook(() => useResumeUpload(defaultProps));

    const file = new File(['dummy content'], 'resume.pdf', { type: 'application/pdf' });
    const event = { target: { files: [file] } } as unknown as React.ChangeEvent<HTMLInputElement>;

    await act(async () => {
      await result.current.handleFileChange(event);
    });

    expect(uploadResumeToStorage).toHaveBeenCalledWith('user-456', file);
    expect(replaceResumeApi).toHaveBeenCalledWith('thread-123', 'gs://bucket/resume.pdf', 'application/pdf');
    expect(mockSetJsonText).toHaveBeenCalledWith(JSON.stringify({ name: 'John Doe' }, null, 2));
    expect(mockOnSave).toHaveBeenCalledWith({ name: 'John Doe' });
    expect(mockOnMessagesReceived).toHaveBeenCalledWith([{ text: 'Resume updated' }]);
    expect(mockSetError).toHaveBeenCalledWith(null);
  });

  it('should set error if threadId or userId is missing', async () => {
    const { result } = renderHook(() => useResumeUpload({ ...defaultProps, threadId: null }));

    const file = new File(['dummy content'], 'resume.pdf', { type: 'application/pdf' });
    const event = { target: { files: [file] } } as unknown as React.ChangeEvent<HTMLInputElement>;

    await act(async () => {
      await result.current.handleFileChange(event);
    });

    expect(mockSetError).toHaveBeenCalledWith('Cannot upload resume: Missing thread ID or user context.');
    expect(uploadResumeToStorage).not.toHaveBeenCalled();
  });

  it('should set error if file is too large', async () => {
    const { result } = renderHook(() => useResumeUpload(defaultProps));

    const largeFile = new File(['a'.repeat(6 * 1024 * 1024)], 'large.pdf', { type: 'application/pdf' });
    Object.defineProperty(largeFile, 'size', { value: 6 * 1024 * 1024 });
    const event = { target: { files: [largeFile] } } as unknown as React.ChangeEvent<HTMLInputElement>;

    await act(async () => {
      await result.current.handleFileChange(event);
    });

    expect(mockSetError).toHaveBeenCalledWith(
      'Failed to upload resume: File is too large. Please select a file under 5MB.',
    );
    expect(uploadResumeToStorage).not.toHaveBeenCalled();
  });

  it('should handle API errors during upload', async () => {
    vi.mocked(uploadResumeToStorage).mockResolvedValue('gs://bucket/resume.pdf');
    vi.mocked(replaceResumeApi).mockRejectedValue(new Error('API failed'));

    const { result } = renderHook(() => useResumeUpload(defaultProps));

    const file = new File(['dummy content'], 'resume.pdf', { type: 'application/pdf' });
    const event = { target: { files: [file] } } as unknown as React.ChangeEvent<HTMLInputElement>;

    await act(async () => {
      await result.current.handleFileChange(event);
    });

    expect(mockSetError).toHaveBeenCalledWith('Failed to upload resume: API failed');
  });
});
