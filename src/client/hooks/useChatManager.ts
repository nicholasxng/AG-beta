/**
 * useChatManager
 * Purpose: Manages SSE network requests, chat store state updates, and streaming event parsing
 * for the ChatInterface, isolating side-effects from the UI rendering layer.
 */
import { useRef, useEffect, useCallback } from 'react';
import { chatStore } from '../lib/ChatStore';
import { postChatMessageApi, startChatStreamApi } from '../lib/apiClient';
import { Message, JobContextPayload, ArticleContextPayload } from '../types';

export function useChatManager(
  workflowThreadId: string | null,
  onProfileUpdate: (profile: any) => void,
  setIsComplete: (complete: boolean) => void,
) {
  const abortControllerRef = useRef<AbortController | null>(null);

  // Cleanup stream on unmount
  useEffect(() => {
    return () => {
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
        abortControllerRef.current = null;
      }
    };
  }, []);

  const startStream = useCallback(async () => {
    if (!workflowThreadId) return;

    chatStore.setState({ isStreaming: true, streamError: null });

    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
    }
    const controller = new AbortController();
    abortControllerRef.current = controller;

    // Add or reuse an empty assistant message to accumulate chunks
    const currentMessages = chatStore.getState().messages;
    const lastMsg = currentMessages[currentMessages.length - 1];
    let aiMessageId: string;

    if (lastMsg && lastMsg.sender === 'coach' && !lastMsg.text) {
      aiMessageId = lastMsg.id;
    } else {
      aiMessageId = `m-ai-${Date.now()}`;
      chatStore.setState((prev) => ({
        messages: [
          ...prev.messages,
          {
            id: aiMessageId,
            sender: 'coach',
            text: '',
            timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          },
        ],
      }));
    }


    try {
      const result = await startChatStreamApi(
        workflowThreadId,
        controller.signal,
        (chunk: string) => {
          chatStore.setState((prev) => ({
            messages: prev.messages.map((msg: Message) =>
              msg.id === aiMessageId ? { ...msg, text: msg.text + chunk } : msg,
            ),
          }));
        },
      );

      if (result && result.profile) {
        onProfileUpdate(result.profile);
        if (result.profile.status === 'COMPLETE') {
          setIsComplete(true);
        }
      }
      chatStore.setState((prev) => {
        let updatedMessages = prev.messages;
        if (result && result.lastAiMessage) {
          updatedMessages = updatedMessages.map((msg: Message) =>
            msg.id === aiMessageId ? { ...msg, text: result.lastAiMessage } : msg,
          );
        }
        return {
          messages: updatedMessages,
          isStreaming: false,
          streamError: null,
          pendingOverrides: result?.pendingOverrides || prev.pendingOverrides,
          digestRefreshVersion: result?.digestUpdated
            ? (prev.digestRefreshVersion || 0) + 1
            : (prev.digestRefreshVersion || 0),
        };
      });
    } catch (err: any) {
      if (controller.signal.aborted) {
        chatStore.setState((prev) => ({
          messages: prev.messages.filter((m: Message) => !(m.id === aiMessageId && !m.text)),
          isStreaming: false,
        }));
        return;
      }
      console.error('Stream error:', err);
      chatStore.setState((prev) => ({
        messages: prev.messages.filter((m: Message) => !(m.id === aiMessageId && !m.text)),
        isStreaming: false,
        streamError: err.message || 'Connection to the stream was lost.',
      }));
    } finally {

      if (abortControllerRef.current === controller) {
        abortControllerRef.current = null;
      }
    }
  }, [workflowThreadId, onProfileUpdate, setIsComplete]);

  const handleSend = useCallback(
    async (
      text: string,
      jobContext?: JobContextPayload,
      skipStoreMessage = false,
      articleContext?: ArticleContextPayload,
    ) => {
      if (!text.trim() || !workflowThreadId) return;

      if (!skipStoreMessage) {
        const now = new Date();
        const timeStr = now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

        const newUserMessage: Message = {
          id: `m-${Date.now()}`,
          sender: 'user',
          text: text,
          timestamp: timeStr,
          jobContext,
          articleContext,
        };

        chatStore.setState((prev) => ({
          messages: [...prev.messages, newUserMessage],
          streamError: null,
          isStreaming: true,
        }));
      } else {
        chatStore.setState({ streamError: null, isStreaming: true });
      }

      try {
        // 1. Post the message to the thread
        if (articleContext !== undefined) {
          await postChatMessageApi(workflowThreadId, text, jobContext, articleContext);
        } else {
          await postChatMessageApi(workflowThreadId, text, jobContext);
        }

        // 2. Start SSE stream
        startStream();
      } catch (err: any) {
        console.error(err);
        chatStore.setState({ isStreaming: false, streamError: 'Failed to connect to the agent.' });
      }
    },
    [workflowThreadId, startStream],
  );

  return { startStream, handleSend };
}
