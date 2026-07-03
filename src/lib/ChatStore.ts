import { useSyncExternalStore } from 'react';
import { Message } from '../types';
import { INITIAL_MESSAGES } from '../mockData';

export interface ChatState {
  messages: Message[];
  isStreaming: boolean;
  streamError: string | null;
}

const defaultState: ChatState = {
  messages: INITIAL_MESSAGES,
  isStreaming: false,
  streamError: null,
};

type Listener = () => void;

class ChatStore {
  private state: ChatState = defaultState;
  private listeners: Set<Listener> = new Set();

  getState = () => {
    return this.state;
  };

  setState = (partial: Partial<ChatState> | ((state: ChatState) => Partial<ChatState>)) => {
    const nextState = typeof partial === 'function' ? partial(this.state) : partial;
    this.state = { ...this.state, ...nextState };
    this.notify();
  };

  reset = () => {
    this.state = defaultState;
    this.notify();
  };

  subscribe = (listener: Listener) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  private notify() {
    for (const listener of this.listeners) {
      listener();
    }
  }
}

export const chatStore = new ChatStore();

// React Hook
export function useChatStore(): ChatState {
  return useSyncExternalStore(chatStore.subscribe, chatStore.getState);
}
