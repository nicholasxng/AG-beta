/**
 * DocumentsView — Right-panel view for the Documents tab.
 * Extracted from JackAndJillLayout.tsx per AGY-60.
 *
 * NOTE: The rich mock content below is preserved behind a feature flag.
 * Set SHOW_MOCK_CONTENT = true to restore the original mock UI.
 */
import React from 'react';
import { FileText, Info, Search, Plus, Layout } from 'lucide-react';
import { TabButton } from '../documents/TabButton';
import { DocCard } from '../documents/DocCard';

const SHOW_MOCK_CONTENT = false;

export function DocumentsView() {
  if (!SHOW_MOCK_CONTENT) {
    return (
      <div className="p-8 h-full flex flex-col items-center justify-center text-center">
        <div className="w-16 h-16 rounded-2xl bg-brand-surface-container flex items-center justify-center mb-6">
          <FileText size={28} className="text-brand-outline" />
        </div>
        <h2 className="text-xl font-semibold text-brand-on-surface mb-2">Documents</h2>
        <p className="text-[14px] text-gray-500 dark:text-brand-on-surface-variant max-w-[300px] leading-relaxed">
          Coming Soon — Your CVs, cover letters, and generated documents will be managed here.
        </p>
      </div>
    );
  }

  // --- Original mock content (preserved for future use) ---
  return (
    <div className="p-8">
      <div className="flex items-center justify-between mb-8">
        <div className="flex items-center gap-2">
          <h2 className="text-xl font-semibold text-brand-on-surface">Documents</h2>
          <Info size={16} className="text-brand-outline" />
        </div>
        <div className="relative">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 dark:text-brand-outline" />
          <input
            type="text"
            placeholder="Search files"
            className="pl-9 pr-4 py-2 text-[13px] border border-gray-200 dark:border-brand-outline-variant rounded-md focus:outline-none focus:border-gray-300 dark:focus:border-brand-outline w-64 bg-gray-50 dark:bg-brand-surface-low"
          />
        </div>
      </div>

      <div className="flex justify-between items-center mb-6">
        <div className="flex gap-2">
          <TabButton label="CVs" active />
          <TabButton label="Documents" />
          <TabButton label="Call notes" />
          <TabButton label="Atlas internal" />
        </div>
        <div className="flex gap-3 items-center">
          <div className="flex bg-gray-100 dark:bg-brand-surface-container rounded-md p-0.5">
            <button
              aria-label="Grid view"
              className="p-1.5 bg-white dark:bg-brand-surface shadow-sm rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary"
            >
              <Layout size={14} />
            </button>
            <button
              aria-label="List view"
              className="p-1.5 text-gray-500 dark:text-brand-on-surface-variant rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary"
            >
              <Layout size={14} className="rotate-90" />
            </button>
          </div>
          <button className="flex items-center gap-2 bg-gray-100 dark:bg-brand-surface-container hover:bg-gray-200 dark:hover:bg-brand-surface-high text-gray-800 dark:text-brand-on-surface text-[13px] font-medium px-4 py-2 rounded-md transition-colors">
            <Plus size={16} /> Add file
          </button>
        </div>
      </div>

      <div className="flex gap-4 flex-wrap">
        <DocCard title="Search brief" tag="Atlas internal" isSearch />
        <DocCard title="Nicholas Ng.pdf" tag="CV" subTag="Public" time="Updated 13h ago" />
      </div>
    </div>
  );
}
