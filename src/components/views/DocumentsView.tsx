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
        <div className="w-16 h-16 rounded-2xl bg-gray-100 flex items-center justify-center mb-6">
          <FileText size={28} className="text-gray-400" />
        </div>
        <h2 className="text-xl font-semibold text-gray-900 mb-2">Documents</h2>
        <p className="text-[14px] text-gray-500 max-w-[300px] leading-relaxed">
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
          <h2 className="text-xl font-semibold text-gray-900">Documents</h2>
          <Info size={16} className="text-gray-400" />
        </div>
        <div className="relative">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
          <input
            type="text"
            placeholder="Search files"
            className="pl-9 pr-4 py-2 text-[13px] border border-gray-200 rounded-md focus:outline-none focus:border-gray-300 w-64 bg-gray-50"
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
          <div className="flex bg-gray-100 rounded-md p-0.5">
            <button
              aria-label="Grid view"
              className="p-1.5 bg-white shadow-sm rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary"
            >
              <Layout size={14} />
            </button>
            <button
              aria-label="List view"
              className="p-1.5 text-gray-500 rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary"
            >
              <Layout size={14} className="rotate-90" />
            </button>
          </div>
          <button className="flex items-center gap-2 bg-gray-100 hover:bg-gray-200 text-gray-800 text-[13px] font-medium px-4 py-2 rounded-md transition-colors">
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
