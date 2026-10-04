import React, { useState } from 'react';
import { RotateCcw, ChevronDown, ChevronRight, Copy, Check, RefreshCw } from 'lucide-react';
import { translateChatError } from '../../../shared/lib/chatErrorTranslator';

export interface ChatErrorTurnProps {
  error: string;
  isRetrying?: boolean;
  onRetry: () => void;
  onRestart?: () => void;
}

export const ChatErrorTurn: React.FC<ChatErrorTurnProps> = ({
  error,
  isRetrying = false,
  onRetry,
  onRestart,
}) => {
  const [showDetails, setShowDetails] = useState(false);
  const [copied, setCopied] = useState(false);
  const translated = translateChatError(error);

  const handleCopy = () => {
    if (translated.technicalDetails) {
      navigator.clipboard.writeText(translated.technicalDetails);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  const handleRestartAction = () => {
    if (onRestart) {
      onRestart();
    } else {
      window.location.reload();
    }
  };

  return (
    <div data-testid="chat-error-turn" className="flex items-start justify-start pt-2">
      {/* Atlas Coach Avatar with Paused Connection Indicator */}
      <div className="w-8 h-8 rounded bg-black dark:bg-brand-surface-high flex items-center justify-center shrink-0 mr-3 mt-1 relative">
        <span className="text-white text-[11px] font-bold">A</span>
        <span
          className="absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 bg-amber-500 rounded-full border-2 border-white dark:border-brand-surface"
          title="Connection paused"
        />
      </div>

      {/* Conversational Bubble */}
      <div className="max-w-[85%] bg-white dark:bg-brand-surface border border-gray-200 dark:border-brand-outline-variant/60 rounded-2xl rounded-tl-sm p-4 sm:p-5 shadow-xs space-y-3">
        {/* In-Character Conversational Message */}
        <div className="text-[14px] text-gray-800 dark:text-brand-on-surface leading-relaxed">
          {translated.conversationalMessage}
        </div>

        {/* Action Controls */}
        <div className="flex flex-wrap items-center gap-3 pt-1">
          {translated.actionType === 'restart' ? (
            <button
              onClick={handleRestartAction}
              className="inline-flex items-center gap-1.5 text-xs font-semibold bg-brand-primary hover:bg-blue-700 text-white px-3.5 py-2 rounded-xl shadow-xs transition-colors cursor-pointer"
            >
              <RefreshCw size={13} />
              <span>{translated.actionText}</span>
            </button>
          ) : (
            <button
              onClick={onRetry}
              disabled={isRetrying}
              className="inline-flex items-center gap-1.5 text-xs font-semibold bg-brand-primary hover:bg-blue-700 text-white px-3.5 py-2 rounded-xl shadow-xs transition-colors cursor-pointer disabled:opacity-50"
            >
              <RotateCcw size={13} className={isRetrying ? 'animate-spin' : ''} />
              <span>{isRetrying ? 'Reconnecting...' : translated.actionText}</span>
            </button>
          )}
        </div>

        {/* Expandable Technical Details */}
        {translated.technicalDetails && (
          <div className="pt-2 border-t border-gray-100 dark:border-gray-800 text-xs">
            <button
              type="button"
              onClick={() => setShowDetails(!showDetails)}
              className="flex items-center gap-1 text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200 cursor-pointer"
            >
              {showDetails ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
              <span>Technical details ({translated.title})</span>
            </button>

            {showDetails && (
              <div className="mt-2.5 p-3 bg-gray-50 dark:bg-brand-surface-container rounded-xl border border-gray-200/60 dark:border-brand-outline-variant font-mono text-[11px] text-gray-600 dark:text-gray-300 break-all relative">
                <button
                  type="button"
                  onClick={handleCopy}
                  title="Copy technical details"
                  className="absolute top-2 right-2 px-2 py-1 bg-white dark:bg-brand-surface border border-gray-200 dark:border-brand-outline rounded text-xs font-sans text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-brand-surface-high transition-colors cursor-pointer"
                >
                  {copied ? <Check size={12} className="text-emerald-600 inline mr-1" /> : <Copy size={12} className="inline mr-1" />}
                  {copied ? 'Copied' : 'Copy'}
                </button>
                <div className="pr-16 max-h-36 overflow-y-auto leading-relaxed whitespace-pre-wrap">
                  {translated.technicalDetails}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
