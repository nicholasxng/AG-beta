import { describe, it, expect, vi, beforeEach } from 'vitest';
import { uploadResumeToStorage } from './storage';
import { ref, uploadBytes, getDownloadURL } from 'firebase/storage';

// Mock firebase storage
vi.mock('firebase/storage', () => ({
  ref: vi.fn(),
  uploadBytes: vi.fn(),
  getDownloadURL: vi.fn(),
}));

// Mock local firebase instance
vi.mock('./firebase', () => ({
  storage: {}, // dummy object
}));

describe('storage utility functions', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('uploadResumeToStorage', () => {
    // Tests: Storage module uploading logic for resumes
    it('successfully uploads a file and returns its download URL', async () => {
      const mockFile = new File(['dummy content'], 'resume.pdf', { type: 'application/pdf' });
      const mockUserId = 'user123';
      const mockStorageRef = { _isRef: true }; // dummy ref object
      const mockUrl = 'https://example.com/resume.pdf';

      vi.mocked(ref).mockReturnValue(mockStorageRef as any);
      vi.mocked(uploadBytes).mockResolvedValue({} as any);
      vi.mocked(getDownloadURL).mockResolvedValue(mockUrl);

      const result = await uploadResumeToStorage(mockUserId, mockFile);

      expect(ref).toHaveBeenCalledWith(
        expect.anything(),
        expect.stringMatching(new RegExp(`^resumes/${mockUserId}/[A-Za-z0-9-]{8,64}$`)),
      );
      expect(uploadBytes).toHaveBeenCalledWith(mockStorageRef, mockFile, { contentType: 'application/pdf' });
      expect(getDownloadURL).toHaveBeenCalledWith(mockStorageRef);
      expect(result.downloadURL).toBe(mockUrl);
      expect(result.storagePath).toMatch(new RegExp(`^resumes/${mockUserId}/[A-Za-z0-9-]{8,64}$`));
      expect(result.resumeId).toMatch(/^[A-Za-z0-9-]{8,64}$/);
    });

    // Tests: Error handling when uploadBytes fails
    it('throws an error if uploadBytes fails', async () => {
      const mockFile = new File(['dummy content'], 'resume.pdf', { type: 'application/pdf' });
      const mockUserId = 'user123';
      const mockError = new Error('Upload failed');

      vi.mocked(ref).mockReturnValue({} as any);
      vi.mocked(uploadBytes).mockRejectedValue(mockError);

      await expect(uploadResumeToStorage(mockUserId, mockFile)).rejects.toThrow('Upload failed');
      expect(getDownloadURL).not.toHaveBeenCalled();
    });

    // Tests: Error handling when getDownloadURL fails
    it('throws an error if getDownloadURL fails', async () => {
      const mockFile = new File(['dummy content'], 'resume.pdf', { type: 'application/pdf' });
      const mockUserId = 'user123';
      const mockError = new Error('Failed to get URL');

      vi.mocked(ref).mockReturnValue({} as any);
      vi.mocked(uploadBytes).mockResolvedValue({} as any);
      vi.mocked(getDownloadURL).mockRejectedValue(mockError);

      await expect(uploadResumeToStorage(mockUserId, mockFile)).rejects.toThrow('Failed to get URL');
    });
  });
});
