import { useSyncExternalStore } from 'react';

interface SSEState {
  isStreaming: boolean;
  streamText: string;
  error: string | null;
}

class SSEStore {
  private state: SSEState = {
    isStreaming: false,
    streamText: '',
    error: null,
  };
  private listeners: Set<() => void> = new Set();

  getState = () => this.state;

  subscribe = (listener: () => void) => {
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

  clearStream = () => {
    this.state = { isStreaming: false, streamText: '', error: null };
    this.notify();
  };

  startStream = async (url: string, onComplete?: (result: any) => void) => {
    this.state = { ...this.state, isStreaming: true, streamText: '', error: null };
    this.notify();
    
    try {
      const response = await fetch(url);
      if (!response.ok) throw new Error(`HTTP error! status: ${response.status}`);
      if (!response.body) throw new Error('No response body');

      const reader = response.body.getReader();
      const decoder = new TextDecoder('utf-8');

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        
        const chunk = decoder.decode(value, { stream: true });
        const lines = chunk.split('\n');
        
        for (const line of lines) {
          if (line.startsWith('data: ')) {
            const dataStr = line.slice(6);
            if (!dataStr) continue;
            try {
              const data = JSON.parse(dataStr);
              if (data.type === 'chunk') {
                this.state = { ...this.state, streamText: this.state.streamText + data.text };
                this.notify();
              } else if (data.type === 'done') {
                if (onComplete) onComplete(data.result);
              } else if (data.type === 'error') {
                this.state = { ...this.state, error: data.error };
                this.notify();
              }
            } catch (e) {
              console.warn('Failed to parse SSE data', dataStr);
            }
          }
        }
      }
    } catch (err: any) {
      this.state = { ...this.state, error: err.message };
      this.notify();
    } finally {
      this.state = { ...this.state, isStreaming: false };
      this.notify();
    }
  };
}

const sseStoreInstance = new SSEStore();

export function useSSEStore() {
  const state = useSyncExternalStore(sseStoreInstance.subscribe, sseStoreInstance.getState);
  
  return {
    ...state,
    startStream: sseStoreInstance.startStream,
    clearStream: sseStoreInstance.clearStream,
  };
}
