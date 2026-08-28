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
});
