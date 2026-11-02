import { useSyncExternalStore } from 'react';
import { Message, JobContextPayload, ArticleContextPayload } from '../types';
import { PendingOverride } from '@/shared/lib/mergeSearchBrief';

export interface ChatState {
  messages: Message[];
  isStreaming: boolean;
  streamError: string | null;
  hasAutoGreeted: boolean;
  pendingOverrides: PendingOverride[];
  pendingHandoff?: {
    text: string;
    jobContext?: JobContextPayload;
    articleContext?: ArticleContextPayload;
  } | null;
  digestRefreshVersion: number;
}

const defaultState: ChatState = {
  messages: [],
  isStreaming: false,
  streamError: null,
  hasAutoGreeted: false,
  pendingOverrides: [],
  pendingHandoff: null,
  digestRefreshVersion: 0,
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

  notifyDigestUpdated = () => {
    this.state = {
      ...this.state,
      digestRefreshVersion: (this.state.digestRefreshVersion || 0) + 1,
    };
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
