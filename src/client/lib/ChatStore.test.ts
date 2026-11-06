/**
 * @vitest-environment jsdom
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { chatStore, useChatStore } from './ChatStore';
import { Message } from '../types';

// Tests: ChatStore external state container and useChatStore hook behavior
describe('ChatStore', () => {
  beforeEach(() => {
    chatStore.reset();
  });

  it('initializes with default state', () => {
    const state = chatStore.getState();
    expect(state).toEqual({
      messages: [],
      isStreaming: false,
      streamError: null,
      hasAutoGreeted: false,
      pendingOverrides: [],
      pendingHandoff: null,
      digestRefreshVersion: 0,
    });
  });

  it('updates state via setState with a partial object', () => {
    const testMessages: Message[] = [
      { id: 'msg-1', sender: 'user', text: 'Hello Atlas', timestamp: '123456789' },
    ];

    chatStore.setState({ messages: testMessages, isStreaming: true });

    const state = chatStore.getState();
    expect(state.messages).toEqual(testMessages);
    expect(state.isStreaming).toBe(true);
    expect(state.hasAutoGreeted).toBe(false);
  });

  it('updates state via setState with a reducer function', () => {
    chatStore.setState({ hasAutoGreeted: true });

    chatStore.setState((prev) => ({
      isStreaming: !prev.isStreaming,
      streamError: 'Network error',
    }));

    const state = chatStore.getState();
    expect(state.hasAutoGreeted).toBe(true);
    expect(state.isStreaming).toBe(true);
    expect(state.streamError).toBe('Network error');
  });

  it('resets state back to defaultState', () => {
    chatStore.setState({
      isStreaming: true,
      streamError: 'Critical failure',
      hasAutoGreeted: true,
    });

    chatStore.reset();

    expect(chatStore.getState()).toEqual({
      messages: [],
      isStreaming: false,
      streamError: null,
      hasAutoGreeted: false,
      pendingOverrides: [],
      pendingHandoff: null,
      digestRefreshVersion: 0,
    });
  });

  it('notifies subscribers on state updates and allows unsubscribing', () => {
    const listener = vi.fn();
    const unsubscribe = chatStore.subscribe(listener);

    chatStore.setState({ isStreaming: true });
    expect(listener).toHaveBeenCalledTimes(1);

    chatStore.reset();
    expect(listener).toHaveBeenCalledTimes(2);

    unsubscribe();
    chatStore.setState({ hasAutoGreeted: true });
    expect(listener).toHaveBeenCalledTimes(2);
  });

  it('syncs state changes through the useChatStore React hook', () => {
    const { result } = renderHook(() => useChatStore());

    expect(result.current.isStreaming).toBe(false);

    act(() => {
      chatStore.setState({ isStreaming: true, streamError: 'Streaming timeout' });
    });

    expect(result.current.isStreaming).toBe(true);
    expect(result.current.streamError).toBe('Streaming timeout');
  });
});
