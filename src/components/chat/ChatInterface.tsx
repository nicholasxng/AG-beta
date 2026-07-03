import React, { useState, useEffect, useRef } from 'react';
import { Send, AlertCircle, RefreshCw } from 'lucide-react';
import { useSSEStore } from '../../stores/useSSEStore';

interface Message {
  id: string;
  role: 'user' | 'assistant';
  content: string;
}

interface ChatInterfaceProps {
  threadId: string;
  initialMessages?: Message[];
  onComplete?: () => void;
}

export function ChatInterface({ threadId, initialMessages = [], onComplete }: ChatInterfaceProps) {
  const [messages, setMessages] = useState<Message[]>(initialMessages);
  const [input, setInput] = useState('');
  const { isStreaming, streamText, error, startStream, clearStream } = useSSEStore();
  const messagesEndRef = useRef<HTMLDivElement>(null);
  
  // Track if we've initialized the first stream
  const [hasStarted, setHasStarted] = useState(false);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages, streamText]);

  // Initial greeting trigger if there are no messages
  useEffect(() => {
    if (messages.length === 0 && !isStreaming && !hasStarted && threadId) {
      setHasStarted(true);
      handleStream();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [threadId, messages.length, isStreaming, hasStarted]);

  // Sync stream text to messages when stream finishes
  const isStreamingRef = useRef(isStreaming);
  useEffect(() => {
    if (isStreamingRef.current && !isStreaming && streamText) {
      setMessages(prev => [...prev, { id: Date.now().toString(), role: 'assistant', content: streamText }]);
      clearStream();
    }
    isStreamingRef.current = isStreaming;
  }, [isStreaming, streamText, clearStream]);

  const handleStream = async () => {
    clearStream();
    await startStream(`/api/onboarding/stream/${threadId}`, (result) => {
      // Check if workflow is complete based on result
      if (result && result.status === 'COMPLETE' && onComplete) {
        onComplete();
      }
    });
  };

  const handleSend = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!input.trim() || isStreaming) return;

    const userMsg = input.trim();
    setInput('');
    setMessages(prev => [...prev, { id: Date.now().toString(), role: 'user', content: userMsg }]);

    try {
      const res = await fetch(`/api/onboarding/message/${threadId}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: userMsg })
      });
      if (!res.ok) throw new Error('Failed to send message');
      
      handleStream();
    } catch (err: any) {
      console.error(err);
    }
  };

  return (
    <div className="flex flex-col h-[600px] border border-gray-200 rounded-lg bg-white overflow-hidden shadow-sm">
      <div className="flex-1 overflow-y-auto p-6 space-y-6">
        {messages.map((msg, idx) => (
          <div key={msg.id || idx} className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}>
            <div className={`max-w-[85%] rounded-2xl p-4 text-[15px] leading-relaxed ${
              msg.role === 'user' 
                ? 'bg-blue-600 text-white rounded-br-none shadow-sm' 
                : 'bg-gray-100 text-gray-900 rounded-bl-none'
            }`}>
              {msg.content}
            </div>
          </div>
        ))}
        {isStreaming && streamText && (
          <div className="flex justify-start">
            <div className="max-w-[85%] rounded-2xl rounded-bl-none p-4 bg-gray-100 text-gray-900 text-[15px] leading-relaxed">
              {streamText}
              <span className="ml-1 inline-block w-2 h-4 bg-gray-400 animate-pulse align-middle" />
            </div>
          </div>
        )}
        {error && (
          <div className="flex items-center gap-2 p-4 mx-4 bg-red-50 text-red-700 rounded-lg shadow-sm border border-red-100">
            <AlertCircle size={18} className="text-red-600" />
            <span className="text-sm flex-1 font-medium">Connection error: {error}</span>
            <button 
              onClick={handleStream} 
              className="text-sm font-semibold text-red-700 hover:text-red-800 bg-red-100/50 hover:bg-red-200 px-3 py-1.5 rounded-md flex items-center gap-1.5 transition-colors"
            >
              <RefreshCw size={14} /> Retry
            </button>
          </div>
        )}
        <div ref={messagesEndRef} />
      </div>
      
      <form onSubmit={handleSend} className="p-4 border-t border-gray-100 bg-white flex gap-3">
        <input 
          type="text" 
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Type your response..."
          disabled={isStreaming}
          className="flex-1 px-4 py-3 bg-gray-50 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 focus:bg-white transition-all disabled:opacity-50 disabled:cursor-not-allowed text-[15px]"
        />
        <button 
          type="submit" 
          disabled={!input.trim() || isStreaming}
          className="px-5 py-3 bg-blue-600 text-white rounded-xl hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2 disabled:opacity-50 disabled:cursor-not-allowed shadow-sm transition-all flex items-center justify-center"
        >
          <Send size={18} />
        </button>
      </form>
    </div>
  );
}
