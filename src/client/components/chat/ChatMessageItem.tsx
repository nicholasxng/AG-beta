/**
 * ChatMessageItem - Individual chat message in the ChatInterface.
 *
 * Refactoring rationale: Extracted from ChatInterface.tsx to enforce single
 * responsibility and keep the main chat interface file cleaner.
 */
import React from 'react';
import ReactMarkdown from 'react-markdown';
import { Briefcase, Newspaper, Sparkles } from 'lucide-react';
import { LoadingAnimation } from '../LoadingAnimation';
import { Message } from '../../types';

// ⚡ Bolt: Memoize chat messages to prevent O(n) re-renders on every streaming chunk
export const ChatMessageItem = React.memo(({ msg, showLoading }: { msg: Message, showLoading: boolean }) => {
  // Prevent ghost/empty coach bubbles from rendering if they have no text and are not loading
  if (msg.sender === 'coach' && !msg.text && !showLoading) {
    return null;
  }

  const isOnlyLoading = !msg.text && showLoading;


  return (
    <div className={`flex ${msg.sender === 'user' ? 'justify-end' : 'justify-start'} ${isOnlyLoading ? 'items-center' : 'items-start'}`}>
      {msg.sender === 'coach' && (
        <div className={`w-8 h-8 rounded bg-black dark:bg-brand-surface-high flex items-center justify-center shrink-0 mr-3 ${isOnlyLoading ? '' : 'mt-1'}`}>
          <span className="text-white text-[11px] font-bold">A</span>
        </div>
      )}
      <div className={`max-w-[85%] ${msg.sender === 'user' ? 'bg-brand-surface-container px-5 py-3 rounded-2xl rounded-tr-sm' : isOnlyLoading ? 'flex items-center h-8' : 'py-1'}`}>
        {msg.sender === 'user' ? (
          <div>
            {msg.jobContext && (
              <div
                data-testid="context-handoff-card"
                className="mb-3 p-3.5 bg-white dark:bg-brand-surface-high border border-brand-outline-variant/70 rounded-xl shadow-xs text-left"
              >
                <div className="flex items-center justify-between gap-2 mb-1.5">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <div className="w-5 h-5 rounded bg-blue-50 dark:bg-blue-950/50 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0">
                      <Briefcase size={12} />
                    </div>
                    <span className="text-[11px] font-bold tracking-wider uppercase text-blue-600 dark:text-blue-400">
                      Active Job Consultation
                    </span>
                  </div>
                  {msg.jobContext.compositeScore !== undefined && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 shrink-0">
                      <Sparkles size={10} />
                      {msg.jobContext.compositeScore}% Match
                    </span>
                  )}
                  {msg.jobContext.simulation?.verdict && (
                    <span
                      data-testid="chat-verdict-pill"
                      className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold border shrink-0 ${
                        msg.jobContext.simulation.verdict === 'direct_match'
                          ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
                          : msg.jobContext.simulation.verdict === 'adjacent_match'
                          ? 'bg-blue-50 text-blue-700 dark:bg-blue-950/40 dark:text-blue-300 border-blue-200 dark:border-blue-800'
                          : msg.jobContext.simulation.verdict === 'stretch'
                          ? 'bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300 border-amber-200 dark:border-amber-800'
                          : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      {msg.jobContext.simulation.verdict === 'direct_match'
                        ? 'Direct Match'
                        : msg.jobContext.simulation.verdict === 'adjacent_match'
                        ? 'Adjacent'
                        : msg.jobContext.simulation.verdict === 'stretch'
                        ? 'Stretch'
                        : 'Mismatch'}
                    </span>
                  )}
                </div>

                <div className="font-semibold text-[14px] text-gray-900 dark:text-brand-on-surface truncate">
                  {msg.jobContext.title}
                </div>
                <div className="text-[12px] text-gray-600 dark:text-brand-on-surface-variant font-medium mt-0.5 truncate">
                  {msg.jobContext.company}
                  {msg.jobContext.location && ` • ${msg.jobContext.location}`}
                  {msg.jobContext.salaryBand && ` • ${msg.jobContext.salaryBand}`}
                </div>

                {msg.jobContext.simulation?.boardPlacementReason && (
                  <div
                    data-testid="chat-board-placement-reason"
                    className="mt-1.5 text-[11px] text-gray-600 dark:text-brand-on-surface-variant italic"
                  >
                    "{msg.jobContext.simulation.boardPlacementReason}"
                  </div>
                )}

                {msg.jobContext.backgroundFit?.strengths && msg.jobContext.backgroundFit.strengths.length > 0 && (
                  <div className="mt-2 pt-2 border-t border-gray-100 dark:border-gray-800 text-[11px] text-gray-600 dark:text-brand-on-surface-variant flex items-center gap-1.5">
                    <span className="font-semibold text-emerald-600 dark:text-emerald-400 shrink-0">Key Strength:</span>
                    <span className="truncate">{msg.jobContext.backgroundFit.strengths[0]}</span>
                  </div>
                )}
              </div>
            )}
            {msg.articleContext && (
              <div
                data-testid="article-context-handoff-card"
                className="mb-3 p-3.5 bg-white dark:bg-brand-surface-high border border-brand-outline-variant/70 rounded-xl shadow-xs text-left"
              >
                <div className="flex items-center gap-1.5 min-w-0 mb-1.5">
                  <div className="w-5 h-5 rounded bg-blue-50 dark:bg-blue-950/50 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0">
                    <Newspaper size={12} />
                  </div>
                  <span className="text-[11px] font-bold tracking-wider uppercase text-blue-600 dark:text-blue-400">
                    Active Article Discussion
                  </span>
                </div>
                <div className="font-semibold text-[14px] text-gray-900 dark:text-brand-on-surface">
                  {msg.articleContext.headline}
                </div>
                <div className="text-[12px] text-gray-600 dark:text-brand-on-surface-variant font-medium mt-0.5 truncate">
                  {msg.articleContext.source}
                </div>
                <div className="mt-1.5 text-[11px] text-gray-600 dark:text-brand-on-surface-variant italic">
                  "{msg.articleContext.whyPicked}"
                </div>
              </div>
            )}
            <div className="markdown-body">
              <ReactMarkdown>{msg.text}</ReactMarkdown>
            </div>
          </div>
        ) : (
          <div className={`text-gray-800 dark:text-brand-on-surface ${isOnlyLoading ? 'flex items-center h-full' : ''}`}>
            {msg.text ? (
              <div className="markdown-body">
                <ReactMarkdown>{msg.text}</ReactMarkdown>
              </div>
            ) : showLoading ? (
              <LoadingAnimation size="sm" />
            ) : ""}
          </div>
        )}
      </div>
    </div>
  );
}, (prevProps, nextProps) => {
  // Only re-render if the text changed (for streaming updates)
  // or if its loading status changed (for the last message loading state)
  // Check sender to ensure it's not a completely different message
  return (
    prevProps.msg.id === nextProps.msg.id &&
    prevProps.msg.text === nextProps.msg.text &&
    prevProps.msg.sender === nextProps.msg.sender &&
    prevProps.msg.jobContext === nextProps.msg.jobContext &&
    prevProps.msg.articleContext === nextProps.msg.articleContext &&
    prevProps.showLoading === nextProps.showLoading
  );
});
