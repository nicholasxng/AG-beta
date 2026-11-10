import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useOnboardingUpload } from './useOnboardingUpload';
import { uploadResumeToStorage } from '../lib/storage';
import { uploadResumeApi, initOnboardingThreadApi } from '../lib/apiClient';
import React from 'react';

vi.mock('../lib/auth', () => ({
  auth: { currentUser: { uid: 'user-123' } },
}));

vi.mock('../lib/storage', () => ({
  uploadResumeToStorage: vi.fn(),
}));

vi.mock('../lib/apiClient', () => ({
  uploadResumeApi: vi.fn(),
  initOnboardingThreadApi: vi.fn(),
}));

describe('useOnboardingUpload hook', () => {
  const intentOptions = [
    { id: 'job_search', label: 'Job Search', icon: <div /> },
    { id: 'resume_review', label: 'Resume Review', icon: <div /> },
  ];

  const defaultProps = {
    intent: 'job_search',
    intentOptions,
    onComplete: vi.fn(),
  };

  beforeEach(() => {
    vi.clearAllMocks();
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('should initialize with welcome step', () => {
    const { result } = renderHook(() => useOnboardingUpload(defaultProps));
    expect(result.current.step).toBe('welcome');
    expect(result.current.error).toBeNull();
  });

  describe('handleFileChange', () => {
    it('should set error if file is too large', async () => {
      const { result } = renderHook(() => useOnboardingUpload(defaultProps));

      const largeFile = new File(['a'.repeat(11 * 1024 * 1024)], 'large.pdf', { type: 'application/pdf' });
      Object.defineProperty(largeFile, 'size', { value: 11 * 1024 * 1024 });

      const event = { target: { files: [largeFile] } } as unknown as React.ChangeEvent<HTMLInputElement>;

      await act(async () => {
        await result.current.handleFileChange(event);
      });

      expect(result.current.error).toBe('File is too large. Please upload a file smaller than 10MB.');
      expect(uploadResumeToStorage).not.toHaveBeenCalled();
    });

    it('should set error if file type is invalid', async () => {
      const { result } = renderHook(() => useOnboardingUpload(defaultProps));

      const invalidFile = new File(['dummy'], 'image.png', { type: 'image/png' });
      const event = { target: { files: [invalidFile] } } as unknown as React.ChangeEvent<HTMLInputElement>;

      await act(async () => {
        await result.current.handleFileChange(event);
      });

      expect(result.current.error).toBe('Invalid file type. Please upload a PDF file.');
      expect(uploadResumeToStorage).not.toHaveBeenCalled();
    });

    it('should reject .docx files (PDF-only uploads per spec Assumption #3)', async () => {
      const { result } = renderHook(() => useOnboardingUpload(defaultProps));

      const docxFile = new File(['dummy'], 'resume.docx', {
        type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      });
      const event = { target: { files: [docxFile] } } as unknown as React.ChangeEvent<HTMLInputElement>;

      await act(async () => {
        await result.current.handleFileChange(event);
      });

      expect(result.current.error).toBe('Invalid file type. Please upload a PDF file.');
      expect(uploadResumeToStorage).not.toHaveBeenCalled();
    });

    it('should successfully upload resume and advance to voicemail step', async () => {
      vi.mocked(uploadResumeToStorage).mockResolvedValue({ resumeId: 'rid-12345', storagePath: 'resumes/user-1/rid-12345', downloadURL: 'gs://bucket/resume.pdf' });
      vi.mocked(uploadResumeApi).mockResolvedValue({
        thread_id: 'thread-456',
        profile: { name: 'Alice' },
      });

      const { result } = renderHook(() => useOnboardingUpload(defaultProps));

      const file = new File(['dummy content'], 'resume.pdf', { type: 'application/pdf' });
      const event = { target: { files: [file] } } as unknown as React.ChangeEvent<HTMLInputElement>;

      let promise: any;
      act(() => {
        promise = result.current.handleFileChange(event);
      });

      await act(async () => {
        await vi.runAllTimersAsync();
      });

      await promise;

      expect(uploadResumeToStorage).toHaveBeenCalledWith('user-123', file);
      expect(uploadResumeApi).toHaveBeenCalledWith(
        {
          resumeId: 'rid-12345',
          fileName: 'resume.pdf',
          resumeStorageUrl: 'gs://bucket/resume.pdf',
          mimeType: 'application/pdf',
        },
        'Job Search',
        'user-123',
      );
      expect(result.current.step).toBe('voicemail');
      expect(result.current.error).toBeNull();
    });

    it('should handle api error and revert to upload step', async () => {
      vi.mocked(uploadResumeToStorage).mockResolvedValue({ resumeId: 'rid-12345', storagePath: 'resumes/user-1/rid-12345', downloadURL: 'gs://bucket/resume.pdf' });
      vi.mocked(uploadResumeApi).mockRejectedValue(new Error('Backend error'));

      const { result } = renderHook(() => useOnboardingUpload(defaultProps));

      // First manually set it to upload step to verify the reset logic
      act(() => {
        result.current.setStep('upload');
      });

      const file = new File(['dummy content'], 'resume.pdf', { type: 'application/pdf' });
      const event = { target: { files: [file] } } as unknown as React.ChangeEvent<HTMLInputElement>;

      await act(async () => {
        await result.current.handleFileChange(event);
      });

      expect(result.current.step).toBe('upload');
      expect(result.current.error).toBe('Backend error');
    });
  });

  describe('handleFinish', () => {
    it('should call onComplete with uploadResult if available', async () => {
      vi.mocked(uploadResumeToStorage).mockResolvedValue({ resumeId: 'rid-12345', storagePath: 'resumes/user-1/rid-12345', downloadURL: 'gs://bucket/resume.pdf' });
      vi.mocked(uploadResumeApi).mockResolvedValue({
        thread_id: 'thread-789',
        profile: { name: 'Bob' },
      });

      const { result } = renderHook(() => useOnboardingUpload(defaultProps));

      const file = new File(['dummy content'], 'resume.pdf', { type: 'application/pdf' });
      const event = { target: { files: [file] } } as unknown as React.ChangeEvent<HTMLInputElement>;

      let promise: any;
      act(() => {
        promise = result.current.handleFileChange(event);
      });

      await act(async () => {
        await vi.runAllTimersAsync();
      });
      await promise;

      await act(async () => {
        await result.current.handleFinish();
      });

      expect(defaultProps.onComplete).toHaveBeenCalledWith('thread-789', { name: 'Bob' });
      expect(initOnboardingThreadApi).not.toHaveBeenCalled();
    });

    it('should init thread and call onComplete if no uploadResult is present', async () => {
      vi.mocked(initOnboardingThreadApi).mockResolvedValue({
        thread_id: 'thread-new',
        profile: {},
      });

      const { result } = renderHook(() => useOnboardingUpload(defaultProps));

      await act(async () => {
        await result.current.handleFinish();
      });

      expect(initOnboardingThreadApi).toHaveBeenCalledWith('Job Search', 'user-123');
      expect(defaultProps.onComplete).toHaveBeenCalledWith('thread-new', {});
    });

    it('should handle initOnboardingThreadApi error and revert to upload step', async () => {
      vi.mocked(initOnboardingThreadApi).mockRejectedValue(new Error('Init failed'));

      const { result } = renderHook(() => useOnboardingUpload(defaultProps));

      await act(async () => {
        await result.current.handleFinish();
      });

      expect(result.current.step).toBe('upload');
      expect(result.current.error).toBe('Init failed');
    });
  });
});
