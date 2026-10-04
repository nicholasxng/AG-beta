import React from 'react';
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { ChatInterface } from './ChatInterface';
import { chatStore } from '../lib/ChatStore';
import * as apiClient from '../lib/apiClient';

// Mock scrollIntoView
window.HTMLElement.prototype.scrollIntoView = vi.fn();

vi.mock('../lib/apiClient', async () => {
  const actual = await vi.importActual('../lib/apiClient');
  return {
    ...actual,
    postChatMessageApi: vi.fn(),
    startChatStreamApi: vi.fn(),
  };
});

describe('ChatInterface', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    chatStore.reset();

    (apiClient.postChatMessageApi as any).mockResolvedValue({ ok: true });

    (apiClient.startChatStreamApi as any).mockResolvedValue({
      lastAiMessage: 'Done message',
    });
  });

  it('renders messages correctly', () => {
    const messages = [
      { id: '1', sender: 'user' as const, text: 'Hello', timestamp: '10:00' },
      { id: '2', sender: 'coach' as const, text: 'Hi there', timestamp: '10:01' },
    ];
    chatStore.setState({ messages });

    render(<ChatInterface workflowThreadId="thread-1" onProfileUpdate={() => {}} />);

    expect(screen.getByText('Hello')).toBeDefined();
    expect(screen.getByText('Hi there')).toBeDefined();
  });

  it('disables input while streaming', async () => {
    chatStore.setState({
      messages: [{ id: '1', sender: 'coach', text: 'Hello', timestamp: '10:00' }],
      isStreaming: true,
    });
    render(<ChatInterface workflowThreadId="thread-1" onProfileUpdate={() => {}} />);

    const input = screen.getByPlaceholderText(/Atlas is thinking.../i) as HTMLInputElement;
    fireEvent.change(input, { target: { value: 'Test message' } });
    await act(async () => {
      fireEvent.keyDown(input, { key: 'Enter', code: 'Enter' });
    });

    expect(input.disabled).toBe(true);
    expect(apiClient.postChatMessageApi).not.toHaveBeenCalled();
  });

  it('handles stream messages correctly', async () => {
    (apiClient.startChatStreamApi as any).mockImplementation(
      async (_threadId: any, _signal: any, onChunk: (chunk: string) => void) => {
        onChunk('Hello stream');
        return { lastAiMessage: 'Hello stream' };
      },
    );

    render(<ChatInterface workflowThreadId="thread-1" onProfileUpdate={() => {}} />);

    await waitFor(() => {
      expect(apiClient.startChatStreamApi).toHaveBeenCalled();
    });

    const state = chatStore.getState();
    const lastMsg = state.messages[state.messages.length - 1];
    expect(lastMsg.text).toBe('Hello stream');
  });

  it('does not auto-start stream when isHistoryLoading is true', () => {
    chatStore.setState({ messages: [], isStreaming: false });
    render(<ChatInterface workflowThreadId="thread-1" onProfileUpdate={() => {}} isHistoryLoading={true} />);

    expect(apiClient.startChatStreamApi).not.toHaveBeenCalled();
  });

  it('handles pendingHandoff by posting jobContext and starting stream in strict sequential order (B2 fix)', async () => {
    let resolvePost: (val: any) => void;
    const postPromise = new Promise((resolve) => {
      resolvePost = resolve;
    });

    (apiClient.postChatMessageApi as any).mockImplementation(() => postPromise);

    const jobContext = {
      identityHash: 'hash-figma-202',
      title: 'Staff Infrastructure Engineer',
      company: 'Figma',
      compositeScore: 91,
    };

    chatStore.setState({
      messages: [
        {
          id: 'm-user-1',
          sender: 'user',
          text: "Let's discuss Figma!",
          timestamp: '10:00',
          jobContext,
        },
      ],
      pendingHandoff: {
        text: "Let's discuss Figma!",
        jobContext,
      },
      isStreaming: true,
    });

    render(<ChatInterface workflowThreadId="thread-1" onProfileUpdate={() => {}} />);

    // While POST is still in flight, startChatStreamApi must NOT have been called
    expect(apiClient.postChatMessageApi).toHaveBeenCalledWith(
      'thread-1',
      "Let's discuss Figma!",
      jobContext,
    );
    expect(apiClient.startChatStreamApi).not.toHaveBeenCalled();

    // Now resolve the POST request
    await act(async () => {
      resolvePost!({ ok: true });
    });

    // Now startChatStreamApi should be called
    await waitFor(() => {
      expect(apiClient.startChatStreamApi).toHaveBeenCalled();
    });

    expect(chatStore.getState().pendingHandoff).toBeNull();
  });

  it('handles pendingHandoff strictly once even under React.StrictMode double-invocation (T028 / B-1 regression test)', async () => {
    let resolvePost: (val: any) => void;
    const postPromise = new Promise((resolve) => {
      resolvePost = resolve;
    });

    (apiClient.postChatMessageApi as any).mockImplementation(() => postPromise);

    const jobContext = {
      identityHash: 'hash-strict-101',
      title: 'Staff Platform Engineer',
      company: 'Anthropic',
      compositeScore: 95,
    };

    chatStore.setState({
      messages: [
        {
          id: 'm-user-101',
          sender: 'user',
          text: "Let's discuss Anthropic!",
          timestamp: '10:00',
          jobContext,
        },
      ],
      pendingHandoff: {
        text: "Let's discuss Anthropic!",
        jobContext,
      },
      isStreaming: false,
    });

    render(
      <React.StrictMode>
        <ChatInterface workflowThreadId="thread-strict" onProfileUpdate={() => {}} />
      </React.StrictMode>,
    );

    // Assert strictly single network call dispatched despite StrictMode double invocation
    expect(apiClient.postChatMessageApi).toHaveBeenCalledTimes(1);
    expect(apiClient.postChatMessageApi).toHaveBeenCalledWith(
      'thread-strict',
      "Let's discuss Anthropic!",
      jobContext,
    );

    await act(async () => {
      resolvePost!({ ok: true });
    });

    await waitFor(() => {
      expect(apiClient.startChatStreamApi).toHaveBeenCalledTimes(1);
    });

    expect(chatStore.getState().pendingHandoff).toBeNull();
  });

  it('resets isStreaming on abort without leaving chat locked in streaming state (T028 / M-3 fix)', async () => {
    (apiClient.startChatStreamApi as any).mockImplementation(
      (_threadId: string, signal: AbortSignal) =>
        new Promise((_, reject) => {
          signal.addEventListener('abort', () => {
            const err = new Error('The user aborted a request.');
            err.name = 'AbortError';
            reject(err);
          });
        }),
    );

    chatStore.setState({
      messages: [{ id: '1', text: 'Hello', sender: 'coach', timestamp: '10:00' }],
      hasAutoGreeted: true,
      isStreaming: false,
    });

    const { unmount } = render(
      <ChatInterface workflowThreadId="thread-abort" onProfileUpdate={() => {}} />,
    );

    // Trigger send via input
    const input = screen.getByPlaceholderText(/Ask Atlas anything/i);
    fireEvent.change(input, { target: { value: 'Hello Atlas' } });
    fireEvent.keyDown(input, { key: 'Enter', code: 'Enter' });


    await waitFor(() => {
      expect(chatStore.getState().isStreaming).toBe(true);
    });

    // Unmount triggers abort
    unmount();

    await waitFor(() => {
      expect(chatStore.getState().isStreaming).toBe(false);
    });
  });

  it('does not re-trigger stream automatically when streamError is present (prevents retry loop)', async () => {
    (apiClient.startChatStreamApi as any).mockClear();

    chatStore.setState({
      messages: [{ id: '1', text: 'Retry me', sender: 'user', timestamp: '10:00' }],
      hasAutoGreeted: true,
      isStreaming: false,
      streamError: 'Rate limit exceeded',
    });

    render(
      <ChatInterface workflowThreadId="thread-error" onProfileUpdate={() => {}} />,
    );

    await new Promise((resolve) => setTimeout(resolve, 50));

    expect(apiClient.startChatStreamApi).not.toHaveBeenCalled();
    expect(screen.getByTestId('chat-error-turn')).toBeInTheDocument();
    expect(screen.getByText(/temporary rate limit/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Try again/i })).toBeInTheDocument();

    // Technical details accordion contains the raw error
    fireEvent.click(screen.getByText(/Technical details/i));
    expect(screen.getByText('Rate limit exceeded')).toBeInTheDocument();
  });
});


