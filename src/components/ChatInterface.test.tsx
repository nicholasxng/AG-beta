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
    startChatStreamApi: vi.fn()
  };
});

describe('ChatInterface', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    chatStore.reset();
    
    (apiClient.postChatMessageApi as any).mockResolvedValue({ ok: true });

    (apiClient.startChatStreamApi as any).mockReturnValue({
      close: vi.fn()
    });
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
    chatStore.setState({ messages: [{ id: '1', sender: 'coach', text: 'Hello', timestamp: '10:00' }] });
    render(<ChatInterface workflowThreadId="thread-1" onProfileUpdate={() => {}} />);
    
    const input = screen.getByPlaceholderText(/Ask Atlas anything/i) as HTMLInputElement;
    fireEvent.change(input, { target: { value: 'Test message' } });
    await act(async () => {
      fireEvent.keyDown(input, { key: 'Enter', code: 'Enter' });
    });
    
    expect(input.disabled).toBe(true);
    expect(apiClient.postChatMessageApi).toHaveBeenCalledWith('thread-1', 'Test message');
  });
});
