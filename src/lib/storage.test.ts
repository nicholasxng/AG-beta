import { describe, it, expect, vi } from 'vitest';
import { uploadResumeToStorage } from './storage';
import { uploadBytes, getDownloadURL } from 'firebase/storage';

vi.mock('firebase/storage', () => ({
  ref: vi.fn(),
  uploadBytes: vi.fn().mockResolvedValue({}),
  getDownloadURL: vi.fn().mockResolvedValue('https://example.com/resume.pdf'),
}));

vi.mock('./firebase', () => ({
  storage: {},
}));

// Tests: Firebase Storage upload utility
describe('uploadResumeToStorage', () => {
  it('should upload a resume and return the download URL', async () => {
    // Arrange
    const mockUserId = 'user123';
    const mockFile = new File(['test content'], 'resume.pdf', { type: 'application/pdf' });
    const mockDownloadUrl = 'https://example.com/resume.pdf';

    // Act
    const result = await uploadResumeToStorage(mockUserId, mockFile);

    // Assert
    expect(uploadBytes).toHaveBeenCalled();
    expect(getDownloadURL).toHaveBeenCalled();
    expect(result).toBe(mockDownloadUrl);
  });

  it('should throw an error when uploadBytes fails', async () => {
    // Arrange
    const mockUserId = 'user123';
    const mockFile = new File(['test content'], 'resume.pdf', { type: 'application/pdf' });
    const mockError = new Error('Upload failed');

    vi.mocked(uploadBytes).mockRejectedValueOnce(mockError);

    // Act & Assert
    await expect(uploadResumeToStorage(mockUserId, mockFile)).rejects.toThrow('Upload failed');
  });
});
