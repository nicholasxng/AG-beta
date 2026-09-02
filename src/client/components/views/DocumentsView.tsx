/**
 * DocumentsView — Right-panel view for the Documents tab.
 * Coming Soon: AI-generated tailored resumes, cover letters, and PDF exports.
 *
 * Note: Search Brief content has been moved into ProfileView's Search Brief sub-tab.
 * This view will house generated artifacts per job application in a future milestone.
 */
import React from 'react';
import { FileText, Sparkles } from 'lucide-react';

export const DocumentsView = React.memo(function DocumentsView() {
  return (
    <div className="p-8 h-full flex flex-col items-center justify-center text-center">
      <div className="w-16 h-16 rounded-2xl bg-brand-surface-container flex items-center justify-center mb-6 relative">
        <FileText size={28} className="text-brand-outline" />
        <span className="absolute -top-1.5 -right-1.5 flex items-center gap-0.5 text-[9px] font-bold text-brand-primary bg-brand-primary-container border border-blue-100 dark:border-brand-outline-variant px-1.5 py-0.5 rounded-full leading-none">
          <Sparkles size={8} />
          SOON
        </span>
      </div>
      <h2 className="text-xl font-semibold text-brand-on-surface mb-2">Documents</h2>
      <p className="text-[14px] text-gray-500 dark:text-brand-on-surface-variant max-w-[320px] leading-relaxed">
        AI-generated tailored resumes, cover letters, and PDF exports — customised per job application — will be stored
        here.
      </p>
      <div className="mt-8 flex items-center gap-2 px-4 py-2.5 rounded-xl bg-brand-surface-container border border-brand-outline-variant text-[12px] text-brand-on-surface-variant font-medium">
        <Sparkles size={13} className="text-brand-primary shrink-0" />
        <span>Coming in a future milestone</span>
      </div>
    </div>
  );
});
