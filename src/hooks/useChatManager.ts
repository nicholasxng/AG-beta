/**
 * useChatManager
 * Purpose: Manages SSE network requests, chat store state updates, and streaming event parsing
 * for the ChatInterface, isolating side-effects from the UI rendering layer.
 */
import { useRef, useEffect, useCallback } from 'react';
import { chatStore } from '../lib/ChatStore';
import { postChatMessageApi, startChatStreamApi } from '../lib/apiClient';
import { Message } from '../types';
import { saveChatMessage } from '../lib/firestore';

export function useChatManager(
  workflowThreadId: string | null,
  onProfileUpdate: (profile: any) => void,
  setIsComplete: (complete: boolean) => void
) {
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

  const startStream = useCallback(() => {
    if (!workflowThreadId) return;

    chatStore.setState({ isStreaming: true, streamError: null });

    if (eventSourceRef.current) {
      eventSourceRef.current.close();
    }

    // Add an empty assistant message to accumulate chunks
    const aiMessageId = `m-ai-${Date.now()}`;
    chatStore.setState((prev) => ({
      messages: [...prev.messages, {
        id: aiMessageId,
        sender: 'coach',
        text: '',
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
      }]
    }));

    const eventSource = startChatStreamApi(
      workflowThreadId,
      (event: MessageEvent) => {
        try {
          const data = JSON.parse(event.data);
          if (data.type === "chunk") {
            chatStore.setState((prev) => ({
              messages: prev.messages.map((msg: Message) =>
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
            chatStore.setState((prev) => {
              let updatedMessages = prev.messages;
              if (data.result && data.result.lastAiMessage) {
                updatedMessages = updatedMessages.map((msg: Message) =>
                  msg.id === aiMessageId
                    ? { ...msg, text: data.result.lastAiMessage }
                    : msg
                );
                // Save AI message to Firestore directly from client
                saveChatMessage(workflowThreadId, { text: data.result.lastAiMessage, sender: 'coach' })
                  .catch(err => console.warn("[ChatManager] Failed to save AI message to Firestore:", err));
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
      },
      () => {
        eventSource.close();
        chatStore.setState({ isStreaming: false, streamError: "Connection to the stream was lost." });
      }
    );
    eventSourceRef.current = eventSource;
  }, [workflowThreadId, onProfileUpdate, setIsComplete]);

  const handleSend = useCallback(async (text: string) => {
    if (!text.trim() || !workflowThreadId) return;

    const now = new Date();
    const timeStr = now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

    const newUserMessage: Message = {
      id: `m-${Date.now()}`,
      sender: 'user',
      text: text,
      timestamp: timeStr
    };

    chatStore.setState((prev) => ({
      messages: [...prev.messages, newUserMessage],
      streamError: null,
      isStreaming: true
    }));

    // Save user message to Firestore directly from client
    saveChatMessage(workflowThreadId, { text: text, sender: 'user' })
      .catch(err => console.warn("[ChatManager] Failed to save user message to Firestore:", err));

    try {
      // 1. Post the message to the thread
      await postChatMessageApi(workflowThreadId, text);

      // 2. Start SSE stream
      startStream();

    } catch (err: any) {
      console.error(err);
      chatStore.setState({ isStreaming: false, streamError: "Failed to connect to the agent." });
    }
  }, [workflowThreadId, startStream]);

  return { startStream, handleSend };
}
