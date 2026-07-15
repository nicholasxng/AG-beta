import React, { useState, useRef, useEffect } from 'react';
import { Plus, Mic, Phone, RotateCcw, CheckCircle2 } from 'lucide-react';
import { SuggestionChip } from './chat/SuggestionChip';
import { LoadingAnimation } from './LoadingAnimation';
import { Message } from '../types';

import { chatStore, useChatStore } from '../lib/ChatStore';
import { db } from '../lib/auth';
import { doc, setDoc } from 'firebase/firestore';

interface ChatInterfaceProps {
  workflowThreadId: string | null;
  onProfileUpdate: (profile: any) => void;
  onViewJobs?: () => void;
}

// ⚡ Bolt: Memoize chat messages to prevent O(n) re-renders on every streaming chunk
const ChatMessageItem = React.memo(({ msg, isStreaming, isLast }: { msg: Message, isStreaming: boolean, isLast: boolean }) => (
  <div className={`flex ${msg.sender === 'user' ? 'justify-end' : 'justify-start'}`}>
    {msg.sender === 'coach' && (
      <div className="w-8 h-8 rounded bg-black flex items-center justify-center shrink-0 mr-3 mt-1">
        <span className="text-white text-[11px] font-bold">A</span>
      </div>
    )}
    <div className={`max-w-[85%] ${msg.sender === 'user' ? 'bg-gray-100 px-5 py-3 rounded-2xl rounded-tr-sm' : 'py-1'}`}>
      {msg.sender === 'user' ? (
        <p>{msg.text}</p>
      ) : (
        <div className="whitespace-pre-wrap text-gray-800">
          {msg.text || (isStreaming && isLast ? <LoadingAnimation size="sm" /> : "")}
        </div>
      )}
    </div>
  </div>
), (prevProps, nextProps) => {
  // Only re-render if the text changed (for streaming updates)
  // or if its streaming status changed (for the last message loading state)
  // Check sender to ensure it's not a completely different message
  return (
    prevProps.msg.id === nextProps.msg.id &&
    prevProps.msg.text === nextProps.msg.text &&
    prevProps.msg.sender === nextProps.msg.sender &&
    prevProps.isStreaming === nextProps.isStreaming &&
    prevProps.isLast === nextProps.isLast
  );
});

