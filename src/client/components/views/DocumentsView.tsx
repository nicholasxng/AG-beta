/**
 * DocumentsView — Right-panel view for the Documents tab.
 *
 * The resume is the one document that already exists, so this view is its
 * home: active file, last updated date, replace and preview actions. Generated
 * artifacts (tailored resumes, cover letters, PDF exports) remain stubbed.
 */
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { doc, getDoc } from 'firebase/firestore';
import { AlertCircle, CheckCircle2, Eye, FileText, RefreshCw, Sparkles, Upload } from 'lucide-react';
import { db } from '../../lib/auth';
import { useAuth } from '../../hooks/useAuth';
import { useWorkflowState } from '../../hooks/useAgentWorkflow';
import { readResumeFileMeta, replaceResume } from '../../lib/resumeUpload';
import { getResumeDownloadUrl } from '../../lib/storage';

interface DocumentsProfile {
  name?: string;
  updatedAt?: string;
  activeResumeId?: string;
  resumeFileName?: string;
  resumeStoragePath?: string;
  resumeUploadedAt?: string;
  resume?: {
    role?: string;
    company?: string;
    period?: string;
    bullets?: string[];
  };
  experience?: unknown;
}

const FALLBACK_FILE_NAME = 'resume.pdf';

function formatResumeTimestamp(value?: string | null): string | null {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;

  const time = date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  const isToday = date.toDateString() === new Date().toDateString();
  if (isToday) return `today, ${time}`;

  const day = date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
  return `${day}, ${time}`;
}

function hasResume(profile: DocumentsProfile | null): boolean {
  if (!profile) return false;
  if (profile.resume && (profile.resume.role || (profile.resume.bullets?.length ?? 0) > 0)) {
    return true;
  }
  if (Array.isArray(profile.experience)) return profile.experience.length > 0;
  return typeof profile.experience === 'string' && profile.experience.trim().length > 0;
}

