import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { ChatInterface } from './ChatInterface';
import { chatStore } from '../lib/ChatStore';
// Mock scrollIntoView
window.HTMLElement.prototype.scrollIntoView = vi.fn();

describe('ChatInterface', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    chatStore.reset();
    global.fetch = vi.fn(() => 
      Promise.resolve({ ok: true, json: () => Promise.resolve({}) })
    ) as any;
    
    // Mock EventSource
    class MockEventSource {
      onmessage: any = null;
      onerror: any = null;
      close = vi.fn();
      constructor(url: string) {}
    }
    global.EventSource = MockEventSource as any;
  });

  it('renders messages correctly', () => {
    const messages = [
      { id: '1', sender: 'user' as const, text: 'Hello', timestamp: '10:00' },
      { id: '2', sender: 'coach' as const, text: 'Hi there', timestamp: '10:01' }
    ];
    chatStore.setState({ messages });
    
    render(<ChatInterface workflowThreadId="thread-1" onProfileUpdate={() => {}} />);
    
    expect(screen.getByText('Hello')).toBeDefined();
    expect(screen.getByText('Hi there')).toBeDefined();
  });

  it('disables input while streaming', async () => {
    chatStore.setState({ messages: [{ id: '1', sender: 'coach' as const, text: 'Hello', timestamp: '10:00' }], isStreaming: false });
    render(<ChatInterface workflowThreadId="thread-1" onProfileUpdate={() => {}} />);
    
    const input = screen.getByRole('textbox') as HTMLInputElement;
    fireEvent.change(input, { target: { value: 'Test message' } });
    await act(async () => {
      fireEvent.keyDown(input, { key: 'Enter', code: 'Enter' });
    });
    
    expect(input.disabled).toBe(true);
    expect(global.fetch).toHaveBeenCalledWith('/api/onboarding/message/thread-1', expect.any(Object));
  });
});
