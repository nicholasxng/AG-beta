import React, { useState, useRef, useEffect } from 'react';
import ReactMarkdown from 'react-markdown';
import { Plus, Mic, Phone, RotateCcw, Check, X } from 'lucide-react';
import { SuggestionChip } from './chat/SuggestionChip';
import { LoadingAnimation } from './LoadingAnimation';
import { mergeSearchBrief, PendingOverride, SearchBriefDelta } from '../lib/mergeSearchBrief';
import { Message, UserProfile } from '../types';
import { useChatStore, chatStore, ChatState } from '../lib/ChatStore';
import { useChatManager } from '../hooks/useChatManager';

interface ChatInterfaceProps {
  workflowThreadId: string | null;
  profile?: UserProfile;
  onProfileUpdate: (profile: any) => void;
  onViewJobs?: () => void;
  isHistoryLoading?: boolean;
}

// ⚡ Bolt: Memoize chat messages to prevent O(n) re-renders on every streaming chunk
const ChatMessageItem = React.memo(({ msg, showLoading }: { msg: Message, showLoading: boolean }) => (
  <div className={`flex ${msg.sender === 'user' ? 'justify-end' : 'justify-start'}`}>
    {msg.sender === 'coach' && (
      <div className="w-8 h-8 rounded bg-black dark:bg-brand-surface-high flex items-center justify-center shrink-0 mr-3 mt-1">
        <span className="text-white text-[11px] font-bold">A</span>
      </div>
    )}
    <div className={`max-w-[85%] ${msg.sender === 'user' ? 'bg-brand-surface-container px-5 py-3 rounded-2xl rounded-tr-sm' : 'py-1'}`}>
      {msg.sender === 'user' ? (
        <div className="markdown-body">
          <ReactMarkdown>{msg.text}</ReactMarkdown>
        </div>
      ) : (
        <div className="text-gray-800 dark:text-brand-on-surface">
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
), (prevProps, nextProps) => {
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

export const ChatInterface = React.memo(function ChatInterface({
  workflowThreadId, 
  profile,
  onProfileUpdate,
  onViewJobs,
  isHistoryLoading = false
}: ChatInterfaceProps) {
  const [inputText, setInputText] = useState("");
  const [isComplete, setIsComplete] = useState(false);
  const { messages, isStreaming, streamError, pendingOverrides } = useChatStore();
  const chatEndRef = useRef<HTMLDivElement>(null);

  // 🪨 Chisel: Extracted Chat stream state management into useChatManager
  const { startStream, handleSend: handleSendManager } = useChatManager(workflowThreadId, onProfileUpdate, setIsComplete);



  // Auto-scroll to bottom when messages update
  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, isStreaming]);

  // Trigger the AI's first greeting if the conversation is empty and history is not loading
  useEffect(() => {
    if (workflowThreadId && messages.length === 0 && !isStreaming && !isHistoryLoading && !chatStore.getState().hasAutoGreeted) {
      chatStore.setState({ hasAutoGreeted: true });
      startStream();
    }
  }, [workflowThreadId, messages.length, isStreaming, isHistoryLoading, startStream]);

  // M1: Direct resolution of pending overrides with user provenance
  const handleApplyOverride = (override: PendingOverride) => {
    if (profile?.searchBrief) {
      const deltas: SearchBriefDelta[] = [];
      if (override.replacement) {
        deltas.push({
          type: 'add',
          category: override.category as any,
          subCategory: override.subCategory as any,
          text: override.replacement,
          provenance: 'user',
        });
      }
      deltas.push({
        type: 'remove',
        category: override.category as any,
        subCategory: override.subCategory as any,
        text: override.removal,
        provenance: 'user',
      });

      const merged = mergeSearchBrief(
        profile.searchBrief,
        deltas,
        (profile.searchBriefRemoved as any) || []
      );

      onProfileUpdate({
        ...profile,
        searchBrief: merged.newBrief,
        searchBriefRemoved: merged.newTombstones,
      });
    }

    chatStore.setState((prev: ChatState) => ({
      pendingOverrides: prev.pendingOverrides.filter((o: PendingOverride) => o !== override),
    }));
  };

  const handleDeclineOverride = (override: PendingOverride) => {
    chatStore.setState((prev: ChatState) => ({
      pendingOverrides: prev.pendingOverrides.filter((o: PendingOverride) => o !== override),
    }));
  };

  const handleSend = async (textToSend?: string) => {
    const text = textToSend || inputText;
    if (!text.trim() || !workflowThreadId || isStreaming) return;
    if (!textToSend) setInputText("");
    await handleSendManager(text);
  };

  return (
    <div className="flex-1 flex flex-col bg-white dark:bg-brand-surface border-r border-gray-200 dark:border-brand-outline-variant min-w-[300px] h-full relative">
      
      {/* Chat Feed */}
      <div className="flex-1 overflow-y-auto p-8 lg:p-12 pb-32">
        <div className="max-w-[600px] mx-auto space-y-6 text-[15px] leading-[1.6] text-gray-800 dark:text-brand-on-surface">
          {messages.map((msg: Message, index: number) => (
            <ChatMessageItem
              key={msg.id || index}
              msg={msg}
              showLoading={isStreaming && index === messages.length - 1 && msg.sender === 'coach'}
            />
          ))}
          
          {streamError && (
             <div className="flex flex-col items-start gap-2 py-4">
                <div className="text-sm text-red-500 dark:text-brand-error bg-red-50 dark:bg-brand-error-container px-4 py-3 rounded-xl">
                  {streamError}
                </div>
                {/* AGY-38: Chat Stream Recovery UI */}
                <button 
                  onClick={() => startStream()} 
                  className="flex items-center gap-1.5 text-sm font-medium text-brand-primary hover:text-blue-700 dark:hover:text-brand-primary hover:bg-brand-primary-container px-3 py-1.5 rounded transition-colors"
                >
                  <RotateCcw size={14} /> Retry connection
                </button>
             </div>
          )}
          <div ref={chatEndRef} />
          
          {pendingOverrides && pendingOverrides.length > 0 && !isStreaming && (
            <div className="space-y-3 mt-4 animate-in fade-in slide-in-from-bottom-4 duration-300">
              {pendingOverrides.map((override: PendingOverride, idx: number) => (
                <div key={idx} className="bg-brand-primary-container border border-blue-200 dark:bg-brand-surface-container dark:border-brand-outline-variant rounded-xl p-4 shadow-sm flex flex-col sm:flex-row gap-4 items-start sm:items-center justify-between">
                  <div className="flex-1">
                    <h4 className="text-sm font-semibold text-brand-on-primary-container dark:text-brand-on-surface mb-1">
                      Confirm Update: {override.category}
                    </h4>
                    <p className="text-[13px] text-blue-800 dark:text-brand-on-surface-variant">
                      I noticed you want to update "{override.removal}" in {override.category} ({override.subCategory}). 
                      {override.replacement ? ` Should I replace it with "${override.replacement}"?` : ' Should I remove it permanently?'}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0 w-full sm:w-auto">
                    <button 
                      onClick={() => handleDeclineOverride(override)}
                      className="flex-1 sm:flex-none flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg border border-blue-300 dark:border-brand-outline bg-white dark:bg-brand-surface text-brand-on-primary-container dark:text-brand-on-surface hover:bg-blue-50 dark:hover:bg-brand-surface-low transition-colors text-sm font-medium cursor-pointer"
                    >
                      <X size={14} /> Decline
                    </button>
                    <button 
                      onClick={() => handleApplyOverride(override)}
                      className="flex-1 sm:flex-none flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg bg-brand-primary hover:bg-blue-700 dark:hover:bg-brand-primary/90 text-white transition-colors text-sm font-medium shadow-sm cursor-pointer"
                    >
                      <Check size={14} /> Apply
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Input Area (Pinned to bottom) */}
      <div className="p-6 bg-gradient-to-t from-white dark:from-brand-surface via-white dark:via-brand-surface to-transparent sticky bottom-0">
        <div className="max-w-[600px] mx-auto">
          {/* Suggestion Chips */}
          <div className="flex gap-2 mb-4 overflow-x-auto pb-2 scrollbar-hide">
            <SuggestionChip label="Search for roles" />
            <SuggestionChip label="Featured roles" />
            <SuggestionChip label="Update preferences" />
            <SuggestionChip label="Salary help" />
            <SuggestionChip label="CV help" />
            <SuggestionChip label="Coaching" />
          </div>

          {/* Input Box */}
          <div className={`flex items-center gap-3 bg-white dark:bg-brand-surface border border-gray-200 dark:border-brand-outline-variant rounded-full px-2 py-2 shadow-sm focus-within:border-gray-300 dark:focus-within:border-brand-outline focus-within:shadow-md transition-all ${
            !isStreaming ? 'glow-ring glow-ring--chatbox' : ''
          }`}>
            <button
              aria-label="Add attachment"
              className="w-10 h-10 rounded-full hover:bg-gray-100 dark:hover:bg-brand-surface-container flex items-center justify-center text-gray-400 dark:text-brand-outline transition-colors shrink-0"
            >
              <Plus size={20} />
            </button>
            <input 
              type="text" 
              placeholder={isStreaming ? "Atlas is thinking..." : "Ask Atlas anything..."} 
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') handleSend();
              }}
              disabled={isStreaming}
              className="flex-1 bg-transparent border-none focus:outline-none text-[15px] placeholder-gray-500 dark:placeholder:text-brand-on-surface-variant min-w-0 disabled:opacity-60"
            />
            <button
              aria-label="Use voice input"
              className="w-10 h-10 rounded-full hover:bg-gray-100 dark:hover:bg-brand-surface-container flex items-center justify-center text-gray-500 dark:text-brand-on-surface-variant transition-colors shrink-0"
            >
              <Mic size={18} />
            </button>
            <button 
              aria-label="Send message"
              onClick={() => handleSend()}
              disabled={isStreaming}
              className="w-10 h-10 rounded-full bg-black hover:bg-gray-800 dark:bg-brand-primary dark:hover:bg-brand-primary/90 flex items-center justify-center text-white transition-colors shrink-0 shadow-sm disabled:opacity-50"
            >
              <Phone size={16} fill="white" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
});
