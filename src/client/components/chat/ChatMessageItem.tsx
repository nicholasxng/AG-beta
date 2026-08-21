/**
 * ChatMessageItem - Individual chat message in the ChatInterface.
 *
 * Refactoring rationale: Extracted from ChatInterface.tsx to enforce single
 * responsibility and keep the main chat interface file cleaner.
 */
import React from 'react';
import ReactMarkdown from 'react-markdown';
import { LoadingAnimation } from '../LoadingAnimation';
import { Message } from '../../types';

// ⚡ Bolt: Memoize chat messages to prevent O(n) re-renders on every streaming chunk
export const ChatMessageItem = React.memo(({ msg, showLoading }: { msg: Message, showLoading: boolean }) => {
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
          <div className="markdown-body">
            <ReactMarkdown>{msg.text}</ReactMarkdown>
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
    prevProps.showLoading === nextProps.showLoading
  );
});
