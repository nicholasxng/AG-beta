import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, act, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom';
import { getDoc } from 'firebase/firestore';
import { getDownloadURL } from 'firebase/storage';
import { DocumentsView } from './DocumentsView';
import { AuthContext } from '../../hooks/useAuth';
import { WorkflowStateContext } from '../../hooks/useAgentWorkflow';
import { readResumeFileMeta, replaceResume } from '../../lib/resumeUpload';

vi.mock('firebase/firestore', () => ({
  doc: vi.fn(() => 'profile-ref'),
  getDoc: vi.fn(),
}));

vi.mock('firebase/storage', () => ({
  ref: vi.fn(() => 'storage-ref'),
  getDownloadURL: vi.fn(),
}));

vi.mock('../../lib/auth', () => ({ db: {} }));
vi.mock('../../lib/firebase', () => ({ storage: {} }));

vi.mock('../../lib/resumeUpload', () => ({
  readResumeFileMeta: vi.fn(),
  replaceResume: vi.fn(),
}));

const authValue = {
  user: { uid: 'user-1' },
  setUser: vi.fn(),
  token: null,
  setToken: vi.fn(),
  loading: false,
  setLoading: vi.fn(),
  isAuthLoading: false,
  setIsAuthLoading: vi.fn(),
  authError: null,
  setAuthError: vi.fn(),
  handleLogin: vi.fn(),
  handleLogout: vi.fn(),
} as any;

const workflowValue = {
  workflowThreadId: 'thread-1',
  setWorkflowThreadId: vi.fn(),
  clearWorkflowState: vi.fn(),
} as any;

function renderDocuments() {
  return render(
    <AuthContext.Provider value={authValue}>
      <WorkflowStateContext.Provider value={workflowValue}>
        <DocumentsView />
      </WorkflowStateContext.Provider>
    </AuthContext.Provider>,
  );
}

function mockProfileDoc(data: Record<string, any> | null) {
  vi.mocked(getDoc).mockResolvedValue({
    exists: () => data !== null,
    data: () => data,
  } as any);
}

describe('DocumentsView', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(readResumeFileMeta).mockReturnValue(null);
  });

  it('shows an empty state when no resume exists and keeps the coming-soon note', async () => {
    mockProfileDoc(null);
    renderDocuments();

    expect(await screen.findByTestId('documents-resume-empty')).toHaveTextContent('No resume on file');
    expect(screen.getByTestId('documents-replace-resume')).toHaveTextContent('Upload resume');
    expect(screen.queryByTestId('documents-preview-resume')).not.toBeInTheDocument();
    expect(screen.getByText(/Tailored resumes, cover letters, and PDF exports are coming/i)).toBeInTheDocument();
  });

  it('renders the active resume file name, updated date, and actions', async () => {
    mockProfileDoc({
      name: 'Jordan Lee',
      resume: { role: 'Staff Engineer', company: 'Atlas', period: '2021 - Present', bullets: ['Built things'] },
      resumeFileName: 'jordan-lee-cv.pdf',
      resumeUploadedAt: '2025-03-04T09:15:00',
      updatedAt: '2025-03-04T09:15:00',
    });
    vi.mocked(readResumeFileMeta).mockReturnValue(null);

    renderDocuments();

    expect(await screen.findByTestId('documents-resume-file-name')).toHaveTextContent('jordan-lee-cv.pdf');
    expect(screen.getByText(/Updated 4 Mar 2025, \d{1,2}:\d{2}/)).toBeInTheDocument();
    expect(screen.getByTestId('documents-replace-resume')).toHaveTextContent('Replace resume');
    expect(screen.getByTestId('documents-preview-resume')).toHaveTextContent('Preview');
  });

  it('surfaces the extraction warning inline when a replacement is rejected', async () => {
    mockProfileDoc({ resume: { role: 'Staff Engineer', bullets: ['x'] }, updatedAt: '2026-11-09T12:00:00' });
    vi.mocked(replaceResume).mockResolvedValue({
      ok: false,
      warning: 'This file does not look like a resume. Your existing profile and resume have been kept unchanged.',
    });

    renderDocuments();
    await screen.findByTestId('documents-resume-file-name');

    const input = screen.getByTestId('documents-resume-input');
    const file = new File(['meeting minutes'], 'minutes.pdf', { type: 'application/pdf' });

    await act(async () => {
      fireEvent.change(input, { target: { files: [file] } });
    });

    expect(screen.getByTestId('documents-resume-error')).toHaveTextContent(
      /This file does not look like a resume/i,
    );
    expect(screen.queryByTestId('documents-resume-success')).not.toBeInTheDocument();
  });

  it('refreshes the card and confirms success after a valid resume upload', async () => {
    mockProfileDoc({ resume: { role: 'Staff Engineer', bullets: ['x'] }, updatedAt: '2026-11-09T12:00:00' });
    vi.mocked(replaceResume).mockResolvedValue({
      ok: true,
      profile: { name: 'Jordan Lee' },
      messages: [],
    });

    renderDocuments();
    await screen.findByTestId('documents-resume-file-name');

    const input = screen.getByTestId('documents-resume-input');
    const file = new File(['resume text'], 'resume.pdf', { type: 'application/pdf' });

    await act(async () => {
      fireEvent.change(input, { target: { files: [file] } });
    });

    expect(replaceResume).toHaveBeenCalledWith('thread-1', 'user-1', file);
    expect(await screen.findByTestId('documents-resume-success')).toHaveTextContent('Resume updated');
    expect(getDoc).toHaveBeenCalledTimes(2);
  });

  it('opens the stored resume for preview', async () => {
    mockProfileDoc({ resume: { role: 'Staff Engineer', bullets: ['x'] }, updatedAt: '2026-11-09T12:00:00' });
    vi.mocked(getDownloadURL).mockResolvedValue('https://storage.example/resume.pdf');
    const openSpy = vi.spyOn(window, 'open').mockImplementation(() => null);

    renderDocuments();
    await screen.findByTestId('documents-preview-resume');

    await act(async () => {
      fireEvent.click(screen.getByTestId('documents-preview-resume'));
    });

    await waitFor(() =>
      expect(openSpy).toHaveBeenCalledWith('https://storage.example/resume.pdf', '_blank', 'noopener,noreferrer'),
    );
    openSpy.mockRestore();
  });
});