export function ChatInterface({ 
  workflowThreadId, 
  onProfileUpdate,
  onViewJobs
}: ChatInterfaceProps) {
  const [inputText, setInputText] = useState("");
  const [isComplete, setIsComplete] = useState(false);
  const { messages, isStreaming, streamError } = useChatStore();
  const chatEndRef = useRef<HTMLDivElement>(null);
  const eventSourceRef = useRef<EventSource | null>(null);

  // Cleanup EventSource on unmount
  useEffect(() => {
    return () => {
      if (eventSourceRef.current) {
        eventSourceRef.current.close();
        eventSourceRef.current = null;
      }
    };
  }, []);

  // Auto-scroll to bottom when messages update
  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, isStreaming]);

  // Trigger the AI's first greeting if the conversation is empty
  useEffect(() => {
    if (workflowThreadId && messages.length === 0 && !isStreaming) {
      startStream();
    }
  }, [workflowThreadId, messages.length, isStreaming]);

  // Save chat history to Firestore whenever it changes and streaming completes
  useEffect(() => {
    if (!isStreaming && workflowThreadId && messages.length > 0) {
      const historyRef = doc(db, 'user_chat_history', workflowThreadId);
      setDoc(historyRef, { messages }, { merge: true }).catch(err => {
        console.error("Failed to save chat history to Firestore:", err);
      });
    }
  }, [messages, isStreaming, workflowThreadId]);

  const handleSend = async (textToSend?: string) => {
    const text = textToSend || inputText;
    if (!text.trim() || !workflowThreadId || isStreaming) return;

    if (!textToSend) setInputText("");

    const now = new Date();
    const timeStr = now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

    const newUserMessage: Message = {
      id: `m-${Date.now()}`,
      sender: 'user',
      text: text,
      timestamp: timeStr
    };

    chatStore.setState(prev => ({
      messages: [...prev.messages, newUserMessage],
      streamError: null,
      isStreaming: true
    }));

    try {
      // 1. Post the message to the thread
      const postRes = await fetch(`/api/onboarding/message/${workflowThreadId}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: text })
      });

      if (!postRes.ok) {
        throw new Error("Failed to send message to graph");
      }

      // 2. Start SSE stream
      startStream();

    } catch (err: any) {
      console.error(err);
      chatStore.setState({ isStreaming: false, streamError: "Failed to connect to the agent." });
    }
  };

  const startStream = () => {
    if (!workflowThreadId) return;

    chatStore.setState({ isStreaming: true, streamError: null });

    if (eventSourceRef.current) {
      eventSourceRef.current.close();
    }
    const eventSource = new EventSource(`/api/onboarding/stream/${workflowThreadId}`);
    eventSourceRef.current = eventSource;
    
    // Add an empty assistant message to accumulate chunks
    const aiMessageId = `m-ai-${Date.now()}`;
    chatStore.setState(prev => ({
      messages: [...prev.messages, {
        id: aiMessageId,
        sender: 'coach',
        text: '',
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
      }]
    }));

    eventSource.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data);
        if (data.type === "chunk") {
          chatStore.setState(prev => ({
            messages: prev.messages.map(msg => 
              msg.id === aiMessageId 
                ? { ...msg, text: msg.text + data.text } 
                : msg
            )
          }));
        } else if (data.type === "done") {
          eventSource.close();
          if (data.result && data.result.profile) {
             onProfileUpdate(data.result.profile);
             if (data.result.profile.status === 'COMPLETE') {
               setIsComplete(true);
             }
          }
          chatStore.setState(prev => {
            let updatedMessages = prev.messages;
            if (data.result && data.result.lastAiMessage) {
              updatedMessages = updatedMessages.map(msg => 
                msg.id === aiMessageId
                  ? { ...msg, text: data.result.lastAiMessage }
                  : msg
              );
            }
            return {
              messages: updatedMessages,
              isStreaming: false,
              streamError: data.error || null
            };
          });
        } else if (data.type === "error") {
          eventSource.close();
          chatStore.setState({
            isStreaming: false,
            streamError: data.error || "An unknown error occurred during the response."
          });
        }
      } catch (err) {
        console.error("Error parsing stream chunk:", err);
      }
    };

    eventSource.onerror = () => {
      eventSource.close();
      chatStore.setState({ isStreaming: false, streamError: "Connection to the stream was lost." });
    };
  };

  return (
    <div className="flex-1 flex flex-col bg-white border-r border-gray-200 min-w-[300px] h-full relative">
      
      {/* Chat Feed */}
      <div className="flex-1 overflow-y-auto p-8 lg:p-12 pb-32">
        <div className="max-w-[600px] mx-auto space-y-6 text-[15px] leading-[1.6] text-gray-800">
          {messages.map((msg, index) => (
            <ChatMessageItem
              key={msg.id || index}
              msg={msg}
              isStreaming={isStreaming}
              isLast={index === messages.length - 1}
            />
          ))}
          
          {streamError && (
             <div className="flex flex-col items-start gap-2 py-4">
                <div className="text-sm text-red-500 bg-red-50 px-4 py-3 rounded-xl">
                  {streamError}
                </div>
                {/* AGY-38: Chat Stream Recovery UI */}
                <button 
                  onClick={() => startStream()} 
                  className="flex items-center gap-1.5 text-sm font-medium text-blue-600 hover:text-blue-700 hover:bg-blue-50 px-3 py-1.5 rounded transition-colors"
                >
                  <RotateCcw size={14} /> Retry connection
                </button>
             </div>
          )}
          <div ref={chatEndRef} />
        </div>
      </div>

      {/* Input Area (Pinned to bottom) */}
      <div className="p-6 bg-gradient-to-t from-white via-white to-transparent sticky bottom-0">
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
          <div className="flex items-center gap-3 bg-white border border-gray-200 rounded-full px-2 py-2 shadow-sm focus-within:border-gray-300 focus-within:shadow-md transition-all">
            <button
              aria-label="Add attachment"
              className="w-10 h-10 rounded-full hover:bg-gray-100 flex items-center justify-center text-gray-400 transition-colors shrink-0"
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
              className="flex-1 bg-transparent border-none focus:outline-none text-[15px] placeholder-gray-500 min-w-0 disabled:opacity-60"
            />
            <button
              aria-label="Use voice input"
              className="w-10 h-10 rounded-full hover:bg-gray-100 flex items-center justify-center text-gray-500 transition-colors shrink-0"
            >
              <Mic size={18} />
            </button>
            <button 
              aria-label="Send message"
              onClick={() => handleSend()}
              disabled={isStreaming}
              className="w-10 h-10 rounded-full bg-black hover:bg-gray-800 flex items-center justify-center text-white transition-colors shrink-0 shadow-sm disabled:opacity-50"
            >
              <Phone size={16} fill="white" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
