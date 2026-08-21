/**
 * Extracted Company Deep-Dive component from Recruiters.tsx.
 * Displays insights, recent news, and culture flags for the currently selected job match.
 */
import React from 'react';
import { Newspaper, CircleDot } from 'lucide-react';
import { JobMatch } from '../../types';

interface CompanyDeepDiveProps {
  selectedMatch: JobMatch | undefined;
}

// ⚡ Bolt: Extract pure function outside component to avoid recreation on every render
const getCompanyNews = (company: string) => {
  if (company === 'Vercel') {
    return {
      title: 'Vercel acquires split-testing platform to bolster Edge functionality.',
      time: '2 days ago',
    };
  } else if (company === 'FinTech Innovators Inc.') {
    return {
      title: 'FinTech Innovators closes $45M Series C expansion to bolster API integrations.',
      time: '1 week ago',
    };
  } else {
    return {
      title: 'Stark Industries signs deep cloud automation deal with global security agencies.',
      time: '3 days ago',
    };
  }
};

export default function CompanyDeepDive({ selectedMatch }: CompanyDeepDiveProps) {
  // Get dynamic news feed matching company keyword
  const currentNews = React.useMemo(() => getCompanyNews(selectedMatch?.company || ''), [selectedMatch?.company]);

  return (
    <aside className="col-span-1 lg:col-span-4 flex flex-col gap-6">
      <div className="bg-brand-surface border border-brand-outline-variant rounded-xl p-5 h-full shadow-sm flex flex-col justify-between">
        <div className="flex items-center gap-2 mb-4 pb-2 border-b border-brand-outline-variant shrink-0">
          <Newspaper size={16} className="text-brand-on-surface-variant" />
          <h3 className="text-sm font-bold uppercase tracking-wider text-brand-on-surface">Company Deep-Dive</h3>
        </div>

        <div className="flex-1 flex flex-col gap-6">
          {/* Recent news */}
          <div>
            <h4 className="text-[10px] uppercase tracking-widest font-extrabold text-brand-on-surface-variant mb-2">
              Recent News
            </h4>
            <div className="bg-brand-surface-lowest p-3 border border-brand-outline-variant/80 hover:border-brand-primary rounded-xl transition-all shadow-sm group cursor-pointer leading-relaxed">
              <p className="text-xs font-semibold text-brand-on-surface group-hover:text-brand-primary transition-colors line-clamp-3">
                {currentNews.title}
              </p>
              <span className="text-[9px] font-bold text-brand-on-surface-variant uppercase mt-2 block opacity-75">
                {currentNews.time}
              </span>
            </div>
          </div>

          {/* Company tech stack */}
          <div>
            <h4 className="text-[10px] uppercase tracking-widest font-extrabold text-brand-on-surface-variant mb-2">
              Target Stack
            </h4>
            <div className="flex flex-wrap gap-1">
              {selectedMatch?.tags.map((tag) => (
                <span
                  key={tag}
                  className="px-2.5 py-0.5 bg-brand-surface-lowest border border-brand-outline-variant text-brand-on-surface-variant text-[10px] font-bold rounded shadow-sm"
                >
                  {tag}
                </span>
              ))}
            </div>
          </div>

          {/* Culture flags */}
          <div>
            <h4 className="text-[10px] uppercase tracking-widest font-extrabold text-brand-on-surface-variant mb-2">
              Culture Flags
            </h4>
            <div className="space-y-2.5">
              <div className="flex items-center gap-2 text-brand-secondary">
                <CircleDot size={12} className="text-brand-secondary stroke-[2.5]" />
                <span className="text-xs font-semibold text-brand-on-surface-variant">
                  High-velocity ship culture
                </span>
              </div>
              <div className="flex items-center gap-2 text-brand-secondary">
                <CircleDot size={12} className="text-brand-secondary stroke-[2.5]" />
                <span className="text-xs font-semibold text-brand-on-surface-variant">
                  Async-first communication
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </aside>
  );
}