export const DocumentsView = React.memo(function DocumentsView() {
  const { user } = useAuth();
  const { workflowThreadId } = useWorkflowState();

  const userId = user?.uid;
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [profile, setProfile] = useState<DocumentsProfile | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isReplacing, setIsReplacing] = useState(false);
  const [isPreviewing, setIsPreviewing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const loadProfile = useCallback(async () => {
    if (!userId) {
      setProfile(null);
      setIsLoading(false);
      return;
    }
    try {
      const snapshot = await getDoc(doc(db, 'user_profiles', userId));
      if (snapshot.exists()) {
        setProfile(snapshot.data() as DocumentsProfile);
      } else {
        setProfile(null);
      }
    } catch (err) {
      console.error('Failed to load resume metadata:', err);
      setProfile(null);
    } finally {
      setIsLoading(false);
    }
  }, [userId]);

  useEffect(() => {
    setIsLoading(true);
    void loadProfile();
  }, [loadProfile]);

  const meta = readResumeFileMeta(userId);
  const resumePresent = hasResume(profile);
  const fileName = profile?.resumeFileName || meta?.fileName || FALLBACK_FILE_NAME;
  const updatedAt =
    formatResumeTimestamp(profile?.resumeUploadedAt) || formatResumeTimestamp(meta?.updatedAt);

  const handleReplaceClick = useCallback(() => {
    setError(null);
    setSuccessMessage(null);
    fileInputRef.current?.click();
  }, []);

  const handleFileChange = useCallback(
    async (event: React.ChangeEvent<HTMLInputElement>) => {
      const file = event.target.files?.[0];
      if (!file) return;

      setIsReplacing(true);
      setError(null);
      setSuccessMessage(null);
      try {
        const result = await replaceResume(workflowThreadId, userId, file);
        if (!result.ok) {
          setError(result.warning);
          return;
        }
        await loadProfile();
        setSuccessMessage('Resume updated. Your job matches will use it from now on.');
      } catch (err: any) {
        setError(err?.message || 'Could not upload your resume. Please try again.');
      } finally {
        setIsReplacing(false);
        if (fileInputRef.current) fileInputRef.current.value = '';
      }
    },
    [workflowThreadId, userId, loadProfile],
  );

  const handlePreview = useCallback(async () => {
    if (!userId) return;
    setIsPreviewing(true);
    setError(null);
    try {
      // Prefer the path recorded on the profile; fall back to the legacy fixed
      // key for resumes uploaded before per-upload keys existed.
      const storagePath = profile?.resumeStoragePath || `resumes/${userId}/latest_resume`;
      const url = await getResumeDownloadUrl(storagePath);
      window.open(url, '_blank', 'noopener,noreferrer');
    } catch {
      setError('Preview is not available for this resume yet. Replace it to upload a new copy.');
    } finally {
      setIsPreviewing(false);
    }
  }, [userId, profile?.resumeStoragePath]);

  return (
    <div className="p-8 h-full overflow-y-auto">
      <div className="max-w-2xl mx-auto">
        <header className="mb-6">
          <h2 className="text-xl font-semibold text-brand-on-surface">Documents</h2>
          <p className="text-[13px] text-gray-500 dark:text-brand-on-surface-variant mt-1">
            The resume Atlas screens and tailors against.
          </p>
        </header>

        <section
          aria-labelledby="active-resume-heading"
          className="rounded-2xl border border-brand-outline-variant bg-white dark:bg-brand-surface overflow-hidden"
        >
          <div className="p-5 flex items-start gap-4">
            <div className="w-12 h-12 rounded-xl bg-brand-surface-container flex items-center justify-center shrink-0">
              <FileText size={22} className="text-brand-primary" />
            </div>

            <div className="min-w-0 flex-1">
              <h3
                id="active-resume-heading"
                className="text-[11px] font-bold uppercase tracking-wider text-brand-outline"
              >
                Active resume
              </h3>

              {isLoading ? (
                <p className="text-[14px] text-brand-on-surface-variant mt-1 flex items-center gap-2">
                  <RefreshCw size={13} className="animate-spin" />
                  Loading resume…
                </p>
              ) : resumePresent ? (
                <>
                  <p
                    data-testid="documents-resume-file-name"
                    className="text-[15px] font-semibold text-brand-on-surface mt-0.5 truncate"
                  >
                    {fileName}
                  </p>
                  <p className="text-[12px] text-brand-on-surface-variant mt-0.5">
                    {updatedAt ? `Updated ${updatedAt}` : 'Update date unavailable'}
                  </p>
                </>
              ) : (
                <>
                  <p
                    data-testid="documents-resume-empty"
                    className="text-[15px] font-semibold text-brand-on-surface mt-0.5"
                  >
                    No resume on file
                  </p>
                  <p className="text-[12px] text-brand-on-surface-variant mt-0.5 max-w-md">
                    Upload a PDF resume so Atlas can run verified screening and tailor applications to you.
                  </p>
                </>
              )}
            </div>
          </div>

          <div className="px-5 pb-5 flex flex-wrap items-center gap-2">
            <button
              type="button"
              data-testid="documents-replace-resume"
              onClick={handleReplaceClick}
              disabled={isReplacing}
              className="px-3.5 py-2 rounded-xl bg-brand-primary text-white text-[12px] font-semibold hover:bg-blue-700 transition-colors flex items-center gap-1.5 disabled:opacity-60"
            >
              {isReplacing ? (
                <>
                  <RefreshCw size={13} className="animate-spin" />
                  Uploading…
                </>
              ) : (
                <>
                  <Upload size={13} />
                  {resumePresent ? 'Replace resume' : 'Upload resume'}
                </>
              )}
            </button>

            {resumePresent && (
              <button
                type="button"
                data-testid="documents-preview-resume"
                onClick={handlePreview}
                disabled={isPreviewing}
                className="px-3.5 py-2 rounded-xl border border-brand-outline-variant text-[12px] font-semibold text-brand-on-surface hover:bg-brand-surface-high transition-colors flex items-center gap-1.5 disabled:opacity-60"
              >
                <Eye size={13} />
                {isPreviewing ? 'Opening…' : 'Preview'}
              </button>
            )}

            <input
              ref={fileInputRef}
              data-testid="documents-resume-input"
              type="file"
              accept="application/pdf,.pdf"
              className="hidden"
              onChange={handleFileChange}
            />
          </div>

          {error && (
            <div
              data-testid="documents-resume-error"
              role="alert"
              className="mx-5 mb-5 p-3 rounded-lg bg-red-50 dark:bg-brand-error-container/40 border border-red-200 dark:border-red-900/40 text-[12px] text-red-800 dark:text-red-300 flex items-start gap-2"
            >
              <AlertCircle size={14} className="shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {successMessage && !error && (
            <p
              data-testid="documents-resume-success"
              role="status"
              className="mx-5 mb-5 text-[12px] font-medium text-emerald-700 dark:text-emerald-400 flex items-center gap-1.5"
            >
              <CheckCircle2 size={14} />
              {successMessage}
            </p>
          )}
        </section>

        <div className="mt-6 p-4 rounded-xl bg-brand-surface-container border border-brand-outline-variant flex items-center gap-2.5 text-[12px] text-brand-on-surface-variant">
          <Sparkles size={14} className="text-brand-primary shrink-0" />
          <span>Tailored resumes, cover letters, and PDF exports are coming in a future milestone.</span>
        </div>
      </div>
    </div>
  );
});
